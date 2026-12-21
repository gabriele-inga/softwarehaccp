/**
 * F-352: funzioni di `crm_azioni` e attore `piattaforma` su PostgreSQL reale, con connessioni vere
 * del CRM (`crm_app`) e del programma (`app_user`). Oltre a ciò che cambia, si prova che non cambia
 * nient'altro: né un'altra colonna, né un'altra tabella, né un'altra azienda.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  applicaMigrazioni,
  leggiDestinazione,
  ricreaDatabase,
  urlAdminPer,
} from '../amministrazione.js';
import { audit, verificaCatenaAudit } from '../audit.js';
import { creaDb, type ConnessioneDb } from '../client.js';
import { UTENTE_SISTEMA, withTenant } from '../contesto.js';
import {
  cambiaEccezioniCrm,
  cambiaPianoCrm,
  cambiaStatoCrm,
  passaggiCrm,
  type RifiutoAzioneCrm,
} from './azioni.js';
import { PERMESSI_SCRITTORE_CRM, RUOLI_CRM, SEQUENZE_SCRITTORE_CRM } from './permessi.js';
import { connessioneCome } from './prova.js';

const { url: urlComune, urlAdmin } = inject('dbTest');
// Un database suo: qui le righe restano scritte e si confronta l'impronta di tutte le tabelle,
// mentre gli altri file di prova girano insieme sul database comune.
const nomeDb = `${leggiDestinazione(urlComune).nomeDb}_azioni`;
const urlDb = urlAdminPer(urlAdmin, nomeDb);
const url = Object.assign(new URL(urlComune), { pathname: `/${nomeDb}` }).toString();
const MOTIVO = 'Motivo riservato di prova';
const STATI = ['prova', 'attivo', 'sospeso', 'disdetto'];

let admin: postgres.Sql;
let app: postgres.Sql;
let altroCrm: postgres.Sql;
let programma: ConnessioneDb;
let operatore: string;
let sessione: string;

const hash = () => randomBytes(32).toString('hex');
async function nuovoOperatore(): Promise<string> {
  const [o] = await admin<{ id: string }[]>`
    insert into crm.operatore (email, nome, password_hash, totp_segreto, totp_attivato_il)
    values (${`az-${randomUUID()}@esempio.test`}, 'Operatore Riservato',
      '$argon2id$v=19$m=65536,t=3,p=1$c2FsZQ$aGFzaA',
      ${'v1.AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBA.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC'}, now())
    returning id`;
  return o?.id ?? '';
}
async function nuovaSessione(di: string, o: { attivita?: string; scade?: string } = {}) {
  const [r] = await admin<{ id: string }[]>`
    insert into crm.sessione (token_hash, operatore_id, creato_il, ultima_attivita_il, scade_il,
      user_agent_hash)
    values (${hash()}, ${di}, now() - interval '11 hours', now() + ${o.attivita ?? '0'}::interval,
      now() + ${o.scade ?? '30 minutes'}::interval, ${hash()}) returning id`;
  return r?.id ?? '';
}
async function nuovaAzienda(
  o: { stato?: string; piano?: string; flag?: Record<string, unknown> } = {},
): Promise<string> {
  const id = randomUUID();
  await admin`insert into tenant (id, ragione_sociale, stato, piano, feature_flags)
    values (${id}, 'Azienda di prova', ${o.stato ?? 'prova'}, ${o.piano ?? 'base'},
      ${JSON.stringify(o.flag ?? {})}::text::jsonb)`;
  return id;
}
const chi = () => ({
  motivo: MOTIVO,
  operatoreId: operatore,
  sessioneId: sessione,
  ip: '203.0.113.7',
  userAgent: 'Browser riservato',
  requestId: 'req-prova',
});
type Extra = Partial<ReturnType<typeof chi>> & { sql?: postgres.Sql };
const stato = (
  aziendaId: string,
  atteso: string,
  nuovo: string,
  causale: string,
  { sql = app, ...altro }: Extra = {},
) => cambiaStatoCrm(sql, { ...chi(), aziendaId, atteso, nuovo, causale, ...altro });
const rifiutato = (p: Promise<unknown>, rifiuto: RifiutoAzioneCrm) =>
  expect(p).rejects.toMatchObject({ rifiuto });

const azienda = async (id: string) => {
  const [r] = await admin`select stato, piano, feature_flags as flag from tenant where id = ${id}`;
  return r;
};
const righeAzienda = (id: string) => admin`
  select attore, utente_id, azione, entita_tipo, entita_id, sede_id, prima, dopo, motivo, ip,
    user_agent, request_id from audit_log where tenant_id = ${id} order by progressivo`;
const righeCrm = (id: string) => admin`
  select attore, operatore_id, azione, dettagli, ip, user_agent, request_id
  from crm.registro where azienda_id = ${id} order by progressivo`;
const ctx = (tenantId: string) => ({ tenantId, userId: UTENTE_SISTEMA, sedi: '*' as const });

/** Impronta di ogni tabella del database fuori dai cataloghi, riga per riga. */
async function impronta(): Promise<Record<string, string[]>> {
  const tabelle = await admin<{ schema: string; tabella: string }[]>`
    select n.nspname as schema, c.relname as tabella
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p') and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'`;
  expect(tabelle.length).toBeGreaterThan(100);
  const r: Record<string, string[]> = {};
  for (const { schema, tabella } of tabelle) {
    const righe = await admin<{ riga: string }[]>`
      select to_jsonb(x)::text as riga from ${admin(`${schema}.${tabella}`)} x order by 1`;
    r[`${schema}.${tabella}`] = righe.map((x) => x.riga);
  }
  return r;
}

