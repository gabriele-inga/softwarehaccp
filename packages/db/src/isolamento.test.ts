/**
 * F-085: suite di isolamento a livello di database. Le tabelle con `tenant_id` si enumerano
 * dallo schema Drizzle (non da un elenco scritto a mano) e si confrontano con il catalogo; per
 * ognuna RLS + FORCE + `tenant_isolation`, `sede_scope` restrittiva dove c'è `sede_id`, GRANT
 * minimi ad `app_user` e nessun privilegio a PUBLIC.
 */
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import * as schema from './schema.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
});
afterAll(async () => {
  await admin.end({ timeout: 5 });
});

const tabelleSchema = (Object.values(schema) as unknown[])
  .filter((v): v is PgTable => v instanceof PgTable)
  .map((t) => getTableConfig(t))
  .filter((c) => (c.schema ?? 'public') === 'public');
const colonne = (nome: string) =>
  tabelleSchema.find((c) => c.name === nome)?.columns.map((col) => col.name) ?? [];
const conTenant = tabelleSchema
  .filter((c) => c.name === 'tenant' || c.columns.some((col) => col.name === 'tenant_id'))
  .map((c) => c.name)
  .sort();

/**
 * Tabelle con `sede_id` senza la policy `sede_scope`, con il motivo. Una nuova tabella con
 * `sede_id` deve avere la policy oppure comparire qui (e il controllo di sede sta nell'api).
 */
const SENZA_SEDE_SCOPE: Record<string, string> = {
  membership_sede: 'definisce l’ambito stesso: serve leggerla per calcolarlo',
  addetto_sede: 'anagrafica del personale (sedi in cui lavora), gestita a livello di azienda',
  permesso_override: 'configurazione dei permessi della membership, letta per calcolarli',
  notifica: 'filtrata per destinatario (utente); sede_id solo informativo',
  notifica_outbox: 'coda interna del worker, mai esposta',
  regola_notifica: 'configurazione aziendale (sede_id nullo = tutte le sedi), solo admin',
  piano: 'piano aziendale (sede_id nullo) o di sede: l’api verifica la sede del piano',
  // ── corsia A ──

  // ── fine corsia A ──
  // ── corsia B ──

  // ── fine corsia B ──
};

describe('isolamento: schema e catalogo', () => {
  it('le tabelle con tenant_id dello schema sono quelle del database, tutte con RLS + FORCE', async () => {
    const db = await admin<{ nome: string; rls: boolean; force: boolean }[]>`
      select c.relname as nome, c.relrowsecurity as rls, c.relforcerowsecurity as force
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and (c.relname = 'tenant' or exists (select 1 from information_schema.columns col
          where col.table_schema = 'public' and col.table_name = c.relname
            and col.column_name = 'tenant_id'))
      order by 1`;
    expect(db.map((t) => t.nome)).toEqual(conTenant);
    expect(conTenant.length).toBeGreaterThan(50);
    for (const t of db) expect(t, t.nome).toMatchObject({ rls: true, force: true });
  });

  it('policy: tenant_isolation ovunque, sede_scope restrittiva dove c’è sede_id', async () => {
    const policy = await admin<{ tabella: string; nome: string; permissive: string }[]>`
      select tablename as tabella, policyname as nome, permissive from pg_policies
      where schemaname = 'public'`;
    const di = (t: string) => policy.filter((p) => p.tabella === t);
    const senzaSede: string[] = [];
    for (const t of conTenant) {
      expect(
        di(t).some((p) => p.nome === 'tenant_isolation'),
        `${t}: tenant_isolation`,
      ).toBe(true);
      if (!colonne(t).includes('sede_id')) continue;
      const s = di(t).find((p) => p.nome === 'sede_scope');
      if (!s) senzaSede.push(t);
      else expect(s.permissive, `${t}: sede_scope restrittiva`).toBe('RESTRICTIVE');
    }
    expect(senzaSede).toEqual(Object.keys(SENZA_SEDE_SCOPE).sort());
  });

  it('GRANT: nessun privilegio a PUBLIC, solo quelli previsti ad app_user', async () => {
    const grant = await admin<{ tabella: string; grantee: string; privilegio: string }[]>`
      select table_name as tabella, grantee, privilege_type as privilegio
      from information_schema.role_table_grants
      where table_schema = 'public' and grantee in ('PUBLIC', 'app_user')`;
    expect(grant.filter((g) => g.grantee === 'PUBLIC')).toEqual([]);
    const sigla: Record<string, string> = { SELECT: 'S', INSERT: 'I', UPDATE: 'U', DELETE: 'D' };
    const effettivi: Record<string, string> = {};
    for (const t of [...new Set(grant.map((g) => g.tabella))].sort()) {
      const p = grant.filter((g) => g.tabella === t).map((g) => g.privilegio);
      effettivi[t] = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']
        .filter((x) => p.includes(x))
        .map((x) => sigla[x] ?? x)
        .join('');
    }
    // Un nuovo GRANT (o uno più ampio) fa fallire il test finché non si aggiorna qui, con
    // il motivo nella migrazione: S=SELECT, I=INSERT, U=UPDATE, D=DELETE.
    expect(effettivi).toEqual(GRANT_ATTESI);
    // Registri HACCP e tracce: solo aggiunte (le correzioni sono nuove versioni).
    for (const t of SOLO_AGGIUNTE) expect(effettivi[t], t).not.toMatch(/[UD]/);
    // Nessuna cancellazione dei dati che fanno da prova.
    for (const t of MAI_CANCELLATI) expect(effettivi[t], t).not.toContain('D');
    // La catena dell'audit la scrive solo la funzione del database.
    expect(effettivi['audit_catena']).toBeUndefined();
  });
});

