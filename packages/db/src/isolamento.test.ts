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
  'intervallo_plausibilita',
  'verbale_visita',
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
  // F-407: «torna al valore di esempio» salva min/max vuoti (mai cancellata).
  intervallo_plausibilita: 'SIU',
  verbale_visita: 'SIU',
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