beforeAll(async () => {
  await ricreaDatabase(urlAdmin, nomeDb);
  await applicaMigrazioni(urlAdmin, nomeDb);
  admin = postgres(urlDb, { max: 1, onnotice: () => undefined });
  app = await connessioneCome(urlDb, RUOLI_CRM.app);
  altroCrm = await connessioneCome(urlDb, RUOLI_CRM.app);
  programma = creaDb(url);
  operatore = await nuovoOperatore();
  sessione = await nuovaSessione(operatore);
});
afterAll(async () => {
  await Promise.all([admin.end(), app.end(), altroCrm.end(), programma.chiudi()]);
  const cluster = postgres(urlAdmin, { max: 1, onnotice: () => undefined });
  await cluster.unsafe(`drop database if exists ${nomeDb} with (force)`);
  await cluster.end();
});

describe('passaggi e causali', () => {
  /** La tabella di docs/12-crm.md §5, scritta qui a parte: se cambia la funzione si vede. */
  const AMMESSI: Record<string, string> = {
    'prova>attivo': 'attivazione_dopo_prova',
    'prova>sospeso': 'sospensione',
    'attivo>sospeso': 'sospensione',
    'sospeso>attivo': 'riattivazione',
    'prova>disdetto': 'disdetta',
    'attivo>disdetto': 'disdetta',
    'sospeso>disdetto': 'disdetta',
    'disdetto>sospeso': 'ripristino',
  };

  it('ogni passaggio di stato con ogni causale: riescono solo quelli della tabella', async () => {
    const causali = [...new Set((await passaggiCrm(app)).map((p) => p.causale))];
    expect(causali).toHaveLength(8);
    const riusciti: string[] = [];
    for (const da of STATI) {
      for (const a of STATI) {
        for (const causale of causali) {
          const id = await nuovaAzienda({ stato: da });
          try {
            await stato(id, da, a, causale);
            riusciti.push(`${da}>${a} ${causale}`);
            expect((await azienda(id))?.stato).toBe(a);
          } catch (e) {
            expect(e).toMatchObject({ rifiuto: 'non_ammesso' });
            expect((await azienda(id))?.stato).toBe(da);
            expect(await righeAzienda(id)).toHaveLength(0);
          }
        }
      }
    }
    const attesi = Object.entries(AMMESSI).flatMap(([p, c]) => [`${p} ${c}`, `${p} correzione`]);
    expect(riusciti.sort()).toEqual(attesi.sort());
  });

  it('piano: solo i tre, diverso da adesso, con la sua causale', async () => {
    const id = await nuovaAzienda();
    const piano = (atteso: string, nuovo: string, causale: string) =>
      cambiaPianoCrm(app, { ...chi(), aziendaId: id, atteso, nuovo, causale });
    await piano('base', 'pro', 'cambio_piano');
    await piano('pro', 'enterprise', 'correzione');
    await rifiutato(piano('enterprise', 'enterprise', 'cambio_piano'), 'non_ammesso');
    await rifiutato(piano('enterprise', 'oro', 'cambio_piano'), 'non_ammesso');
    await rifiutato(piano('enterprise', 'base', 'sospensione'), 'non_ammesso');
    await rifiutato(piano('base', 'pro', 'cambio_piano'), 'cambiato_nel_frattempo');
    expect(await azienda(id)).toMatchObject({ piano: 'enterprise', stato: 'prova' });
    expect((await righeAzienda(id)).map((r) => [r.azione, r.prima, r.dopo, r.motivo])).toEqual([
      ['cambia_piano', { piano: 'base' }, { piano: 'pro' }, 'Cambio di piano'],
      ['cambia_piano', { piano: 'pro' }, { piano: 'enterprise' }, 'Correzione di un errore'],
    ]);
  });

  it('eccezioni: solo le chiavi cambiate; quelle sconosciute restano e non si mostrano', async () => {
    const flag = { ignota_al_crm: 'x', vecchia: null, sso: true, food_cost: false };
    const id = await nuovaAzienda({ flag });
    const cambia = (modifiche: Record<string, unknown>, atteso: Record<string, unknown> = flag) =>
      cambiaEccezioniCrm(app, {
        ...chi(),
        aziendaId: id,
        atteso,
        modifiche: modifiche as Record<string, boolean | null>,
        causale: 'cambio_funzioni',
      });
    await rifiutato(
      cambia({ sso: false }, { sso: true, food_cost: false }),
      'cambiato_nel_frattempo',
    );
    for (const m of [
      {},
      { sso: true },
      { nuova: null },
      { sso: 'si' },
      { SSO: true },
      { sso: 1 },
    ]) {
      await rifiutato(cambia(m), 'non_ammesso');
    }
    await rifiutato(cambia([true] as unknown as Record<string, unknown>), 'non_ammesso');
    await cambia({ sso: null, food_cost: false, calendario_attivita: true });
    expect((await azienda(id))?.flag).toEqual({
      ignota_al_crm: 'x',
      vecchia: null,
      food_cost: false,
      calendario_attivita: true,
    });
    const righe = await righeAzienda(id);
    expect(righe.map((r) => [r.azione, r.prima, r.dopo, r.motivo])).toEqual([
      [
        'cambia_eccezioni',
        { sso: true, calendario_attivita: null },
        { sso: null, calendario_attivita: true },
        'Modifica delle funzioni incluse',
      ],
    ]);
    expect(JSON.stringify([righe, await righeCrm(id)])).not.toContain('ignota');
  });
});