/** Tabelle in sola aggiunta per app_user. */
const SOLO_AGGIUNTE = [
  'audit_log',
  'audit_accessi',
  'registrazione',
  'firma',
  'nc_evento',
  'modello_registro_versione',
  'manutenzione_intervento',
  'ddt',
  'preparazione',
  'preparazione_ingrediente',
  'scadenza_avvisata',
  // ── corsia A ──
  'verifica_strumento',
  'procedura_versione',
  'lotto_produzione_consumo',
  'spedizione_riga',
  'emergenza_evento',
  'lotto_interno',
  'valutazione_fornitore',
  'presa_visione_comunicazione',
  'comunicazione_personale',
  // ── fine corsia A ──
  // ── corsia B ──
  'etichetta_interna',
  // ── fine corsia B ──
];

/** Dati mai cancellati da app_user (si archiviano o cambiano stato). */
const MAI_CANCELLATI = [
  'tenant',
  'sede',
  'utente',
  'membership',
  'punto_controllo',
  'non_conformita',
  'documento',
  'documento_versione',
  'piano',
  'piano_versione',
  'verifica_interna',
  'lotto',
  'attestato_formazione',
  // ── corsia A ──
  'manuale_haccp',
  'dati_legali_azienda',
  'scia_sede',
  'accesso_ispettore',
  'strumento_misura',
  'riesame_piano',
  'voce_campionamento',
  'esito_analisi',
  'procedura',
  'manuale_autocontrollo',
  'formato_codice_lotto',
  'contatore_codice_lotto',
  'cliente',
  'documento_testo',
  'avviso_richiamo',
  'planimetria_locale',
  'qualifica_fornitori_config',
  'criterio_qualifica',
  'valutazione_fornitore',
  'cultura_impostazioni',
  'evidenza_cultura',
  'segnalazione_personale',
  'conservazione_dati',
  // ── fine corsia A ──
  // ── corsia B ──
  'materia_prima_scheda',
  'etichetta_prodotto',
  'menu_allergeni',
  'contaminazione_crociata',
  'scheda_prodotto',
  'durata_interna',
  'impostazioni_etichetta_interna',
  'layout_etichetta',
  'traduzione_etichetta',
  'formato_stampa_etichetta',
  'stampa_etichetta_prodotto',
  'giacenza_etichettata',
  'impostazioni_giacenze',
  'contenitore_rifiuti',
  'profilo_regionale',
  'adempimento_regionale',
  'impostazioni_igiene_personale',
  'prodotto_pulizia',
  // ── fine corsia B ──
];

