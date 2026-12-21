/**
 * F-346: calcolo dei riepiloghi sul database vero, con il ruolo del servizio (`crm_app`). Le
 * definizioni delle misure sono provate in `packages/db/src/crm/lettura.test.ts`: qui si controlla
 * che cosa si salva, quando, e che cosa succede se qualcosa va storto.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connessioneCome, urlAdminDbProva } from '../prova/aiuti.js';
import { FILE_ANCORE } from '../registro/ancore.js';
import {
  BLOCCO_CALCOLO,
  calcolaRiepiloghi,
  GIORNI_CONSERVATI,
  pulisci,
  type EsitoCalcolo,
} from './calcolo.js';
import { Pianificatore, type OpzioniPianificatore } from './pianificatore.js';

let admin: postgres.Sql;
let app: postgres.Sql;
let ops: postgres.Sql;
let oggi: string;
const attiva = randomUUID();
const disdetta = randomUUID();
const vuota = randomUUID();
const utente = randomUUID();
let progressivo = 0;

const fa = (giorni: number): string =>
  new Date(Date.parse(`${oggi}T00:00:00Z`) - giorni * 86_400_000).toISOString().slice(0, 10);

/** Operazione di un utente (o del sistema) `giorniFa` giorni fa, alle 00:30 di Roma. */
async function operazione(azienda: string, tipo: string, giorniFa: number, attore = 'utente') {
  await admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica');
    await tx`
      insert into audit_log (tenant_id, progressivo, il, utente_id, attore, azione, entita_tipo, hash)
      values (${azienda}, ${++progressivo},
        least(now(), ((${oggi}::date - ${giorniFa}::int)::timestamp + interval '30 minutes')
          at time zone 'Europe/Rome'),
        ${attore === 'utente' ? utente : null}, ${attore}, 'crea', ${tipo}, 'x')`;
  });
}

const utilizzo = async (azienda = attiva): Promise<[number, string, number][]> => {
  const r = await admin<{ giorni: number; modulo: string; operazioni: number }[]>`
    select ${oggi}::date - giorno as giorni, modulo, operazioni from crm.utilizzo_giornaliero
    where azienda_id = ${azienda} order by 1, 2`;
  return r.map((x) => [x.giorni, x.modulo, x.operazioni]);
};
const riepilogo = async (azienda: string) =>
  (await admin`select * from crm.riepilogo_azienda where azienda_id = ${azienda}`)[0];
const ultimaRiga = async () =>
  (
    await admin<{ attore: string; azione: string; esito: string; dettagli: object }[]>`
      select attore, azione, esito, dettagli from crm.registro order by progressivo desc limit 1`
  )[0];
function riuscito(e: EsitoCalcolo) {
  if (e.esito !== 'ok') throw e.esito === 'errore' ? e.causa : new Error(e.esito);
  return e;
}