describe('che cosa resta scritto', () => {
  it('cambia solo l’azienda indicata: impronta di tutto il database prima e dopo', async () => {
    const flag = { sso: true };
    const id = await nuovaAzienda({ flag });
    const vicina = await nuovaAzienda({ flag });
    for (const t of [id, vicina]) {
      await admin`insert into sede (tenant_id, nome) values (${t}, 'Sede')`;
      await withTenant(programma.db, ctx(t), (tx) =>
        audit(tx, ctx(t), { azione: 'crea', entitaTipo: 'prova', dopo: { a: 1 } }),
      );
    }
    const cambi: [string, () => Promise<void>][] = [
      ['stato', () => stato(id, 'prova', 'attivo', 'attivazione_dopo_prova')],
      [
        'piano',
        () =>
          cambiaPianoCrm(app, {
            ...chi(),
            aziendaId: id,
            atteso: 'base',
            nuovo: 'pro',
            causale: 'cambio_piano',
          }),
      ],
      [
        'feature_flags',
        () =>
          cambiaEccezioniCrm(app, {
            ...chi(),
            aziendaId: id,
            atteso: flag,
            modifiche: { sso: false },
            causale: 'cambio_funzioni',
          }),
      ],
    ];
    for (const [colonna, fai] of cambi) {
      const prima = await impronta();
      await fai();
      const dopo = await impronta();
      const diverse = Object.keys(dopo).filter(
        (t) => JSON.stringify(prima[t]) !== JSON.stringify(dopo[t]),
      );
      expect(diverse.sort(), colonna).toEqual([
        'crm.registro',
        'crm.registro_testa',
        'public.audit_catena',
        'public.audit_log',
        'public.tenant',
      ]);
      // Una riga in più nei registri, nessuna toccata; una sola azienda, e solo due colonne.
      const nuove = (t: string) => (dopo[t] ?? []).filter((r) => !prima[t]?.includes(r));
      const sparite = (t: string) => (prima[t] ?? []).filter((r) => !dopo[t]?.includes(r));
      for (const t of ['public.audit_log', 'crm.registro']) {
        expect([nuove(t).length, sparite(t).length], t).toEqual([1, 0]);
      }
      expect(sparite('public.audit_catena')).toHaveLength(1);
      expect(sparite('public.audit_catena')[0]).toContain(id);
      const [vecchia, nuova] = [sparite('public.tenant'), nuove('public.tenant')].map((r) => {
        expect(r).toHaveLength(1);
        return JSON.parse(r[0] ?? '{}') as Record<string, unknown>;
      }) as [Record<string, unknown>, Record<string, unknown>];
      expect(nuova.id).toBe(id);
      expect(
        Object.keys(nuova)
          .filter((k) => JSON.stringify(nuova[k]) !== JSON.stringify(vecchia[k]))
          .sort(),
      ).toEqual(['aggiornato_il', colonna].sort());
    }
    // Le righe di prima e le nostre stanno nella stessa catena, che il programma trova integra.
    expect(await verificaCatenaAudit(programma.db, ctx(id))).toEqual({ valida: true, righe: 4 });
    expect(await verificaCatenaAudit(programma.db, ctx(vicina))).toEqual({
      valida: true,
      righe: 1,
    });
  });

  it('al cliente solo il cambio e la causale; operatore e motivo restano nel registro del CRM', async () => {
    const id = await nuovaAzienda({ stato: 'attivo' });
    await stato(id, 'attivo', 'sospeso', 'sospensione');
    expect([...(await righeAzienda(id))]).toEqual([
      {
        attore: 'piattaforma',
        utente_id: null,
        azione: 'cambia_stato',
        entita_tipo: 'azienda',
        entita_id: id,
        sede_id: null,
        prima: { stato: 'attivo' },
        dopo: { stato: 'sospeso' },
        motivo: 'Sospensione dell’account'.replace('’', "'"),
        ip: null,
        user_agent: null,
        request_id: 'req-prova',
      },
    ]);
    expect([...(await righeCrm(id))]).toEqual([
      {
        attore: 'operatore',
        operatore_id: operatore,
        azione: 'azienda.stato_cambiato',
        dettagli: {
          prima: { stato: 'attivo' },
          dopo: { stato: 'sospeso' },
          causale: 'sospensione',
          motivo: MOTIVO,
          sessione,
        },
        ip: '203.0.113.7',
        user_agent: 'Browser riservato',
        request_id: 'req-prova',
      },
    ]);
    const [testo] = await admin<{ t: string }[]>`
      select string_agg(to_jsonb(a)::text, ' ') as t from audit_log a where tenant_id = ${id}`;
    for (const segreto of [MOTIVO, operatore, sessione, 'Riservato', '203.0.113.7']) {
      expect(testo?.t).not.toContain(segreto);
    }
  });

  it('se uno dei due registri non si può scrivere, non cambia niente', async () => {
    for (const tabella of ['public.audit_log', 'crm.registro']) {
      const id = await nuovaAzienda();
      await admin.unsafe(`create function public.prova_blocca() returns trigger language plpgsql
        as $$ begin raise exception 'registro fermo'; end $$`);
      await admin.unsafe(`create trigger aaa_prova before insert on ${tabella}
        for each row execute function public.prova_blocca()`);
      try {
        await expect(stato(id, 'prova', 'attivo', 'correzione')).rejects.toThrow('registro fermo');
      } finally {
        await admin.unsafe(`drop trigger aaa_prova on ${tabella}`);
        await admin.unsafe('drop function public.prova_blocca()');
      }
      expect(await azienda(id)).toMatchObject({ stato: 'prova' });
      expect([...(await righeAzienda(id)), ...(await righeCrm(id))]).toEqual([]);
    }
  });
});