const GRANT_ATTESI: Record<string, string> = {
  account_auth: 'SIU',
  addetto: 'SIU',
  addetto_sede: 'SID',
  allegato: 'SID',
  attestato_formazione: 'SIU',
  attrezzatura: 'SIU',
  audit_accessi: 'I',
  audit_log: 'SI',
  categoria_documento: 'SIU',
  checklist_verifica: 'SIU',
  compilazione_documento: 'SIU',
  controllo_atteso: 'SIU',
  ddt: 'SI',
  dispositivo: 'SIU',
  documento: 'SIU',
  documento_versione: 'SIU',
  export_job: 'SIU',
  fase_processo: 'SIUD',
  file: 'SIUD',
  firma: 'SI',
  fornitore: 'SIU',
  gravita_nc: 'SIU',
  impostazione_digest: 'SIU',
  invito: 'SIU',
  locale: 'SIU',
  lotto: 'SIU',
  manutenzione_intervento: 'SI',
  manutenzione_piano: 'SIU',
  materia_prima: 'SIU',
  matrice_rischio: 'SIU',
  membership: 'SIU',
  membership_sede: 'SID',
  modello_documento: 'SIU',
  modello_registro: 'SIU',
  modello_registro_versione: 'SI',
  nc_contatore: 'SIU',
  nc_evento: 'SI',
  non_conformita: 'SIU',
  notifica: 'SIU',
  notifica_invio: 'SIU',
  notifica_outbox: 'SIU',
  pericolo: 'SIUD',
  permesso_override: 'SIUD',
  piano: 'SIU',
  piano_sezione: 'SIUD',
  piano_versione: 'SIU',
  preferenza_notifica: 'SIUD',
  preparazione: 'SI',
  preparazione_ingrediente: 'SI',
  proposta_piano: 'SIU',
  punto_controllo: 'SIU',
  punto_critico: 'SIUD',
  registrazione: 'SI',
  regola_notifica: 'SIUD',
  responsabile_haccp: 'SIU',
  ricetta: 'SIU',
  riferimento_collegamento: 'SID',
  riferimento_normativo: 'SIUD',
  scadenza_avvisata: 'SI',
  sede: 'SIU',
  sessione: 'SIUD',
  tenant: 'SIU',
  utente: 'SIU',
  verifica_auth: 'SIUD',
  verifica_interna: 'SIU',
  voce_piano_pulizie: 'SIU',
  // ── corsia A ──
  manuale_haccp: 'SIU',
  dati_legali_azienda: 'SIU',
  scia_sede: 'SIU',
  accesso_ispettore: 'SIU',
  strumento_misura: 'SIU',
  verifica_strumento: 'SI',
  riesame_piano: 'SIU',
  voce_campionamento: 'SIU',
  esito_analisi: 'SIU',
  procedura: 'SIU',
  procedura_versione: 'SI',
  manuale_autocontrollo: 'SIU',
  formato_codice_lotto: 'SIU',
  contatore_codice_lotto: 'SIU',
  codice_prodotto: 'SIUD',
  lotto_produzione: 'SIUD',
  lotto_produzione_consumo: 'SI',
  cliente: 'SIU',
  spedizione: 'SIUD',
  spedizione_riga: 'SI',
  lotto_blocco: 'SID',
  codice_materia_prima: 'SIUD',
  lotto_interno: 'SI',
  richiamo: 'SIU',
  avviso_richiamo: 'SIU',
  food_cost_prodotto: 'SIU',
  lotto_costo: 'SIU',
  emergenza_tipo: 'SIU',
  emergenza: 'SIU',
  emergenza_evento: 'SI',
  documento_testo: 'SIU',
  planimetria_locale: 'SIU',
  qualifica_fornitori_config: 'SIU',
  criterio_qualifica: 'SIU',
  valutazione_fornitore: 'SI',
  cultura_impostazioni: 'SIU',
  evidenza_cultura: 'SIU',
  comunicazione_personale: 'SI',
  presa_visione_comunicazione: 'SI',
  segnalazione_personale: 'SIU',
  // F-241: togliere il minimo cancella la riga (configurazione, storia nell'audit).
  scorta_minima_materia: 'SIUD',
  // F-106: una riga per categoria, la durata vuota si salva come null (mai cancellata).
  conservazione_dati: 'SIU',
  // ── fine corsia A ──
  // ── corsia B ──
  materia_prima_scheda: 'SIU',
  etichetta_prodotto: 'SIU',
  ricetta_ingrediente: 'SID',
  menu_allergeni: 'SIU',
  menu_allergeni_voce: 'SID',
  contaminazione_crociata: 'SIU',
  scheda_prodotto: 'SIU',
  durata_interna: 'SIU',
  etichetta_interna: 'SI',
  impostazioni_etichetta_interna: 'SIU',
  layout_etichetta: 'SIU',
  traduzione_etichetta: 'SIU',
  formato_stampa_etichetta: 'SIU',
  // F-307: registro delle stampe, solo inserimenti.
  stampa_etichetta_prodotto: 'SI',
  // F-146: lo stato cambia (consumata/eliminata, avvisi), mai cancellate.
  giacenza_etichettata: 'SIU',
  impostazioni_giacenze: 'SIU',
  // F-094: iscrizioni push dell'utente; si cancellano (disiscrizione, scadute).
  sottoscrizione_push: 'SIUD',
  // F-224: contenitori dei rifiuti; si disattiva il punto collegato.
  contenitore_rifiuti: 'SIU',
  // F-230: profilo e adempimenti regionali; si cambiano o si disattivano.
  profilo_regionale: 'SIU',
  adempimento_regionale: 'SIU',
  // F-220: periodi di non disponibilità cancellati a fine conservazione (GDPR).
  idoneita_manipolazione: 'SIUD',
  impostazioni_igiene_personale: 'SIU',
  // F-225: prodotti di pulizia; si disattivano.
  prodotto_pulizia: 'SIU',
  // ── fine corsia B ──
};

// ── corsia B ──
// F-340 (docs/security/threat-crm.md, S-03, S-38, S-40…S-43, S-45, S-48): permessi del CRM
// interno letti dal catalogo, nei due sensi. Schemi, tabelle, sequenze e funzioni si elencano dal
// database: un oggetto nuovo è controllato senza toccare la prova, un permesso nuovo o più largo
// la fa fallire finché non è scritto in `packages/db/src/crm/permessi.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  COLONNE_LETTE_CRM,
  FUNZIONI_CRM,
  FUNZIONI_LETTURA_CRM,
  GRANT_ATTESI_CRM,
  PERMESSI_SCRITTORE_CRM,
  POLICY_LETTURA_CRM,
  RUOLI_CRM,
  SCHEMI_CRM,
  SEQUENZE_CRM,
  SEQUENZE_SCRITTORE_CRM,
} from './crm/permessi.js';

const RUOLI_CRM_TUTTI = Object.values(RUOLI_CRM);
const RUOLI_CRM_CON_ACCESSO = [RUOLI_CRM.app, RUOLI_CRM.ops];
/** Funzioni degli schemi che toccano dati del programma → ruolo senza accesso che le possiede. */
const PROPRIETARIO_FUNZIONI: Record<string, string> = {
  crm_lettura: RUOLI_CRM.lettore,
  crm_azioni: RUOLI_CRM.scrittore,
};
/** S-45: policy delle tabelle del programma riservate ai ruoli del CRM. */
const POLICY_CRM_ATTESE = POLICY_LETTURA_CRM.map((t) => `public.${t}.crm_lettura`).sort();
const SEARCH_PATH_FISSO = 'search_path=pg_catalog, pg_temp';