beforeAll(async () => {
  admin = postgres(urlAdminDbProva(), { max: 2, onnotice: () => undefined });
  app = await connessioneCome('crm_app');
  ops = await connessioneCome('crm_ops');
  const [g] = await admin<{ oggi: string }[]>`
    select (now() at time zone 'Europe/Rome')::date::text as oggi`;
  oggi = g?.oggi ?? '';
  const creata = (n: number) =>
    admin`((${oggi}::date - ${n}::int)::timestamp at time zone 'Europe/Rome')`;
  await admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica');
    await tx`insert into tenant (id, ragione_sociale, piva, piano, stato, feature_flags, creato_il) values
      (${attiva}, 'Calcolo Attiva', '00000000026', 'pro', 'attivo',
        '{"sso": true, "non_prevista": true}', ${creata(100)}),
      (${disdetta}, 'Calcolo Disdetta', null, 'base', 'disdetto', '{}', ${creata(100)}),
      (${vuota}, 'Calcolo Vuota', null, 'base', 'prova', '{}', ${creata(10)})`;
    await tx`insert into sede (tenant_id, nome, comune, creato_il) values
      (${attiva}, 'Prima', 'Borgo Inventato', ${creata(90)}),
      (${attiva}, 'Seconda', 'Villa "Esempio", {alta}', ${creata(80)})`;
    await tx`insert into utente (id, email, nome, stato)
      values (${utente}, ${`${randomBytes(5).toString('hex')}@example.test`}, 'Sentinella', 'attivo')`;
    await tx`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal)
      values (${utente}, ${attiva}, 'admin', 'attivo', true, ${creata(100)})`;
  });
  await operazione(attiva, 'registrazione', 0);
  await operazione(attiva, 'registrazione', 0);
  await operazione(attiva, 'verifica_interna', 0); // stesso modulo di `registrazione`
  await operazione(attiva, 'documento', 6); // ultimo giorno utile dei 7
  await operazione(attiva, 'documento', 7);
  await operazione(attiva, 'tipo_mai_visto', 29); // ultimo giorno utile dei 30
  await operazione(attiva, 'documento', 30);
  await operazione(attiva, 'documento', GIORNI_CONSERVATI - 1);
  await operazione(attiva, 'documento', GIORNI_CONSERVATI);
  await operazione(attiva, 'registrazione', 1, 'sistema');
  await operazione(disdetta, 'documento', 2);
}, 120_000);

beforeEach(async () => {
  await admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
});

afterAll(async () => {
  await admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
  await Promise.all([admin.end(), app.end(), ops.end()]);
});

/** I giorni delle operazioni della prova dopo un calcolo completo. */
const TUTTO: [number, string, number][] = [
  [0, 'registri', 3],
  [6, 'documenti', 1],
  [7, 'documenti', 1],
  [29, 'altro', 1],
  [30, 'documenti', 1],
  [GIORNI_CONSERVATI - 1, 'documenti', 1],
];

