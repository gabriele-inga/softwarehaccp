/** Integrazione su PostgreSQL reale: isolamento tenant e ambito sede via RLS (F-002). */
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { membershipNelTenant } from './accessi.js';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, withUtente, type ContestoTenant } from './contesto.js';
import { membership, membershipSede, sede, tenant } from './schema.js';

const { url, urlAdmin } = inject('dbTest');

const A = randomUUID();
const B = randomUUID();
const SEDE_A1 = randomUUID();
const SEDE_A2 = randomUUID();
const SEDE_B1 = randomUUID();
const UTENTE_A = randomUUID(); // admin solo di A
const UTENTE_B = randomUUID(); // admin solo di B
const UTENTE_MULTI = randomUUID(); // dipendente in A (solo sede A2) e consulente in B
const MEMB_MULTI_A = randomUUID();

const ctxA: ContestoTenant = { tenantId: A, userId: UTENTE_A, sedi: '*' };

let admin: postgres.Sql;
let conn: ConnessioneDb;

/** Messaggio dell'errore (e della causa: Drizzle incapsula l'errore di Postgres). */
async function erroreDi(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ''}`;
  }
  throw new Error('la promessa doveva fallire');
}

beforeAll(async () => {
  // Il superutente scavalca la RLS: serve solo a preparare i dati.
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'Trattoria A'), (${B}, 'Bar B')`;
  await admin`insert into sede (id, tenant_id, nome) values
    (${SEDE_A1}, ${A}, 'A centro'), (${SEDE_A2}, ${A}, 'A mare'), (${SEDE_B1}, ${B}, 'B unica')`;
  await admin`insert into utente (id, email) values
    (${UTENTE_A}, 'a@esempio.test'), (${UTENTE_B}, 'b@esempio.test'), (${UTENTE_MULTI}, 'multi@esempio.test')`;
  await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi) values
    (${randomUUID()}, ${UTENTE_A}, ${A}, 'admin', 'attivo', true),
    (${randomUUID()}, ${UTENTE_B}, ${B}, 'admin', 'attivo', true),
    (${MEMB_MULTI_A}, ${UTENTE_MULTI}, ${A}, 'dipendente', 'attivo', false),
    (${randomUUID()}, ${UTENTE_MULTI}, ${B}, 'consulente', 'attivo', true)`;
  await admin`insert into membership_sede (tenant_id, membership_id, sede_id)
    values (${A}, ${MEMB_MULTI_A}, ${SEDE_A2})`;
  // Una sola connessione: dimostra che il contesto non passa da una transazione all'altra.
  conn = creaDb(url, { max: 1 });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('ruoli e configurazione RLS', () => {
  it('il server è PostgreSQL 16 (come in produzione)', async () => {
    const [v] = await admin<{ n: string }[]>`select current_setting('server_version_num') as n`;
    expect(Math.floor(Number(v?.n) / 10000)).toBe(16);
  });

  it('app_user non è superutente, non ha BYPASSRLS e non possiede le tabelle', async () => {
    const [ruolo] = await admin<{ rolsuper: boolean; rolbypassrls: boolean }[]>`
      select rolsuper, rolbypassrls from pg_roles where rolname = 'app_user'`;
    expect(ruolo).toEqual({ rolsuper: false, rolbypassrls: false });
    const proprietari = await admin<{ tableowner: string }[]>`
      select distinct tableowner from pg_tables where schemaname = 'public'`;
    expect(proprietari.map((r) => r.tableowner)).toEqual(['app_owner']);
  });

  it('ogni tabella con tenant_id (e tenant) ha RLS ENABLE + FORCE e la policy tenant_isolation', async () => {
    const tabelle = await admin<{ nome: string; rls: boolean; force: boolean; policy: boolean }[]>`
      select c.relname as nome, c.relrowsecurity as rls, c.relforcerowsecurity as force,
             exists (select 1 from pg_policies p
                     where p.tablename = c.relname and p.policyname = 'tenant_isolation') as policy
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and (c.relname = 'tenant' or exists (
          select 1 from information_schema.columns col
          where col.table_schema = 'public' and col.table_name = c.relname
            and col.column_name = 'tenant_id'))
      order by 1`;
    expect(tabelle.map((t) => t.nome)).toEqual([
      'accesso_ispettore',
      'addetto',
      'addetto_sede',
      'adempimento_regionale',
      'allegato',
      'attestato_formazione',
      'attrezzatura',
      'audit_catena',
      'audit_log',
      'avviso_richiamo',
      'categoria_documento',
      'checklist_verifica',
      'cliente',
      'codice_materia_prima',
      'codice_prodotto',
      'compilazione_documento',
      'comunicazione_personale',
      'conservazione_dati',
      'contaminazione_crociata',
      'contatore_codice_lotto',
      'contenitore_rifiuti',
      'controllo_atteso',
      'criterio_qualifica',
      'cultura_impostazioni',
      'dati_legali_azienda',
      'ddt',
      'dispositivo',
      'documento',
      'documento_testo',
      'documento_versione',
      'durata_interna',
      'emergenza',
      'emergenza_evento',
      'emergenza_tipo',
      'esito_analisi',
      'etichetta_interna',
      'etichetta_prodotto',
      'evidenza_cultura',
      'export_job',
      'fase_processo',
      'file',
      'firma',
      'food_cost_prodotto',
      'formato_codice_lotto',
      'formato_stampa_etichetta',
      'fornitore',
      'giacenza_etichettata',
      'gravita_nc',
      'idoneita_manipolazione',
      'impostazioni_etichetta_interna',
      'impostazioni_giacenze',
      'impostazioni_igiene_personale',
      'invito',
      'layout_etichetta',
      'locale',
      'lotto',
      'lotto_blocco',
      'lotto_costo',
      'lotto_interno',
      'lotto_produzione',
      'lotto_produzione_consumo',
      'manuale_autocontrollo',
      'manuale_haccp',
      'manutenzione_intervento',
      'manutenzione_piano',
      'materia_prima',
      'materia_prima_scheda',
      'matrice_rischio',
      'membership',
      'membership_sede',
      'menu_allergeni',
      'menu_allergeni_voce',
      'modello_documento',
      'modello_registro',
      'modello_registro_versione',
      'nc_contatore',
      'nc_evento',
      'non_conformita',
      'notifica',
      'notifica_invio',
      'notifica_outbox',
      'pericolo',
      'permesso_override',
      'piano',
      'piano_sezione',
      'piano_versione',
      'planimetria_locale',
      'preparazione',
      'preparazione_ingrediente',
      'presa_visione_comunicazione',
      'procedura',
      'procedura_versione',
      'prodotto_pulizia',
      'profilo_regionale',
      'proposta_piano',
      'punto_controllo',
      'punto_critico',
      'qualifica_fornitori_config',
      'registrazione',
      'regola_notifica',
      'responsabile_haccp',
      'ricetta',
      'ricetta_ingrediente',
      'richiamo',
      'riesame_piano',
      'riferimento_collegamento',
      'riferimento_normativo',
      'scadenza_avvisata',
      'scheda_prodotto',
      'scia_sede',
      'scorta_minima_materia',
      'sede',
      'segnalazione_personale',
      'spedizione',
      'spedizione_riga',
      'stampa_etichetta_prodotto',
      'strumento_misura',
      'tenant',
      'traduzione_etichetta',
      'valutazione_fornitore',
      'verifica_interna',
      'verifica_strumento',
      'voce_campionamento',
      'voce_piano_pulizie',
    ]);
    for (const t of tabelle)
      expect(t, t.nome).toMatchObject({ rls: true, force: true, policy: true });
  });
});

describe('isolamento tenant', () => {
  it('senza contesto non si vede nessuna riga', async () => {
    expect(await conn.db.select().from(tenant)).toEqual([]);
    expect(await conn.db.select().from(sede)).toEqual([]);
    expect(await conn.db.select().from(membership)).toEqual([]);
    expect(await conn.db.select().from(membershipSede)).toEqual([]);
  });

  it('senza contesto non si può scrivere', async () => {
    const msg = await erroreDi(conn.db.insert(sede).values({ tenantId: A, nome: 'intrusa' }));
    expect(msg).toMatch(/row-level security/);
  });

  it('un tenant vede solo i propri dati', async () => {
    const dati = await withTenant(conn.db, ctxA, async (tx) => ({
      tenant: await tx.select({ id: tenant.id }).from(tenant),
      sedi: await tx.select({ id: sede.id }).from(sede),
      membership: await tx.select({ tenantId: membership.tenantId }).from(membership),
      membershipSede: await tx.select().from(membershipSede),
    }));
    expect(dati.tenant).toEqual([{ id: A }]);
    expect(dati.sedi.map((s) => s.id).sort()).toEqual([SEDE_A1, SEDE_A2].sort());
    expect(dati.membership).toHaveLength(2);
    expect(dati.membership.every((m) => m.tenantId === A)).toBe(true);
    expect(dati.membershipSede.every((m) => m.tenantId === A)).toBe(true);
  });

  it('un tenant non può scrivere né modificare i dati di un altro', async () => {
    await withTenant(conn.db, ctxA, async (tx) => {
      const aggiornate = await tx
        .update(sede)
        .set({ nome: 'rubata' })
        .where(eq(sede.id, SEDE_B1))
        .returning({ id: sede.id });
      expect(aggiornate).toEqual([]);
      const tenantAggiornati = await tx
        .update(tenant)
        .set({ ragioneSociale: 'rubata' })
        .where(eq(tenant.id, B))
        .returning({ id: tenant.id });
      expect(tenantAggiornati).toEqual([]);
    });
    const [b1] = await admin<{ nome: string }[]>`select nome from sede where id = ${SEDE_B1}`;
    expect(b1?.nome).toBe('B unica');

    const msg = await erroreDi(
      withTenant(conn.db, ctxA, (tx) => tx.insert(sede).values({ tenantId: B, nome: 'intrusa' })),
    );
    expect(msg).toMatch(/row-level security/);

    // Spostare una propria riga in un altro tenant è vietato dal WITH CHECK.
    const msgSposta = await erroreDi(
      withTenant(conn.db, ctxA, (tx) =>
        tx.update(sede).set({ tenantId: B }).where(eq(sede.id, SEDE_A1)),
      ),
    );
    expect(msgSposta).toMatch(/row-level security/);
  });

  it('il contesto vale solo nella transazione e non passa alla successiva', async () => {
    const dentro = await withTenant(conn.db, ctxA, (tx) => tx.select().from(sede));
    expect(dentro).toHaveLength(2);
    expect(await conn.db.select().from(sede)).toEqual([]);
  });

  it('withTenant rifiuta contesti non validi senza aprire la transazione', async () => {
    await expect(
      withTenant(conn.db, { ...ctxA, tenantId: "x' or true --" }, (tx) => tx.select().from(sede)),
    ).rejects.toThrow();
    await expect(
      withTenant(conn.db, { ...ctxA, sedi: ['*'] }, (tx) => tx.select().from(sede)),
    ).rejects.toThrow();
  });
});

describe('ambito sede', () => {
  it('limita le righe visibili alle sedi consentite', async () => {
    const soloA2 = await withTenant(
      conn.db,
      { tenantId: A, userId: UTENTE_MULTI, sedi: [SEDE_A2] },
      (tx) => tx.select({ id: sede.id }).from(sede),
    );
    expect(soloA2).toEqual([{ id: SEDE_A2 }]);

    const nessuna = await withTenant(conn.db, { ...ctxA, sedi: [] }, (tx) =>
      tx.select().from(sede),
    );
    expect(nessuna).toEqual([]);

    // Una sede di un altro tenant non diventa visibile anche se elencata nel contesto.
    const altroTenant = await withTenant(conn.db, { ...ctxA, sedi: [SEDE_A1, SEDE_B1] }, (tx) =>
      tx.select({ id: sede.id }).from(sede),
    );
    expect(altroTenant).toEqual([{ id: SEDE_A1 }]);
  });

  it('impedisce di creare o modificare sedi fuori ambito', async () => {
    const ctxA2: ContestoTenant = { tenantId: A, userId: UTENTE_MULTI, sedi: [SEDE_A2] };
    const msg = await erroreDi(
      withTenant(conn.db, ctxA2, (tx) => tx.insert(sede).values({ tenantId: A, nome: 'nuova' })),
    );
    expect(msg).toMatch(/row-level security/);
    const aggiornate = await withTenant(conn.db, ctxA2, (tx) =>
      tx.update(sede).set({ nome: 'x' }).where(eq(sede.id, SEDE_A1)).returning({ id: sede.id }),
    );
    expect(aggiornate).toEqual([]);
  });
});

describe('contesto utente e vincoli', () => {
  it('withUtente vede le proprie membership e i relativi tenant, nessun altro dato aziendale', async () => {
    const dati = await withUtente(conn.db, UTENTE_MULTI, async (tx) => ({
      membership: await tx
        .select({ tenantId: membership.tenantId, utenteId: membership.utenteId })
        .from(membership),
      tenant: await tx.select({ id: tenant.id }).from(tenant),
      sedi: await tx.select().from(sede),
    }));
    expect(dati.membership.map((m) => m.tenantId).sort()).toEqual([A, B].sort());
    expect(dati.membership.every((m) => m.utenteId === UTENTE_MULTI)).toBe(true);
    expect(dati.tenant.map((t) => t.id).sort()).toEqual([A, B].sort());
    expect(dati.sedi).toEqual([]);
    const soloA = await withUtente(conn.db, UTENTE_A, (tx) =>
      tx.select({ id: tenant.id }).from(tenant),
    );
    expect(soloA).toEqual([{ id: A }]);
  });

  it('tenant_membro: niente tenant con membership non attiva, sola lettura, mai dentro withTenant', async () => {
    const utente = randomUUID();
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, valido_dal) values
      (${utente}, ${A}, 'admin', 'revocato', now()),
      (${utente}, ${B}, 'admin', 'attivo', now() + interval '1 day')`;
    expect(await withUtente(conn.db, utente, (tx) => tx.select().from(tenant))).toEqual([]);

    // La policy è solo in lettura: con withUtente non si modifica il tenant.
    const aggiornati = await withUtente(conn.db, UTENTE_A, (tx) =>
      tx.update(tenant).set({ ragioneSociale: 'x' }).where(eq(tenant.id, A)).returning(),
    );
    expect(aggiornati).toEqual([]);

    // Dentro withTenant resta visibile solo il tenant del contesto, anche se si è membri di altri.
    const visti = await withTenant(
      conn.db,
      { tenantId: A, userId: UTENTE_MULTI, sedi: [SEDE_A2] },
      (tx) => tx.select({ id: tenant.id }).from(tenant),
    );
    expect(visti).toEqual([{ id: A }]);
  });

  it('withUtente vede in sola lettura le sedi assegnate alle proprie membership, non quelle altrui', async () => {
    const proprie = await withUtente(conn.db, UTENTE_MULTI, (tx) =>
      tx.select().from(membershipSede),
    );
    expect(proprie).toEqual([{ tenantId: A, membershipId: MEMB_MULTI_A, sedeId: SEDE_A2 }]);
    expect(await withUtente(conn.db, UTENTE_A, (tx) => tx.select().from(membershipSede))).toEqual(
      [],
    );
    const msg = await erroreDi(
      withUtente(conn.db, UTENTE_MULTI, (tx) =>
        tx
          .insert(membershipSede)
          .values({ tenantId: A, membershipId: MEMB_MULTI_A, sedeId: SEDE_A1 }),
      ),
    );
    expect(msg).toMatch(/row-level security/);
  });

  it('membershipNelTenant: ruolo e ambito sedi della membership attiva, null altrove', async () => {
    expect(await membershipNelTenant(conn.db, UTENTE_MULTI, A)).toEqual({
      id: MEMB_MULTI_A,
      ruolo: 'dipendente',
      sedi: [SEDE_A2],
      statoTenant: 'prova',
      piano: 'base',
      featureFlags: {},
      override: [],
    });
    expect(await membershipNelTenant(conn.db, UTENTE_MULTI, B)).toMatchObject({
      ruolo: 'consulente',
      sedi: '*',
    });
    expect(await membershipNelTenant(conn.db, UTENTE_A, B)).toBeNull();
  });

  it('membershipNelTenant riporta lo stato del tenant', async () => {
    try {
      await admin`update tenant set stato = 'sospeso' where id = ${B}`;
      expect(await membershipNelTenant(conn.db, UTENTE_B, B)).toMatchObject({
        statoTenant: 'sospeso',
      });
    } finally {
      await admin`update tenant set stato = 'prova' where id = ${B}`;
    }
  });

  it('le FK composte impediscono di collegare righe di tenant diversi', async () => {
    const msg = await erroreDi(admin`
      insert into membership_sede (tenant_id, membership_id, sede_id)
      values (${A}, ${MEMB_MULTI_A}, ${SEDE_B1})`);
    expect(msg).toMatch(/membership_sede_sede_fk/);
  });

  it('la membership di un auditor richiede una scadenza', async () => {
    const msg = await erroreDi(admin`
      insert into membership (utente_id, tenant_id, ruolo) values (${UTENTE_B}, ${A}, 'auditor')`);
    expect(msg).toMatch(/membership_auditor_scadenza/);
  });

  it('piano del tenant: default base, valori non previsti rifiutati (F-013)', async () => {
    const [t] = await admin<{ piano: string }[]>`select piano from tenant where id = ${A}`;
    expect(t?.piano).toBe('base');
    const msg = await erroreDi(admin`update tenant set piano = 'platino' where id = ${A}`);
    expect(msg).toMatch(/tenant_piano/);
  });
});