describe('chi e quando', () => {
  it('sessione di un altro, chiusa, scaduta, ferma da 30 minuti; operatore disattivato', async () => {
    const id = await nuovaAzienda();
    const prova = (o: Extra) => stato(id, 'prova', 'attivo', 'correzione', o);
    const altro = await nuovoOperatore();
    const chiusa = await nuovaSessione(operatore);
    await admin`update crm.sessione set chiusa_il = now(), motivo_chiusura = 'uscita'
      where id = ${chiusa}`;
    const spento = await nuovoOperatore();
    const sua = await nuovaSessione(spento);
    await admin`update crm.operatore set disattivato_il = now() where id = ${spento}`;
    const casi: Extra[] = [
      { operatoreId: altro },
      { sessioneId: randomUUID() },
      { sessioneId: chiusa },
      { sessioneId: await nuovaSessione(operatore, { scade: '-1 minute' }) },
      { sessioneId: await nuovaSessione(operatore, { attivita: '-31 minutes' }) },
      { operatoreId: spento, sessioneId: sua },
    ];
    for (const c of casi) await rifiutato(prova(c), 'sessione_non_valida');
    for (const motivo of ['', '   corto   ', 'x'.repeat(501)]) {
      await rifiutato(prova({ motivo }), 'motivo_non_valido');
    }
    await rifiutato(stato(randomUUID(), 'prova', 'attivo', 'correzione'), 'azienda_inesistente');
    await rifiutato(stato(id, 'attivo', 'sospeso', 'sospensione'), 'cambiato_nel_frattempo');
    expect(await azienda(id)).toMatchObject({ stato: 'prova' });
    expect([...(await righeAzienda(id)), ...(await righeCrm(id))]).toEqual([]);
    await prova({ sessioneId: await nuovaSessione(operatore, { attivita: '-29 minutes' }) });
  });

  it('il contesto di chi chiama non conta e torna com’era, anche dopo un errore', async () => {
    const id = await nuovaAzienda();
    const suo = { t: randomUUID(), u: operatore };
    // Dentro una transazione, dove un valore cambiato dalla funzione si vedrebbe.
    await app.begin(async (tx) => {
      const contesto = async () => {
        const [r] = await tx`select current_setting('app.tenant_id', true) as t,
          current_setting('app.user_id', true) as u`;
        return r;
      };
      await tx`select set_config('app.tenant_id', ${suo.t}, true),
        set_config('app.user_id', ${suo.u}, true)`;
      const cambia = (sql: postgres.TransactionSql) =>
        cambiaStatoCrm(sql, {
          ...chi(),
          aziendaId: id,
          atteso: 'prova',
          nuovo: 'attivo',
          causale: 'correzione',
        });
      await cambia(tx);
      expect(await contesto()).toEqual(suo);
      await rifiutato(
        tx.savepoint((sp) => cambia(sp)),
        'cambiato_nel_frattempo',
      );
      expect(await contesto()).toEqual(suo);
    });
    // Tutti e due partono vuoti in ogni funzione che tocca i dati del programma.
    const funzioni = await admin<{ nome: string; impostazioni: string[] }[]>`
      select proname as nome, proconfig as impostazioni from pg_proc
      where pronamespace = 'crm_azioni'::regnamespace and prosrc like '%public.%'`;
    expect(funzioni).toHaveLength(3);
    for (const f of funzioni) {
      expect(f.impostazioni, f.nome).toEqual(
        expect.arrayContaining(['app.tenant_id=', 'app.user_id=']),
      );
    }
  });

  it('insieme a chi salva: né un salvataggio né la modifica dell’azienda si bloccano a vicenda', async () => {
    // Il programma ha già scritto nel suo registro (ha il turno della catena) e poi tocca righe
    // legate all'azienda; il CRM arriva nel mezzo.
    // `turno`: l'istante in cui la riga di registro ha preso il turno e non ancora l'azienda.
    for (const caso of ['sede', 'azienda', 'turno']) {
      const id = await nuovaAzienda();
      let nostro: Promise<unknown> = Promise.resolve();
      await withTenant(programma.db, ctx(id), async (tx) => {
        if (caso === 'azienda') {
          await tx.execute(`update tenant set ragione_sociale = 'Nuova' where id = '${id}'`);
        }
        if (caso === 'turno') {
          await tx.execute(`select pg_advisory_xact_lock(hashtextextended('audit_log:${id}', 0))`);
        } else {
          await audit(tx, ctx(id), { azione: 'modifica', entitaTipo: 'azienda', dopo: { a: 1 } });
        }
        nostro = stato(id, 'prova', 'sospeso', 'sospensione');
        nostro.catch(() => undefined);
        await expect
          .poll(
            async () =>
              (
                await admin`select 1 from pg_stat_activity
                  where datname = current_database() and wait_event_type = 'Lock' and query like '%crm_azioni%'`
              ).length,
          )
          .toBe(1);
        await tx.execute(`insert into sede (tenant_id, nome) values ('${id}', 'Insieme')`);
      });
      await nostro;
      const [r] = await admin`select t.stato, t.ragione_sociale as nome, s.nome as sede
        from tenant t join sede s on s.tenant_id = t.id where t.id = ${id}`;
      expect(r).toEqual({
        stato: 'sospeso',
        nome: caso === 'azienda' ? 'Nuova' : 'Azienda di prova',
        sede: 'Insieme',
      });
      expect(await verificaCatenaAudit(programma.db, ctx(id))).toEqual({
        valida: true,
        righe: caso === 'turno' ? 1 : 2,
      });
    }
  });

  it('sessione chiusa mentre il cambio aspetta il turno di uno dei due registri: non passa', async () => {
    for (const registro of ['cliente', 'crm']) {
      const id = await nuovaAzienda();
      const sua = await nuovaSessione(operatore);
      let cambio: Promise<unknown> = Promise.resolve();
      await admin.begin(async (tx) => {
        await (registro === 'cliente'
          ? tx`select pg_advisory_xact_lock(hashtextextended(${`audit_log:${id}`}, 0))`
          : tx`select 1 from crm.registro_testa for update`);
        cambio = stato(id, 'prova', 'attivo', 'correzione', { sessioneId: sua });
        cambio.catch(() => undefined);
        await expect
          .poll(
            async () =>
              (
                await tx`select 1 from pg_locks l join pg_stat_activity a using (pid)
                  where not l.granted and a.datname = current_database()
                    and a.query like '%crm_azioni%'`
              ).length,
          )
          .toBeGreaterThan(0);
        await tx`update crm.sessione set chiusa_il = now(), motivo_chiusura = 'uscita'
          where id = ${sua}`;
      });
      await rifiutato(cambio, 'sessione_non_valida');
      expect(await azienda(id), registro).toMatchObject({ stato: 'prova' });
      expect([...(await righeAzienda(id)), ...(await righeCrm(id))]).toEqual([]);
    }
  });

  it('due cambi insieme: uno passa, l’altro è avvisato', async () => {
    for (let giro = 0; giro < 5; giro++) {
      const id = await nuovaAzienda({ stato: 'attivo' });
      const r = await Promise.allSettled([
        stato(id, 'attivo', 'sospeso', 'sospensione'),
        stato(id, 'attivo', 'disdetto', 'disdetta', { sql: altroCrm }),
      ]);
      expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(r.find((x) => x.status === 'rejected')).toMatchObject({
        reason: { rifiuto: 'cambiato_nel_frattempo' },
      });
      expect(await righeAzienda(id)).toHaveLength(1);
    }
  });
});