describe('calcolo dei riepiloghi', () => {
  it('primo calcolo: 400 giorni per modulo, riepilogo di ogni azienda, traccia', async () => {
    const e = riuscito(await calcolaRiepiloghi(app, 'servizio'));
    expect(await utilizzo()).toEqual(TUTTO);
    expect(await riepilogo(attiva)).toMatchObject({
      ragione_sociale: 'Calcolo Attiva',
      piva: '00000000026',
      stato: 'attivo',
      piano: 'pro',
      eccezioni: 1,
      sedi_attive: 2,
      comuni: ['Borgo Inventato', 'Villa "Esempio", {alta}'],
      utenti_totali: 1,
      utenti_attivi_7: 1,
      operazioni_7: 4,
      operazioni_30: 6,
      indicatore: 'buono',
      indicatore_regola: 7,
      indicatore_numeri: { giorniAccesso: 0, operazioni7: 4 },
      calcolato_il: e.calcolatoIl,
    });
    expect(await riepilogo(disdetta)).toMatchObject({
      operazioni_7: 1,
      indicatore: null,
      indicatore_regola: 0,
      indicatore_numeri: {},
    });
    expect(await riepilogo(vuota)).toMatchObject({
      ultimo_accesso: null,
      passo_sede: null,
      comuni: [],
      indicatore: 'a_rischio',
      indicatore_regola: 1,
      indicatore_numeri: { giorniIscrizione: 10 },
    });
    const [c] = await admin`select * from crm.calcolo`;
    expect(c).toMatchObject({
      esito: 'ok',
      iniziato_il: e.calcolatoIl,
      aziende: e.aziende,
      errore: null,
    });
    expect(await ultimaRiga()).toEqual({
      attore: 'sistema',
      azione: 'riepiloghi.calcolati',
      esito: 'ok',
      dettagli: {
        origine: 'servizio',
        aziende: e.aziende,
        operazioniDal: fa(GIORNI_CONSERVATI - 1),
      },
    });
  });

  it('poi solo gli ultimi 3 giorni; il comando li rifà tutti; rifarlo non raddoppia', async () => {
    riuscito(await calcolaRiepiloghi(app, 'servizio'));
    await admin`update crm.utilizzo_giornaliero set operazioni = 50 where azienda_id = ${attiva}`;
    riuscito(await calcolaRiepiloghi(app, 'servizio'));
    expect((await utilizzo()).map((r) => r[2])).toEqual([3, 50, 50, 50, 50, 50]);
    riuscito(await calcolaRiepiloghi(app, 'comando'));
    expect(await utilizzo()).toEqual(TUTTO);
    expect((await ultimaRiga())?.dettagli).toMatchObject({ origine: 'comando' });
  });

  it('dopo giorni di servizio spento riprende dall’ultimo calcolo riuscito, senza buchi', async () => {
    await admin`insert into crm.calcolo (iniziato_il, esito) values
      (now() - interval '10 days', 'ok'), (now() - interval '1 day', 'errore')`;
    riuscito(await calcolaRiepiloghi(app, 'servizio'));
    expect((await utilizzo()).map((r) => r[0])).toEqual([0, 6, 7]);
  });

  it('toglie i giorni oltre i 400', async () => {
    await admin`insert into crm.calcolo (iniziato_il, esito) values (now(), 'ok')`;
    await admin`insert into crm.utilizzo_giornaliero values
      (${attiva}, ${fa(GIORNI_CONSERVATI)}, 'documenti', 1),
      (${attiva}, ${fa(GIORNI_CONSERVATI - 1)}, 'documenti', 1)`;
    riuscito(await calcolaRiepiloghi(app, 'servizio'));
    expect(await utilizzo()).toEqual([
      [0, 'registri', 3],
      [GIORNI_CONSERVATI - 1, 'documenti', 1],
    ]);
  });

  it('se un altro calcolo è in corso non fa niente', async () => {
    await admin.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${BLOCCO_CALCOLO})`;
      expect(await calcolaRiepiloghi(app, 'servizio')).toEqual({ esito: 'occupato' });
    });
    expect(await admin`select 1 from crm.calcolo`).toHaveLength(0);
    expect((await calcolaRiepiloghi(app, 'servizio')).esito).toBe('ok');
  });

  it('una riga scritta nel registro durante il calcolo non lo fa fallire', async () => {
    let altra: Promise<unknown> | undefined;
    const vero = app.begin.bind(app);
    const spia = vi.spyOn(app, 'begin').mockImplementationOnce(((
      f: (tx: postgres.TransactionSql) => unknown,
    ) =>
      vero(async (tx) => {
        // Lo stato del calcolo è già fissato quando un'altra connessione scrive nel registro.
        await tx`select now(), (select count(*) from crm.registro)`;
        altra = ops`insert into crm.registro (attore, azione) values ('comando', 'prova.riga')`;
        await altra;
        return f(tx);
      })) as never);
    try {
      expect((await calcolaRiepiloghi(app, 'servizio')).esito).toBe('ok');
    } finally {
      spia.mockRestore();
    }
    expect(altra).toBeDefined();
  });

  it('due calcoli insieme: uno solo alla volta, i numeri non si mescolano', async () => {
    const altra = await connessioneCome('crm_app');
    try {
      const esiti = await Promise.all([
        calcolaRiepiloghi(app, 'servizio'),
        calcolaRiepiloghi(altra, 'comando'),
        calcolaRiepiloghi(app, 'servizio'),
      ]);
      expect(esiti.map((e) => e.esito)).toContain('ok');
      expect(esiti.map((e) => e.esito)).not.toContain('errore');
      const riusciti = esiti.filter((e) => e.esito === 'ok');
      expect(await admin`select 1 from crm.calcolo`).toHaveLength(riusciti.length);
      expect(await utilizzo()).toEqual(TUTTO);
    } finally {
      await altra.end();
    }
  });

  it('un’azienda nata durante il calcolo entra al giro dopo, senza errori', async () => {
    const nuova = randomUUID();
    const vero = app.begin.bind(app);
    const spia = vi.spyOn(app, 'begin').mockImplementationOnce(((
      f: (tx: postgres.TransactionSql) => unknown,
    ) =>
      vero((tx) => {
        const leggi = tx.unsafe.bind(tx);
        // Nasce, con la sua prima operazione, subito dopo la lettura delle anagrafiche.
        tx.unsafe = (async (q: string) => {
          const righe = await leggi(q);
          if (q.includes('crm_lettura.aziende()')) {
            await admin`insert into tenant (id, ragione_sociale) values (${nuova}, 'Nata Adesso')`;
            await operazione(nuova, 'documento', 0);
          }
          return righe;
        }) as never;
        return f(tx);
      })) as never);
    try {
      riuscito(await calcolaRiepiloghi(app, 'servizio'));
    } finally {
      spia.mockRestore();
    }
    expect(await admin`select 1 from tenant where id = ${nuova}`).toHaveLength(1);
    expect(await riepilogo(nuova)).toBeUndefined();
    riuscito(await calcolaRiepiloghi(app, 'servizio'));
    expect(await riepilogo(nuova)).toMatchObject({ operazioni_7: 1 });
  });

  it('errore a metà: restano i numeri di prima, la traccia non ha il messaggio del database', async () => {
    riuscito(await calcolaRiepiloghi(app, 'servizio'));
    const prima = await riepilogo(attiva);
    await operazione(attiva, 'documento', 1);
    // Si rompe dopo aver riscritto le operazioni, quando arriva ai riepiloghi.
    await admin.unsafe(`alter table crm.riepilogo_azienda
      add constraint prova_rotta check (ragione_sociale <> 'Calcolo Attiva') not valid`);
    try {
      const e = await calcolaRiepiloghi(app, 'servizio');
      expect(e).toMatchObject({ esito: 'errore', causa: { code: '23514' } });
    } finally {
      await admin.unsafe('alter table crm.riepilogo_azienda drop constraint prova_rotta');
    }
    expect(await riepilogo(attiva)).toEqual(prima);
    expect(await utilizzo()).toEqual(TUTTO);
    const [c] = await admin`select errore, aziende from crm.calcolo where esito = 'errore'`;
    expect(c).toEqual({ errore: 'Calcolo non riuscito (23514)', aziende: null });
    expect(await ultimaRiga()).toEqual({
      attore: 'sistema',
      azione: 'riepiloghi.calcolati',
      esito: 'errore',
      dettagli: { origine: 'servizio', codice: '23514' },
    });
  });
});

const pianificatore = (o: Partial<OpzioniPianificatore> = {}) =>
  new Pianificatore({
    sql: app,
    orologio: () => new Date(),
    cartellaAncore: null,
    suErrore: () => undefined,
    suAllarme: () => undefined,
    ...o,
  });

describe('pulizia', () => {
  const sfidaVecchia = () => admin`
    insert into crm.sfida (token_hash, scade_il)
    values (${randomBytes(32).toString('hex')}, now() - interval '31 days')`;

  it('toglie ciò che è finito da 30 giorni e lo dice nel registro; se non c’è niente tace', async () => {
    await pulisci(app);
    await sfidaVecchia();
    expect(await pulisci(app)).toMatchObject({ sfide: 1 });
    expect(await ultimaRiga()).toMatchObject({
      attore: 'sistema',
      azione: 'pulizia.eseguita',
      dettagli: { sfide: 1 },
    });
    const [prima] = await admin`select max(progressivo) as p from crm.registro`;
    expect(await pulisci(app)).toEqual({
      provvisori: 0,
      sessioni: 0,
      sfide: 0,
      attivazioni: 0,
      note: 0,
      referenti: 0,
    });
    expect((await admin`select max(progressivo) as p from crm.registro`)[0]).toEqual(prima);
  });

  it('il giro orario calcola e pulisce; due richieste insieme fanno un giro solo', async () => {
    await sfidaVecchia();
    const errori: string[] = [];
    const p = pianificatore({ suErrore: (_e, frase) => errori.push(frase) });
    await Promise.all([p.esegui(), p.esegui()]);
    expect(await admin`select esito from crm.calcolo`).toEqual([{ esito: 'ok' }]);
    expect(
      await admin`select 1 from crm.sfida where scade_il < now() - interval '30 days'`,
    ).toHaveLength(0);
    await p.ferma();
    await p.esegui();
    expect(await admin`select 1 from crm.calcolo`).toHaveLength(1);
    expect(errori).toEqual([]);
  });

  it('avvia: un giro subito e uno ogni ora, finché non si ferma', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const p = pianificatore();
      const giri = vi.spyOn(p, 'esegui').mockResolvedValue();
      p.avvia();
      p.avvia();
      expect(giri).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(2 * 3_600_000);
      expect(giri).toHaveBeenCalledTimes(3);
      await p.ferma();
      vi.advanceTimersByTime(3_600_000);
      expect(giri).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('verifica giornaliera del registro', () => {
  let cartella: string;
  beforeEach(async () => {
    cartella = await mkdtemp(join(tmpdir(), 'crm-pianificatore-'));
    // Registro vuoto: un'ancora già nota farebbe sembrare «scomparso» il file che non c'è.
    await admin.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica');
      await tx`delete from crm.registro`;
      await tx`delete from crm.registro_testa`;
    });
  });
  afterEach(() => rm(cartella, { recursive: true, force: true }));
  const righe = async () =>
    (await readFile(join(cartella, FILE_ANCORE), 'utf8')).trimEnd().split('\n').length;

  it('all’avvio e poi una volta al giorno, non a ogni giro', async () => {
    let ore = 0;
    const orologio = () => new Date(Date.UTC(2026, 11, 21, ore));
    const p = pianificatore({ cartellaAncore: cartella, orologio });
    for (ore = 0; ore < 24; ore++) await p.esegui();
    expect(await righe()).toBe(1);
    await p.esegui();
    expect(await righe()).toBe(2);
  });

  it('un allarme avvisa subito, una volta al giorno; il calcolo si fa lo stesso', async () => {
    await writeFile(join(cartella, FILE_ANCORE), 'rovinato\n');
    const allarmi: string[] = [];
    const p = pianificatore({ cartellaAncore: cartella, suAllarme: (c) => allarmi.push(c) });
    await p.esegui();
    await p.esegui();
    expect(allarmi).toEqual(['il file delle ancore del registro non si legge']);
    expect(await admin`select 1 from crm.calcolo where esito = 'ok'`).toHaveLength(2);
  });

  it('se la verifica si interrompe avvisa subito, poi una volta al giorno, e riprova a ogni giro', async () => {
    const [errori, allarmi]: [string[], string[]] = [[], []];
    await pianificatore({ cartellaAncore: cartella }).esegui();
    await app`insert into crm.registro (attore, azione) values ('sistema', 'prova.riga')`;
    await chmod(cartella, 0o550);
    const p = pianificatore({
      cartellaAncore: cartella,
      suErrore: (_e, frase) => errori.push(frase),
      suAllarme: (c) => allarmi.push(c),
    });
    for (let i = 0; i < 4; i++) await p.esegui();
    await chmod(cartella, 0o750);
    expect(errori).toEqual(Array(4).fill('verifica del registro non riuscita'));
    expect(allarmi).toEqual(['la verifica del registro non è riuscita']);
  });

  it('registro non scrivibile: il motivo dell’allarme arriva lo stesso ai titolari (S-59)', async () => {
    await writeFile(join(cartella, FILE_ANCORE), 'rovinato\n');
    await admin.unsafe(`alter table crm.registro
      add constraint prova_guasto check (azione <> 'registro.allarme') not valid`);
    const [errori, allarmi]: [string[], string[]] = [[], []];
    try {
      await pianificatore({
        cartellaAncore: cartella,
        suErrore: (_e, frase) => errori.push(frase),
        suAllarme: (c) => allarmi.push(c),
      }).esegui();
    } finally {
      await admin.unsafe('alter table crm.registro drop constraint prova_guasto');
    }
    expect(allarmi).toEqual(['il file delle ancore del registro non si legge']);
    expect(errori).toEqual(['allarme del registro non scritto nel registro']);
  });
});