// ── corsia B ──
// F-340 (docs/security/threat-crm.md, S-02, S-40…S-42, S-58): permessi del CRM interno provati
// con connessioni che il database vede aperte dal ruolo, nei due sensi. Il catalogo è controllato
// in `isolamento.test.ts`; qui si prova che il database rifiuta davvero.
import { UTENTE_SISTEMA } from './contesto.js';
import { COLONNE_LETTE_CRM } from './crm/permessi.js';
import { connessioneCome } from './crm/prova.js';

describe('CRM interno: permessi nei due sensi', () => {
  const urlAdminDb = urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb);
  const come: Record<string, postgres.Sql> = {};
  let programma: postgres.Sql;

  beforeAll(async () => {
    for (const ruolo of ['crm_app', 'crm_ops', 'crm_lettore', 'crm_scrittore']) {
      come[ruolo] = await connessioneCome(urlAdminDb, ruolo);
    }
    // Il programma: una connessione vera di `app_user`.
    programma = postgres(url, { max: 1, onnotice: () => undefined });
  });
  afterAll(async () => {
    for (const sql of Object.values(come)) await sql.end({ timeout: 5 });
    await programma.end({ timeout: 5 });
  });

  /** Il database deve rifiutare per permesso negato (42501), non per un altro errore. */
  async function negato(ruolo: string, comando: string): Promise<void> {
    const sql = come[ruolo];
    if (!sql) throw new Error(`nessuna connessione per ${ruolo}`);
    let codice: string | undefined = 'nessun errore';
    try {
      await sql.unsafe(comando);
    } catch (e) {
      codice = (e as { code?: string }).code;
    }
    expect(codice, `${ruolo}: ${comando}`).toBe('42501');
  }

  it('le connessioni di prova sono davvero quelle dei ruoli', async () => {
    for (const [ruolo, sql] of Object.entries(come)) {
      const [io] = await sql<{ sessione: string; corrente: string; super: string }[]>`
        select session_user::text as sessione, current_user::text as corrente,
               current_setting('is_superuser') as super`;
      expect(io).toEqual({ sessione: ruolo, corrente: ruolo, super: 'off' });
    }
    // Controprova: ciò che è concesso funziona, quindi i rifiuti sotto non sono a vuoto.
    expect(await come['crm_app']?.unsafe('select count(*) from crm.operatore')).toHaveLength(1);
    expect(await come['crm_ops']?.unsafe('select count(*) from crm.sessione')).toHaveLength(1);
  });

  it('S-40: crm_app e crm_ops non leggono né scrivono i dati del programma', async () => {
    for (const ruolo of ['crm_app', 'crm_ops']) {
      for (const tabella of [
        'tenant',
        'sede',
        'utente',
        'membership',
        'sessione',
        'account_auth',
        'verifica_auth',
        'audit_log',
        'audit_accessi',
        'audit_catena',
        'dati_legali_azienda',
        'registrazione',
        'file',
      ]) {
        await negato(ruolo, `select 1 from public.${tabella} limit 1`);
      }
      await negato(ruolo, `update public.tenant set stato = 'sospeso'`);
      await negato(ruolo, `update public.tenant set piano = 'enterprise'`);
      await negato(
        ruolo,
        `insert into public.audit_log (tenant_id, attore, azione, entita_tipo)
         values ('${A}', 'sistema', 'prova', 'prova')`,
      );
      await negato(ruolo, `insert into public.audit_accessi (azione) values ('login')`);
      // La coda dei lavori del programma.
      await negato(ruolo, 'select 1 from pgboss.job limit 1');
      // Niente oggetti propri: né tabelle temporanee né tabelle negli schemi.
      await negato(ruolo, 'create temporary table prova_crm (x int)');
      await negato(ruolo, 'create table crm.prova_crm (x int)');
      await negato(ruolo, 'create table public.prova_crm (x int)');
    }
  });

  it('S-42: il contesto di sessione, anche con l’utente di sistema, non dà nulla al CRM', async () => {
    for (const ruolo of ['crm_app', 'crm_ops']) {
      const sql = come[ruolo];
      if (!sql) throw new Error('connessione mancante');
      const tentativi = [
        'select 1 from public.tenant limit 1',
        'select 1 from public.audit_log limit 1',
        'select * from public.tenant_da_elaborare()',
        `select * from public.accessi_operatore('a@esempio.test', 10)`,
        'select * from public.audit_catena_testa()',
        'select public.spazio_file_tenant()',
        'select * from public.audit_accessi_verifica()',
      ];
      for (const comando of tentativi) {
        let codice: string | undefined = 'nessun errore';
        try {
          await sql.begin(async (tx) => {
            await tx`select set_config('app.user_id', ${UTENTE_SISTEMA}, true),
                            set_config('app.tenant_id', ${A}, true),
                            set_config('app.sedi', '*', true)`;
            await tx.unsafe(comando);
          });
        } catch (e) {
          codice = (e as { code?: string }).code;
        }
        expect(codice, `${ruolo}: ${comando}`).toBe('42501');
      }
    }
  });

  it('S-02: il servizio non crea né cancella operatori e non crea collegamenti di attivazione', async () => {
    const id = randomUUID();
    await negato(
      'crm_app',
      `insert into crm.operatore (email, nome) values ('nuovo@esempio.test', 'Nuovo')`,
    );
    await negato('crm_app', 'delete from crm.operatore');
    await negato('crm_app', `update crm.operatore set email = 'altra@esempio.test'`);
    await negato('crm_app', `update crm.operatore set nome = 'Altro'`);
    await negato('crm_app', 'update crm.operatore set disattivato_il = null');
    await negato(
      'crm_app',
      `insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il)
       values ('${id}', 'attivazione', repeat('a', 64), now() + interval '1 hour')`,
    );
    await negato('crm_app', `update crm.attivazione set scade_il = now() + interval '1 year'`);
    await negato('crm_app', `update crm.attivazione set token_hash = repeat('b', 64)`);
    await negato('crm_app', 'delete from crm.attivazione');
    // Della sessione il servizio non sposta la scadenza e non cambia titolare né token.
    await negato('crm_app', `update crm.sessione set scade_il = now() + interval '1 year'`);
    await negato('crm_app', `update crm.sessione set operatore_id = '${id}'`);
    await negato('crm_app', `update crm.sessione set token_hash = repeat('c', 64)`);
    await negato('crm_app', 'delete from crm.sessione');
    // I comandi sul server non cancellano operatori e non toccano le sfide.
    await negato('crm_ops', 'delete from crm.operatore');
    await negato('crm_ops', 'select 1 from crm.sfida limit 1');
    await negato('crm_ops', `update crm.sessione set scade_il = now() + interval '1 year'`);
    await negato('crm_ops', 'delete from crm.sessione');
  });

  it('S-58: registro senza UPDATE, DELETE e TRUNCATE; la testa della catena non si tocca', async () => {
    for (const ruolo of ['crm_app', 'crm_ops']) {
      await negato(ruolo, `update crm.registro set azione = 'altra'`);
      await negato(ruolo, 'delete from crm.registro');
      await negato(ruolo, 'truncate crm.registro');
      await negato(ruolo, 'select 1 from crm.registro_testa');
      await negato(ruolo, `insert into crm.registro_testa (progressivo, hash) values (1, 'x')`);
      await negato(ruolo, `update crm.registro_testa set hash = 'x'`);
      await negato(ruolo, 'delete from crm.registro_testa');
      // Le funzioni interne della catena non si chiamano da fuori.
      await negato(ruolo, 'select crm.registro_hash(r) from crm.registro r');
      await negato(ruolo, 'alter table crm.registro disable trigger all');
      await negato(ruolo, 'drop trigger registro_immutabile on crm.registro');
    }
  });

  it('S-50: crm_scrittore, fuori dalle funzioni, non vede e non cambia righe; crm_lettore solo le colonne concesse, e non scrive', async () => {
    await negato('crm_lettore', 'select 1 from crm.operatore limit 1');
    await negato('crm_lettore', `update public.tenant set stato = 'sospeso'`);
    for (const ruolo of ['crm_lettore', 'crm_scrittore']) {
      await negato(ruolo, 'select 1 from crm.registro limit 1');
      await negato(ruolo, `delete from public.audit_log`);
      await negato(
        ruolo,
        `insert into public.utente (id, email) values ('${randomUUID()}', 'x@esempio.test')`,
      );
    }
    for (const tabella of ['utente', 'audit_log', 'sede']) {
      await negato('crm_scrittore', `select 1 from public.${tabella} limit 1`);
    }
    for (const vietato of [
      'select ragione_sociale from public.tenant',
      `update public.tenant set ragione_sociale = 'x'`,
      `insert into public.tenant (ragione_sociale) values ('x')`,
      'delete from public.tenant',
      'select ruolo from public.membership',
      `update public.membership set stato = 'revocato'`,
      'select password_hash from crm.operatore',
      'select token_hash from crm.sessione',
      'update crm.sessione set chiusa_il = null',
      `insert into public.audit_log (tenant_id, attore, azione, entita_tipo, ip, progressivo, hash)
         values ('${A}', 'piattaforma', 'cambia_stato', 'azienda', '203.0.113.7', 0, '')`,
    ]) {
      await negato('crm_scrittore', vietato);
    }
    // Le colonne concesse, senza l'azienda del contesto, non danno nessuna riga.
    const scrittore = come['crm_scrittore'];
    if (!scrittore) throw new Error('connessione mancante');
    expect([...(await scrittore.unsafe('select id, stato from public.tenant'))]).toEqual([]);
    expect([...(await scrittore.unsafe('select tenant_id from public.membership'))]).toEqual([]);
    expect((await scrittore.unsafe(`update public.tenant set stato = 'sospeso'`)).count).toBe(0);
    // Ogni colonna e ogni tabella del programma, dal catalogo: ciò che non è nell'elenco è negato.
    const colonne = await admin<{ tabella: string; colonna: string }[]>`
      select c.relname as tabella, a.attname as colonna
      from pg_class c join pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
        and a.attnum > 0 and not a.attisdropped order by 1, 2`;
    const concesse = new Set(
      Object.entries(COLONNE_LETTE_CRM).flatMap(([t, cc]) => cc.map((c) => `${t}.${c}`)),
    );
    const lette: string[] = [];
    let negate = 0;
    const lettore = come['crm_lettore'];
    if (!lettore) throw new Error('connessione mancante');
    for (const { tabella, colonna } of colonne) {
      try {
        await lettore.unsafe(`select "${colonna}" from public."${tabella}" limit 1`);
        lette.push(`${tabella}.${colonna}`);
      } catch (e) {
        expect((e as { code?: string }).code, `${tabella}.${colonna}`).toBe('42501');
        negate += 1;
      }
    }
    expect(lette.sort()).toEqual([...concesse].sort());
    expect(negate).toBeGreaterThan(500);
    await negato('crm_lettore', 'select * from public.utente limit 1');
    await negato('crm_lettore', 'select * from public.tenant limit 1');
    await negato('crm_lettore', 'select email from public.utente limit 1');
    // Non esegue le funzioni del programma che danno dati né quelle interne del CRM.
    await negato('crm_lettore', 'select * from public.audit_catena_testa()');
    await negato('crm_lettore', 'select * from crm.registro_verifica()');
  });

  it('S-54: app_user non scrive mai come `piattaforma`, in nessun contesto', async () => {
    for (const utente of ['00000000-0000-0000-0000-000000000000', randomUUID(), '']) {
      const tentativo = programma.begin(async (tx) => {
        await tx`select set_config('app.tenant_id', ${A}, true),
          set_config('app.user_id', ${utente}, true), set_config('app.sedi', '*', true)`;
        await tx`insert into audit_log (tenant_id, attore, azione, entita_tipo, entita_id, motivo,
            progressivo, hash)
          values (${A}, 'piattaforma', 'cambia_stato', 'azienda', ${A}, 'x', 0, '')`;
      });
      await expect(tentativo, utente).rejects.toThrow('attore piattaforma riservato al CRM');
    }
  });

  it('S-44: dalle funzioni di lettura non escono persone, e si chiamano solo da crm_app', async () => {
    const funzioni = await admin<{ chiamata: string }[]>`
      select n.nspname || '.' || p.proname as chiamata
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'crm_lettura' order by 1`;
    const argomenti: Record<string, string> = {
      'crm_lettura.aziende': '()',
      'crm_lettura.sedi': `('${A}')`,
      'crm_lettura.utilizzo_aziende': '()',
      'crm_lettura.operazioni_giornaliere': `(current_date - 30, current_date)`,
      'crm_lettura.utenti_attivi_settimanali': `('${A}', 4)`,
    };
    // Una funzione nuova deve essere aggiunta qui, con una chiamata che la provi.
    expect(funzioni.map((f) => f.chiamata)).toEqual(Object.keys(argomenti).sort());
    const servizio = come['crm_app'];
    if (!servizio) throw new Error('connessione mancante');
    let uscito = '';
    for (const f of funzioni) {
      const chiamata = `select * from ${f.chiamata}${argomenti[f.chiamata] ?? '()'}`;
      uscito += JSON.stringify(await servizio.unsafe(chiamata));
      // Solo il servizio: né i comandi, né i proprietari, né il programma.
      await negato('crm_ops', chiamata);
      await negato('crm_scrittore', chiamata);
      let codice: string | undefined = 'nessun errore';
      try {
        await programma.unsafe(chiamata);
      } catch (e) {
        codice = (e as { code?: string }).code;
      }
      expect(codice, `app_user: ${chiamata}`).toBe('42501');
    }
    // Controprova: i dati delle aziende escono davvero (tutte, senza contesto di sessione).
    expect(uscito).toContain(A);
    expect(uscito).toContain(B);
    expect(uscito).toContain('Trattoria A');
    // Nessun identificativo e nessun contatto di una persona.
    const persone = await admin<{ id: string; email: string }[]>`select id, email from utente`;
    expect(persone.length).toBeGreaterThanOrEqual(3);
    for (const p of persone) {
      expect(uscito.includes(p.id), `utente ${p.id}`).toBe(false);
      expect(uscito.includes(p.email), `email di ${p.id}`).toBe(false);
    }
    expect(uscito).not.toContain('esempio.test');
    // Dopo le chiamate il servizio continua a non leggere le tabelle.
    await negato('crm_app', 'select 1 from public.tenant limit 1');
    const [sedi] = await servizio<
      { v: string | null }[]
    >`select current_setting('app.sedi', true) as v`;
    expect(sedi?.v ?? '').toBe('');
  });

  it('S-41: il programma (app_user) non legge crm e non esegue le sue funzioni, in nessun contesto', async () => {
    // Tabelle e funzioni del CRM elencate dal catalogo: quelle nuove sono provate da sole.
    const tabelle = await admin<{ nome: string }[]>`
      select n.nspname || '.' || c.relname as nome
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname like 'crm%' and c.relkind in ('r', 'p', 'v', 'm') order by 1`;
    const funzioni = await admin<{ chiamata: string }[]>`
      select n.nspname || '.' || p.proname || '(' || coalesce((
               select string_agg('null::' || format_type(t, null), ', ' order by ord)
               from unnest(p.proargtypes::oid[]) with ordinality as a(t, ord)), '') || ')'
             as chiamata
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname like 'crm%' and p.prorettype <> 'pg_catalog.trigger'::regtype order by 1`;
    expect(tabelle.length).toBeGreaterThanOrEqual(8);
    expect(funzioni.length).toBeGreaterThanOrEqual(1);
    const comandi = [
      ...tabelle.map((t) => `select 1 from ${t.nome} limit 1`),
      ...funzioni.map((f) => `select ${f.chiamata}`),
      `insert into crm.registro (attore, azione) values ('operatore', 'prova.finta')`,
      `insert into crm.operatore (email, nome) values ('intruso@esempio.test', 'Intruso')`,
      `update crm.sessione set chiusa_il = now(), motivo_chiusura = 'comando'`,
      'delete from crm.blocco_accesso',
    ];
    const contesti: { nome: string; imposta: (tx: postgres.TransactionSql) => Promise<unknown> }[] =
      [
        { nome: 'senza contesto', imposta: () => Promise.resolve() },
        {
          nome: 'utente di sistema',
          imposta: (tx) => tx`select set_config('app.user_id', ${UTENTE_SISTEMA}, true)`,
        },
        {
          nome: 'utente di sistema dentro un’azienda',
          imposta: (tx) => tx`select set_config('app.user_id', ${UTENTE_SISTEMA}, true),
                                   set_config('app.tenant_id', ${A}, true),
                                   set_config('app.sedi', '*', true)`,
        },
        {
          nome: 'amministratore di un’azienda',
          imposta: (tx) => tx`select set_config('app.user_id', ${UTENTE_A}, true),
                                   set_config('app.tenant_id', ${A}, true),
                                   set_config('app.sedi', '*', true)`,
        },
      ];
    for (const contesto of contesti) {
      for (const comando of comandi) {
        let codice: string | undefined = 'nessun errore';
        try {
          await programma.begin(async (tx) => {
            await contesto.imposta(tx);
            await tx.unsafe(comando);
          });
        } catch (e) {
          codice = (e as { code?: string }).code;
        }
        expect(codice, `app_user, ${contesto.nome}: ${comando}`).toBe('42501');
      }
    }
    // Il programma non può nemmeno fingersi una connessione del CRM.
    let codice: string | undefined = 'nessun errore';
    try {
      await programma.unsafe('set session authorization crm_app');
    } catch (e) {
      codice = (e as { code?: string }).code;
    }
    expect(codice).toBe('42501');
    codice = 'nessun errore';
    try {
      await programma.unsafe('set role crm_app');
    } catch (e) {
      codice = (e as { code?: string }).code;
    }
    expect(codice).toBe('42501');
  });
});
// ── fine corsia B ──