describe('CRM interno: ruoli e permessi nel catalogo', () => {
  it('S-38: i quattro ruoli non hanno privilegi di cluster né appartenenze', async () => {
    const ruoli = await admin<
      {
        nome: string;
        speciali: boolean;
        eredita: boolean;
        accesso: boolean;
        limite: number;
        impostazioni: string[] | null;
        credenziale: boolean;
      }[]
    >`
      select r.rolname as nome,
             (r.rolsuper or r.rolbypassrls or r.rolcreatedb or r.rolcreaterole or r.rolreplication)
               as speciali,
             r.rolinherit as eredita, r.rolcanlogin as accesso, r.rolconnlimit as limite,
             r.rolconfig as impostazioni, a.rolpassword is not null as credenziale
      from pg_roles r join pg_authid a on a.oid = r.oid
      where r.rolname in ${admin(RUOLI_CRM_TUTTI)} order by 1`;
    expect(ruoli.map((r) => r.nome)).toEqual([...RUOLI_CRM_TUTTI].sort());
    for (const r of ruoli) {
      expect(r, r.nome).toMatchObject({ speciali: false, eredita: false });
      if (RUOLI_CRM_CON_ACCESSO.includes(r.nome as (typeof RUOLI_CRM_CON_ACCESSO)[number])) {
        // Un calcolo pesante del CRM non deve fermare il programma.
        expect(r.limite, r.nome).toBe(r.nome === RUOLI_CRM.app ? 10 : 2);
        expect(r.impostazioni, r.nome).toEqual(
          expect.arrayContaining([
            'statement_timeout=15s',
            'idle_in_transaction_session_timeout=30s',
          ]),
        );
      } else {
        // I proprietari delle funzioni non entrano mai.
        expect(r, r.nome).toMatchObject({ accesso: false, credenziale: false });
      }
    }
    const appartenenze = await admin`
      select m.roleid::regrole::text as ruolo, m.member::regrole::text as membro
      from pg_auth_members m
      where m.roleid::regrole::text in ${admin(RUOLI_CRM_TUTTI)}
         or m.member::regrole::text in ${admin(RUOLI_CRM_TUTTI)}`;
    expect([...appartenenze]).toEqual([]);
  });

  it('S-38: sul database solo CONNECT ai due ruoli con accesso; mai TEMPORARY né CREATE', async () => {
    const db = await admin<{ nome: string; connect: boolean; altro: boolean }[]>`
      select r.rolname as nome,
             has_database_privilege(r.oid, current_database(), 'CONNECT') as connect,
             has_database_privilege(r.oid, current_database(), 'TEMPORARY, CREATE') as altro
      from pg_roles r where r.rolname in ${admin(RUOLI_CRM_TUTTI)} order by 1`;
    for (const r of db) {
      expect(r.altro, r.nome).toBe(false);
      expect(r.connect, r.nome).toBe(
        RUOLI_CRM_CON_ACCESSO.includes(r.nome as (typeof RUOLI_CRM_CON_ACCESSO)[number]),
      );
    }
    // Nessun permesso di cluster sui parametri, tranne quelli che servono ad `app_owner` per
    // dichiarare il contesto come attributo delle funzioni del CRM (`app.sedi` in lettura,
    // `app.tenant_id` e `app.user_id` vuoti in scrittura).
    // Il superutente che concede compare sempre nell'elenco: non conta.
    const parametri = await admin<{ parametro: string; chi: string; permesso: string }[]>`
      select p.parname as parametro, r.rolname as chi, a.privilege_type as permesso
      from pg_parameter_acl p, aclexplode(p.paracl) a join pg_roles r on r.oid = a.grantee
      where not r.rolsuper
      union all
      select p.parname, 'PUBLIC', a.privilege_type
      from pg_parameter_acl p, aclexplode(p.paracl) a where a.grantee = 0
      order by 1, 2`;
    expect([...parametri]).toEqual(
      ['app.sedi', 'app.tenant_id', 'app.user_id'].map((parametro) => ({
        parametro,
        chi: 'app_owner',
        permesso: 'SET',
      })),
    );
  });

  it('S-41: schemi del CRM di app_owner, USAGE solo ai ruoli previsti, CREATE a nessuno', async () => {
    const schemi = await admin<{ nome: string; proprietario: string; usage: string[] }[]>`
      select n.nspname as nome, pg_get_userbyid(n.nspowner) as proprietario,
             coalesce((select array_agg(
                 case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end
                 || case when a.privilege_type = 'USAGE' then '' else ':' || a.privilege_type end
                 order by 1)
               from aclexplode(n.nspacl) a where a.grantee <> n.nspowner), '{}') as usage
      from pg_namespace n where n.nspname like 'crm%' order by 1`;
    expect(Object.fromEntries(schemi.map((s) => [s.nome, s.usage]))).toEqual(
      Object.fromEntries(Object.entries(SCHEMI_CRM).map(([s, r]) => [s, [...r].sort()])),
    );
    for (const s of schemi) expect(s.proprietario, s.nome).toBe('app_owner');
    // I ruoli del CRM non creano oggetti in nessuno schema del database.
    const creano = await admin`
      select r.rolname as ruolo, n.nspname as schema from pg_roles r, pg_namespace n
      where r.rolname in ${admin(RUOLI_CRM_TUTTI)} and n.nspname !~ '^pg_'
        and has_schema_privilege(r.oid, n.oid, 'CREATE')`;
    expect([...creano]).toEqual([]);
  });

  it('S-40: tabelle di crm, permessi di tabella e di colonna uguali a GRANT_ATTESI_CRM', async () => {
    const tabelle = await admin<{ nome: string; proprietario: string; rls: boolean }[]>`
      select c.relname as nome, pg_get_userbyid(c.relowner) as proprietario,
             c.relrowsecurity as rls
      from pg_class c where c.relnamespace = 'crm'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      order by 1`;
    expect(tabelle.map((t) => t.nome)).toEqual(Object.keys(GRANT_ATTESI_CRM).sort());
    for (const t of tabelle) expect(t.proprietario, t.nome).toBe('app_owner');
    const permessi = await admin<
      { tabella: string; chi: string; permesso: string; colonna: string | null }[]
    >`
      select c.relname as tabella, null as colonna, a.privilege_type as permesso,
             case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as chi
      from pg_class c, aclexplode(c.relacl) a
      where c.relnamespace = 'crm'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
        and a.grantee <> c.relowner
      union all
      select c.relname, att.attname, a.privilege_type,
             case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end
      from pg_class c join pg_attribute att on att.attrelid = c.oid, aclexplode(att.attacl) a
      where c.relnamespace = 'crm'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
        and a.grantee <> c.relowner`;
    // Nessun altro ruolo (né PUBLIC, né app_user) ha qualcosa sulle tabelle del CRM.
    // I permessi di `crm_scrittore`, qui e nel programma, li controlla la prova S-50.
    expect([...new Set(permessi.map((p) => p.chi))].sort()).toEqual(
      [...RUOLI_CRM_CON_ACCESSO, RUOLI_CRM.scrittore].sort(),
    );
    const sigla: Record<string, string> = { SELECT: 'S', INSERT: 'I', UPDATE: 'U', DELETE: 'D' };
    const ordine = ['SELECT', 'INSERT', 'UPDATE', 'DELETE'];
    const descrivi = (tabella: string, chi: string): string => {
      const suoi = permessi.filter((p) => p.tabella === tabella && p.chi === chi);
      const diTabella = suoi.filter((p) => p.colonna === null).map((p) => p.permesso);
      const lettere =
        ordine
          .filter((x) => diTabella.includes(x))
          .map((x) => sigla[x])
          .join('') +
        // TRUNCATE, REFERENCES, TRIGGER: mai previsti, quindi compaiono per esteso.
        diTabella
          .filter((x) => !ordine.includes(x))
          .sort()
          .map((x) => ` ${x}`)
          .join('');
      const diColonna = [...new Set(suoi.filter((p) => p.colonna).map((p) => p.permesso))]
        .sort()
        .map((permesso) => {
          const colonne = suoi
            .filter((p) => p.colonna && p.permesso === permesso)
            .map((p) => p.colonna)
            .sort()
            .join(',');
          return `${sigla[permesso] ?? permesso}(${colonne})`;
        });
      return [lettere, ...diColonna].filter(Boolean).join(' ');
    };
    const effettivi = Object.fromEntries(
      tabelle.map((t) => [
        t.nome,
        Object.fromEntries(RUOLI_CRM_CON_ACCESSO.map((r) => [r, descrivi(t.nome, r)])),
      ]),
    );
    expect(effettivi).toEqual(GRANT_ATTESI_CRM);
    // S-02: il servizio non crea e non cancella operatori, e non crea collegamenti di attivazione.
    expect(effettivi['operatore']?.[RUOLI_CRM.app]).not.toMatch(/^S?[IUD]/);
    expect(effettivi['attivazione']?.[RUOLI_CRM.app]).not.toMatch(/^S?[IUD]/);
    // S-58: il registro si può solo allungare e la testa non la scrive nessuno.
    for (const r of RUOLI_CRM_CON_ACCESSO) {
      // Lettura e sola aggiunta; chi scrive non sceglie numero, ora e hash della riga.
      const registro = effettivi['registro']?.[r] ?? '';
      expect(registro, r).toMatch(/^S I\([a-z_,]+\)$/);
      const inseribili = registro.slice(4, -1).split(',');
      for (const riservata of ['id', 'progressivo', 'il', 'hash', 'hash_prec']) {
        expect(inseribili, `${r}: ${riservata}`).not.toContain(riservata);
      }
      expect(effettivi['registro_testa']?.[r]).toBe('');
    }
  });

  it('S-40: sequenze di crm con il solo USAGE ai ruoli previsti', async () => {
    const sequenze = await admin<{ nome: string; permessi: string[] }[]>`
      select c.relname as nome,
             coalesce((select array_agg(
                 case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end
                 || case when a.privilege_type = 'USAGE' then '' else ':' || a.privilege_type end
                 order by 1)
               from aclexplode(c.relacl) a where a.grantee <> c.relowner), '{}') as permessi
      from pg_class c where c.relnamespace = 'crm'::regnamespace and c.relkind = 'S' order by 1`;
    expect(Object.fromEntries(sequenze.map((s) => [s.nome, s.permessi]))).toEqual(
      Object.fromEntries(Object.entries(SEQUENZE_CRM).map(([s, r]) => [s, [...r].sort()])),
    );
  });

  it('S-40: fuori dai loro schemi, tolto crm_scrittore (S-50), solo crm_lettore legge e solo le colonne di COLONNE_LETTE_CRM', async () => {
    const SENZA_SCRITTORE = RUOLI_CRM_TUTTI.filter((r) => r !== RUOLI_CRM.scrittore);
    // Tutte le relazioni del database (programma, coda dei lavori, migrazioni), dal catalogo.
    // Nessun permesso sull'intera tabella e nessun permesso di scrittura, nemmeno di colonna.
    const fuori = await admin`
      select r.rolname as ruolo, n.nspname || '.' || c.relname as oggetto
      from pg_roles r, pg_class c join pg_namespace n on n.oid = c.relnamespace
      where r.rolname in ${admin(SENZA_SCRITTORE)}
        and n.nspname !~ '^(pg_|crm)' and n.nspname <> 'information_schema'
        and ((c.relkind in ('r', 'p', 'v', 'm', 'f')
              and (has_table_privilege(r.oid, c.oid,
                     'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
                   or has_any_column_privilege(r.oid, c.oid, 'INSERT, UPDATE, REFERENCES')))
          or case when c.relkind = 'S'
               then has_sequence_privilege(r.oid, c.oid, 'USAGE, SELECT, UPDATE') else false end)
      order by 1, 2`;
    expect([...fuori]).toEqual([]);
    // Lettura per colonna: ogni colonna di ogni tabella, per ogni ruolo del CRM.
    const lette = await admin<
      { ruolo: string; schema: string; tabella: string; colonne: string[] }[]
    >`
      select r.rolname as ruolo, n.nspname as schema, c.relname as tabella,
             array_agg(a.attname::text order by a.attname) as colonne
      from pg_roles r, pg_class c join pg_namespace n on n.oid = c.relnamespace
        join pg_attribute a on a.attrelid = c.oid and not a.attisdropped
      where r.rolname in ${admin(SENZA_SCRITTORE)}
        and n.nspname !~ '^(pg_|crm)' and n.nspname <> 'information_schema'
        and c.relkind in ('r', 'p', 'v', 'm', 'f')
        and has_column_privilege(r.oid, c.oid, a.attnum, 'SELECT')
      group by 1, 2, 3 order by 1, 2, 3`;
    expect([...new Set(lette.map((l) => `${l.ruolo} ${l.schema}`))]).toEqual([
      `${RUOLI_CRM.lettore} public`,
    ]);
    expect(Object.fromEntries(lette.map((l) => [l.tabella, l.colonne]))).toEqual(COLONNE_LETTE_CRM);
    // Mai contenuti: credenziali, contatti delle persone, testo libero, dettagli delle operazioni.
    const mai =
      /email|password|hash|token|segreto|pin|telefono|cognome|dettagli|note|ip$|user_agent/;
    for (const l of lette) {
      for (const colonna of l.colonne) expect(colonna, `${l.tabella}.${colonna}`).not.toMatch(mai);
    }
    expect(COLONNE_LETTE_CRM['utente']).toEqual(['giro_iniziale_il', 'id', 'stato']);
    // Dentro `crm`, il proprietario delle funzioni di lettura non ha niente.
    const dentro = await admin`
      select r.rolname as ruolo, c.relname as oggetto
      from pg_roles r, pg_class c
      where r.rolname = ${RUOLI_CRM.lettore}
        and c.relnamespace = 'crm'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
        and (has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
             or has_any_column_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE'))`;
    expect([...dentro]).toEqual([]);
  });

  it('S-50: crm_scrittore può solo ciò che serve ai tre cambi, colonna per colonna', async () => {
    // Scritto anche qui, a parte: allargare l'elenco condiviso non basta a far passare la prova.
    expect(PERMESSI_SCRITTORE_CRM).toEqual({
      'crm.operatore': 'S(disattivato_il,id,totp_attivato_il)',
      'crm.registro': 'I(attore,azienda_id,azione,dettagli,ip,operatore_id,request_id,user_agent)',
      'crm.sessione': 'S(chiusa_il,id,operatore_id,scade_il,ultima_attivita_il)',
      'public.audit_log':
        'I(attore,azione,dopo,entita_id,entita_tipo,hash,motivo,prima,progressivo,request_id,tenant_id)',
      'public.membership': 'S(stato,tenant_id,utente_id,valido_al,valido_dal)',
      'public.tenant': 'S(feature_flags,id,piano,stato) U(aggiornato_il,feature_flags,piano,stato)',
    });
    const colonne = await admin<{ tabella: string; voci: string }[]>`
      select tabella, string_agg(tipo || '(' || colonne || ')', ' ' order by tipo) as voci
      from (
        select n.nspname || '.' || c.relname as tabella, p.tipo,
               string_agg(a.attname, ',' order by a.attname) as colonne
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
          join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
          cross join (values ('INSERT', 'I'), ('SELECT', 'S'), ('UPDATE', 'U'),
                             ('REFERENCES', 'REFERENCES')) as p (nome, tipo)
        where c.relkind in ('r', 'p', 'v', 'm', 'f') and n.nspname !~ '^pg_'
          and n.nspname <> 'information_schema'
          and has_column_privilege(${RUOLI_CRM.scrittore}, c.oid, a.attnum, p.nome)
        group by 1, 2) x
      group by 1 order by 1`;
    expect(Object.fromEntries(colonne.map((c) => [c.tabella, c.voci]))).toEqual(
      PERMESSI_SCRITTORE_CRM,
    );
    const altro = await admin<{ oggetto: string }[]>`
      select n.nspname || '.' || c.relname as oggetto
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        and case when c.relkind = 'S'
              then has_sequence_privilege(${RUOLI_CRM.scrittore}, c.oid, 'USAGE, SELECT, UPDATE')
              when c.relkind in ('r', 'p', 'v', 'm', 'f')
              then has_table_privilege(${RUOLI_CRM.scrittore}, c.oid,
                     'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
              else false end
      order by 1`;
    // Nessuna tabella intera: solo le sequenze dei due registri.
    expect(altro.map((x) => x.oggetto)).toEqual([...SEQUENZE_SCRITTORE_CRM]);
    expect(SEQUENZE_SCRITTORE_CRM).toEqual(['crm.registro_id_seq', 'public.audit_log_id_seq']);
    // `membership` serve a una regola del programma: le funzioni non la leggono mai.
    const nominano = await admin`
      select p.oid::regprocedure::text as firma from pg_proc p
      where p.pronamespace = 'crm_azioni'::regnamespace and p.prosrc ~* 'membership'`;
    expect([...nominano]).toEqual([]);
  });

  it('S-41: app_user non ha permessi su schemi, tabelle, sequenze e funzioni del CRM', async () => {
    const su = await admin`
      select 'schema ' || n.nspname as oggetto from pg_namespace n
      where n.nspname like 'crm%' and has_schema_privilege('app_user', n.oid, 'USAGE, CREATE')
      union all
      select 'tabella ' || n.nspname || '.' || c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname like 'crm%' and c.relkind in ('r', 'p', 'v', 'm')
        and (has_table_privilege('app_user', c.oid,
               'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
             or has_any_column_privilege('app_user', c.oid, 'SELECT, INSERT, UPDATE, REFERENCES'))
      union all
      select 'sequenza ' || n.nspname || '.' || c.relname
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname like 'crm%' and c.relkind = 'S'
        and case when c.relkind = 'S'
              then has_sequence_privilege('app_user', c.oid, 'USAGE, SELECT, UPDATE') end
      union all
      select 'funzione ' || p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname like 'crm%' and has_function_privilege('app_user', p.oid, 'EXECUTE')`;
    expect([...su]).toEqual([]);
  });

  it('S-43: funzioni del CRM con search_path fisso, senza SQL composto, eseguibili solo da chi è previsto', async () => {
    const funzioni = await admin<
      {
        firma: string;
        schema: string;
        proprietario: string;
        definer: boolean;
        impostazioni: string[] | null;
        testo: string;
        eseguono: string[];
      }[]
    >`
      select p.oid::regprocedure::text as firma, n.nspname as schema,
             pg_get_userbyid(p.proowner) as proprietario, p.prosecdef as definer,
             p.proconfig as impostazioni, p.prosrc as testo,
             coalesce((select array_agg(
                 case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end
                 || case when a.privilege_type = 'EXECUTE' then '' else ':' || a.privilege_type end
                 order by 1)
               from aclexplode(p.proacl) a where a.grantee <> p.proowner), '{}') as eseguono
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname like 'crm%' order by 1`;
    // Funzioni interne dello schema `crm`: elenco chiuso, con chi le può eseguire.
    const interne = funzioni.filter((f) => f.schema === 'crm');
    expect(Object.fromEntries(interne.map((f) => [f.firma, f.eseguono]))).toEqual(
      Object.fromEntries(Object.entries(FUNZIONI_CRM).map(([f, r]) => [f, [...r].sort()])),
    );
    for (const f of funzioni) {
      expect(f.impostazioni ?? [], f.firma).toContain(SEARCH_PATH_FISSO);
      // Nessun SQL costruito a pezzi.
      expect(f.testo, f.firma).not.toMatch(/\bexecute\b|\bformat\s*\(|quote_(ident|literal)/i);
      // S-42: l'utente del contesto di sessione non è mai un permesso.
      expect(f.testo, f.firma).not.toMatch(/app\.user_id|app_user_id/i);
      if (f.schema === 'crm') {
        expect(f.proprietario, f.firma).toBe('app_owner');
        // Le funzioni interne non nominano oggetti del programma.
        expect(f.testo, f.firma).not.toMatch(/\bpublic\./i);
        continue;
      }
      // Funzioni che toccano dati del programma: ruolo senza accesso dedicato, solo `crm_app`.
      expect(f.definer, f.firma).toBe(true);
      expect(f.proprietario, f.firma).toBe(PROPRIETARIO_FUNZIONI[f.schema]);
      expect(f.eseguono, f.firma).toEqual([RUOLI_CRM.app]);
    }
  });

  it('S-43, S-44: funzioni di lettura con uscite dichiarate, senza persone e senza contesto', async () => {
    const funzioni = await admin<
      { firma: string; uscite: string[]; tipi: string[]; impostazioni: string[]; testo: string }[]
    >`
      select p.oid::regprocedure::text as firma, p.proconfig as impostazioni, p.prosrc as testo,
             (select array_agg(n order by ord) from unnest(p.proargnames, p.proargmodes)
                with ordinality as a(n, m, ord) where m = 't') as uscite,
             (select array_agg(format_type(t, null) order by ord)
                from unnest(p.proallargtypes, p.proargmodes) with ordinality as a(t, m, ord)
                where m = 't') as tipi
      from pg_proc p where p.pronamespace = 'crm_lettura'::regnamespace order by 1`;
    expect(Object.fromEntries(funzioni.map((f) => [f.firma, f.uscite]))).toEqual(
      FUNZIONI_LETTURA_CRM,
    );
    for (const f of funzioni) {
      // Le sedi tutte visibili valgono solo dentro la funzione; nient'altro è impostato.
      expect([...f.impostazioni].sort(), f.firma).toEqual(['app.sedi=*', SEARCH_PATH_FISSO]);
      // Non leggono e non scrivono il contesto di sessione.
      expect(f.testo, f.firma).not.toMatch(
        /current_setting|set_config|app\.tenant_id|app_tenant_id/i,
      );
      // Sola lettura.
      expect(f.testo, f.firma).not.toMatch(/\b(insert|update|delete|truncate|copy|lock)\b/i);
      // Esce un solo identificativo, quello dell'azienda: mai quello di una persona.
      f.uscite.forEach((nome, i) => {
        expect(nome, f.firma).not.toMatch(/utente|persona|email|operatore|membership|^id$/);
        if (f.tipi[i] === 'uuid') expect(nome, f.firma).toBe('azienda_id');
      });
    }
  });

  it('S-42: le sole funzioni SECURITY DEFINER che i ruoli del CRM possono chiamare sono le loro', async () => {
    // Le funzioni dei trigger restano fuori: PostgreSQL rifiuta di chiamarle direttamente, e i
    // ruoli del CRM non possono creare trigger (nessun CREATE, nessun permesso TRIGGER: vedi sopra).
    const chiamabili = await admin<{ ruolo: string; firma: string; schema: string }[]>`
      select r.rolname as ruolo, p.oid::regprocedure::text as firma, n.nspname as schema
      from pg_roles r, pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where r.rolname in ${admin(RUOLI_CRM_TUTTI)} and p.prosecdef
        and p.prorettype <> 'pg_catalog.trigger'::regtype
        and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
        and has_function_privilege(r.oid, p.oid, 'EXECUTE')
        and has_schema_privilege(r.oid, n.oid, 'USAGE')
      order by 1, 2`;
    // Nessuna è del programma.
    expect(chiamabili.filter((f) => !f.schema.startsWith('crm'))).toEqual([]);
    const di = (ruolo: string) => chiamabili.filter((f) => f.ruolo === ruolo).map((f) => f.firma);
    const interne = (ruolo: string) =>
      Object.entries(FUNZIONI_CRM)
        .filter(([, ruoli]) => ruoli.includes(ruolo))
        .map(([firma]) => firma);
    // I comandi sul server non eseguono le funzioni che leggono o cambiano i dati dei clienti.
    expect(di(RUOLI_CRM.ops)).toEqual(interne(RUOLI_CRM.ops).sort());
    expect(di(RUOLI_CRM.app).filter((f) => f.startsWith('crm.'))).toEqual(
      interne(RUOLI_CRM.app).sort(),
    );
    // Stesso controllo senza la condizione sullo schema: una funzione del programma rimasta
    // eseguibile da PUBLIC comparirebbe qui.
    const delProgramma = await admin`
      select p.oid::regprocedure::text as firma
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef and p.prorettype <> 'pg_catalog.trigger'::regtype
        and n.nspname !~ '^(pg_|crm)' and n.nspname <> 'information_schema'
        and has_function_privilege(${RUOLI_CRM.app}, p.oid, 'EXECUTE')`;
    expect([...delProgramma]).toEqual([]);
  });

  it('S-03: tra il CRM e il programma l’unica chiave esterna ammessa è verso l’azienda', async () => {
    const chiavi = await admin`
      select k.conname as vincolo, k.conrelid::regclass::text as da, k.confrelid::regclass::text as a
      from pg_constraint k
      join pg_class da on da.oid = k.conrelid join pg_namespace nda on nda.oid = da.relnamespace
      join pg_class a on a.oid = k.confrelid join pg_namespace na on na.oid = a.relnamespace
      where k.contype = 'f' and (nda.nspname like 'crm%') <> (na.nspname like 'crm%')`;
    // Gli operatori non sono utenti del programma: nessun legame con utenti, membership, sessioni.
    // Le tabelle di lavoro possono puntare solo a `tenant`; niente del programma punta al CRM.
    for (const k of chiavi) {
      expect(k, k['vincolo'] as string).toMatchObject({ a: 'tenant' });
      expect(k['da'] as string, k['vincolo'] as string).toMatch(/^crm\./);
    }
  });

  it('S-45: le policy che nominano un ruolo del CRM valgono solo per i ruoli del CRM', async () => {
    const policy = await admin<{ nome: string; ruoli: string[]; comando: string }[]>`
      select schemaname || '.' || tablename || '.' || policyname as nome, roles::text[] as ruoli,
             cmd as comando
      from pg_policies where roles::text[] && ${RUOLI_CRM_TUTTI}::text[] order by 1`;
    for (const p of policy) {
      expect(
        p.ruoli.every((r) => (RUOLI_CRM_TUTTI as readonly string[]).includes(r)),
        p.nome,
      ).toBe(true);
      expect(p.comando, p.nome).toBe('SELECT');
      // Solo il ruolo senza accesso che possiede le funzioni di lettura.
      expect(p.ruoli, p.nome).toEqual([RUOLI_CRM.lettore]);
    }
    expect(policy.map((p) => p.nome)).toEqual(POLICY_CRM_ATTESE);
    // Nessuna policy esistente è stata allargata: quelle che danno accesso senza elenco di ruoli
    // (valgono per tutti, quindi anche per il CRM) dipendono sempre dal contesto di sessione.
    // Le restrittive possono solo togliere.
    const perTutti = await admin<{ nome: string; condizione: string }[]>`
      select tablename || '.' || policyname as nome,
             coalesce(qual, '') || ' ' || coalesce(with_check, '') as condizione
      from pg_policies
      where schemaname = 'public' and roles::text[] = '{public}' and permissive = 'PERMISSIVE'`;
    expect(perTutti.length).toBeGreaterThan(100);
    for (const p of perTutti) {
      expect(p.condizione, p.nome).toMatch(/app_[a-z_]+\(|current_setting\(/);
    }
  });

  it('S-48: nessuna migrazione crea ruoli o imposta la credenziale di un ruolo', () => {
    const cartella = fileURLToPath(new URL('../migrations/', import.meta.url));
    const file = readdirSync(cartella).filter((f) => f.endsWith('.sql'));
    expect(file.length).toBeGreaterThan(200);
    for (const f of file) {
      // Senza i commenti: conta il comando, non la parola (le colonne `password_hash` vanno bene).
      const sql = readFileSync(`${cartella}${f}`, 'utf8').replace(/--.*$/gm, '');
      expect(sql, f).not.toMatch(/\b(create|alter)\s+(role|user)\b/i);
      expect(sql, f).not.toMatch(/\bpassword\s+('|null\b)/i);
    }
  });
});
// ── fine corsia B ──