describe('nient’altro è possibile', () => {
  it('permessi di crm_scrittore: esattamente l’elenco, in ogni schema', async () => {
    const colonne = await admin<{ tabella: string; tipo: string; colonne: string }[]>`
      select n.nspname || '.' || c.relname as tabella, p.tipo,
        string_agg(a.attname, ',' order by a.attname) as colonne
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
        join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
        cross join (values ('INSERT', 'I'), ('SELECT', 'S'), ('UPDATE', 'U'), ('REFERENCES', 'R'))
          as p (nome, tipo)
      where c.relkind in ('r', 'p', 'v', 'm', 'f') and n.nspname !~ '^pg_'
        and n.nspname <> 'information_schema'
        and has_column_privilege('crm_scrittore', c.oid, a.attnum, p.nome)
      group by 1, 2 order by 1, 2`;
    const trovati: Record<string, string> = {};
    for (const r of colonne) {
      const voce = `${r.tipo}(${r.colonne})`;
      trovati[r.tabella] = trovati[r.tabella] ? `${trovati[r.tabella] ?? ''} ${voce}` : voce;
    }
    expect(trovati).toEqual(PERMESSI_SCRITTORE_CRM);
    const intere = await admin`
      select c.oid::regclass::text as t from pg_class c
      where c.relkind in ('r', 'p', 'v', 'm', 'f') and c.relnamespace::regnamespace::text !~ '^pg_'
        and c.relnamespace::regnamespace::text <> 'information_schema'
        and has_table_privilege('crm_scrittore', c.oid,
          'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')`;
    expect([...intere]).toEqual([]);
    const sequenze = await admin<{ s: string }[]>`
      select n.nspname || '.' || c.relname as s
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind = 'S' and case when c.relkind = 'S'
        then has_sequence_privilege('crm_scrittore', c.oid, 'USAGE, SELECT, UPDATE') end
      order by 1`;
    expect(sequenze.map((x) => x.s)).toEqual([...SEQUENZE_SCRITTORE_CRM]);
  });

  it('nessuna funzione nomina `membership`; crm_scrittore non accede e non ha membri', async () => {
    const funzioni = await admin<{ testo: string }[]>`
      select prosrc as testo from pg_proc where pronamespace = 'crm_azioni'::regnamespace`;
    expect(funzioni).toHaveLength(5);
    for (const f of funzioni) expect(f.testo).not.toMatch(/membership/i);
    const [ruolo] = await admin`
      select rolcanlogin as accede, rolsuper or rolbypassrls as supera,
        (select count(*)::int from pg_auth_members m where r.oid in (m.roleid, m.member)) as membri
      from pg_roles r where rolname = 'crm_scrittore'`;
    expect(ruolo).toEqual({ accede: false, supera: false, membri: 0 });
    await expect(app.unsafe('set role crm_scrittore')).rejects.toThrow('permission denied');
    await expect(app.unsafe('select 1 from membership')).rejects.toThrow('permission denied');
  });

  it('righe di `membership` visibili: solo quelle dell’azienda del cambio, mai di altre', async () => {
    const utente = randomUUID();
    const [a, b] = [await nuovaAzienda(), await nuovaAzienda()];
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    for (const t of [a, b]) {
      await admin`insert into membership (tenant_id, utente_id, ruolo, stato)
        values (${t}, ${utente}, 'consulente', 'attivo')`;
    }
    // Una sonda con gli stessi attributi delle funzioni vere, nella stessa transazione annullata.
    await expect(
      admin.begin(async (tx) => {
        await tx.unsafe(`create function crm_azioni.sonda(p uuid, out fuori int, out dentro int)
          language plpgsql security definer set search_path = pg_catalog, pg_temp
          set app.tenant_id = '' set app.user_id = '' as $f$ begin
            select count(*) into fuori from public.membership;
            perform set_config('app.tenant_id', p::text, true);
            select count(*) into dentro from public.membership; end $f$;
          alter function crm_azioni.sonda(uuid) owner to crm_scrittore;
          grant execute on function crm_azioni.sonda(uuid) to crm_app`);
        await tx.unsafe('set local session authorization crm_app');
        await tx`select set_config('app.user_id', ${utente}, true)`;
        const [r] = await tx`select fuori, dentro from crm_azioni.sonda(${a})`;
        throw new Error(JSON.stringify(r));
      }),
    ).rejects.toThrow('{"fuori":0,"dentro":1}');
  });

  it('attore `piattaforma`: solo dal CRM, e il CRM nessun altro attore', async () => {
    const id = await nuovaAzienda();
    const riga = (attore: string, extra = '') =>
      `insert into audit_log (tenant_id, attore, azione, entita_tipo, entita_id, motivo, ip,
         progressivo, hash)
       values ('${id}', '${attore}', 'cambia_stato', 'azienda', '${id}', 'x', ${extra || 'null'}, 0, '')`;
    const daUtente = postgres(url, { max: 1, onnotice: () => undefined });
    try {
      for (const utente of [UTENTE_SISTEMA, randomUUID(), '']) {
        await expect(
          daUtente.begin(async (tx) => {
            await tx`select set_config('app.tenant_id', ${id}, true),
              set_config('app.user_id', ${utente}, true), set_config('app.sedi', '*', true)`;
            await tx.unsafe(riga('piattaforma'));
          }),
        ).rejects.toThrow('attore piattaforma riservato al CRM');
      }
    } finally {
      await daUtente.end();
    }
    await expect(app.unsafe(riga('piattaforma'))).rejects.toThrow('permission denied');
    // Come il proprietario delle funzioni, dentro una connessione del CRM.
    const comeScrittore = (comando: string) =>
      admin.begin(async (tx) => {
        await tx`select set_config('app.tenant_id', ${id}, true)`;
        await tx`select set_config('app.user_id', ${UTENTE_SISTEMA}, true)`;
        await tx.unsafe('grant insert on audit_log to crm_app');
        await tx.unsafe('grant usage on sequence audit_log_id_seq to crm_app');
        await tx.unsafe('set local session authorization crm_app');
        await tx.unsafe(comando);
        throw new Error('ACCETTATO');
      });
    await expect(comeScrittore(riga('piattaforma'))).rejects.toThrow('ACCETTATO');
    await expect(comeScrittore(riga('sistema'))).rejects.toThrow('riservato al CRM');
    await expect(comeScrittore(riga('utente'))).rejects.toThrow('riservato al CRM');
    // Un indirizzo o un'altra azione non passano nemmeno il vincolo.
    await expect(comeScrittore(riga('piattaforma', `'203.0.113.7'`))).rejects.toThrow(
      'audit_log_attore',
    );
    await expect(
      comeScrittore(riga('piattaforma').replace('cambia_stato', 'modifica')),
    ).rejects.toThrow('audit_log_attore');
    expect(await righeAzienda(id)).toHaveLength(0);
  });
});
