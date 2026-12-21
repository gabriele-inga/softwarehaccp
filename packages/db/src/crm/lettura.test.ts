/**
 * F-342: funzioni di `crm_lettura` su PostgreSQL reale, con un insieme piccolo di dati noti.
 * Ogni numero atteso qui sotto è scritto a mano a partire dalle definizioni di docs/12-crm.md §2,
 * non ricavato dal codice delle funzioni.
 *
 * I dati stanno in una transazione del superutente di prova che viene annullata. Le righe di
 * audit con date nel passato si possono scrivere solo a trigger sospesi (`il` è sempre `now()`):
 * la transazione li sospende per sé con `session_replication_role`, come farà il caricamento
 * dei dati demo. Le funzioni sono chiamate come `crm_app`.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from '../amministrazione.js';
import {
  aziendaCrm,
  aziendeCrm,
  operazioniGiornaliereCrm,
  sediCrm,
  utentiAttiviSettimanaliCrm,
  utilizzoAziendeCrm,
} from './lettura.js';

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

type Tx = postgres.TransactionSql;
class Annulla extends Error {}

async function inProva<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  let esito: { valore: T } | undefined;
  try {
    await admin.begin(async (tx) => {
      esito = { valore: await fn(tx) };
      throw new Annulla();
    });
  } catch (e) {
    if (!(e instanceof Annulla)) throw e;
  }
  if (!esito) throw new Error('prova non eseguita');
  return esito.valore;
}

async function erroreDi(tx: Tx, fn: (s: Tx) => Promise<unknown>): Promise<string> {
  try {
    await tx.savepoint((s) => fn(s as unknown as Tx));
  } catch (e) {
    return (e as Error).message;
  }
  return 'ACCETTATO';
}

const come = (tx: Tx, ruolo: string) => tx.unsafe(`SET LOCAL SESSION AUTHORIZATION ${ruolo}`);
const comeAdmin = (tx: Tx) => tx.unsafe('RESET SESSION AUTHORIZATION');

/** Giorno di Roma `giorniFa` giorni prima di `oggi` (`AAAA-MM-GG`). */
function giorno(oggi: string, giorniFa: number): string {
  const d = new Date(`${oggi}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - giorniFa);
  return d.toISOString().slice(0, 10);
}

/** Lunedì della settimana di un giorno `AAAA-MM-GG`. */
function lunedi(g: string): string {
  const d = new Date(`${g}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

interface Scenario {
  oggi: string;
  A: string;
  B: string;
  C: string;
  D: string;
}

/**
 * Quattro aziende:
 *  A attiva   — u1 amministratore, u2, u8, u9 dipendenti (solo di A); u3 consulente anche di B;
 *               u4 con utente disattivato; u5 con appartenenza scaduta.
 *  B in prova — u3 (anche di A) e u7 (anche della disdetta C: per gli accessi conta solo in B).
 *  C disdetta — u6 amministratore, u7.
 *  D attiva   — vuota.
 */
async function prepara(tx: Tx): Promise<Scenario> {
  const [g] = await tx<
    { oggi: string }[]
  >`select (now() at time zone 'Europe/Rome')::date::text as oggi`;
  const oggi = g?.oggi ?? '';
  const s: Scenario = { oggi, A: randomUUID(), B: randomUUID(), C: randomUUID(), D: randomUUID() };
  const u = Object.fromEntries(
    ['u1', 'u2', 'u3', 'u4', 'u5', 'u6', 'u7', 'u8', 'u9'].map((n) => [n, randomUUID()]),
  ) as Record<string, string>;
  const id = (n: string) => u[n] ?? '';
  /** Istante: `giorniFa` giorni fa, all'ora di Roma indicata. */
  const il = (giorniFa: number, ora = '12:00') =>
    tx`((${oggi}::date - ${giorniFa}::int)::timestamp + ${ora}::time) at time zone 'Europe/Rome'`;

  await tx.unsafe('SET LOCAL session_replication_role = replica');
  await tx`insert into tenant (id, ragione_sociale, piva, tipologia_attivita, piano, feature_flags, stato, creato_il) values
    (${s.A}, 'Prova CRM A', '01234567890', 'ristorazione', 'pro', '{"etichette": true}', 'attivo', ${il(100)}),
    (${s.B}, 'Prova CRM B', null, null, 'base', '{}', 'prova', ${il(8)}),
    (${s.C}, 'Prova CRM C', null, null, 'base', '{}', 'disdetto', ${il(300)}),
    (${s.D}, 'Prova CRM D', null, null, 'base', '{}', 'attivo', ${il(50)})`;
  await tx`insert into sede (tenant_id, nome, comune, provincia, indirizzo, archiviata_il, creato_il) values
    (${s.A}, 'Centro', 'Catanzaro', 'CZ', 'Via Riservata 1', null, ${il(90)}),
    (${s.A}, 'Mare', ' Soverato ', 'CZ', 'Via Riservata 2', null, ${il(60)}),
    (${s.A}, 'Vecchia', 'Lamezia Terme', 'CZ', null, ${il(30)}, ${il(95)})`;
  for (const [n, stato, giro] of [
    ['u1', 'attivo', 10],
    ['u2', 'attivo', 3],
    ['u3', 'attivo', null],
    ['u4', 'disattivato', null],
    ['u5', 'attivo', null],
    ['u6', 'attivo', 200],
    ['u7', 'attivo', null],
    ['u8', 'attivo', null],
    ['u9', 'attivo', null],
  ] as const) {
    await tx`insert into utente (id, email, nome, stato, giro_iniziale_il)
             values (${id(n)}, ${`${n}-${randomBytes(5).toString('hex')}@esempio.test`},
                     'Persona di prova', ${stato}, ${giro === null ? null : il(giro)})`;
  }
  const membro = (
    n: string,
    azienda: string,
    ruolo: string,
    validoAl: postgres.Fragment | null = null,
  ) => tx`
    insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, valido_al)
    values (${id(n)}, ${azienda}, ${ruolo}, 'attivo', true, ${il(120)}, ${validoAl})`;
  await membro('u1', s.A, 'admin');
  await membro('u2', s.A, 'dipendente');
  await membro('u3', s.A, 'consulente');
  await membro('u3', s.B, 'consulente');
  await membro('u4', s.A, 'dipendente');
  await membro('u5', s.A, 'dipendente', il(1));
  await membro('u6', s.C, 'admin');
  await membro('u7', s.B, 'dipendente');
  await membro('u7', s.C, 'dipendente');
  await membro('u8', s.A, 'dipendente');
  await membro('u9', s.A, 'dipendente');
  // Un invito accettato 15 giorni fa in A, uno mai accettato in B.
  await tx`insert into invito (tenant_id, email, ruolo, token_hash, scade_il, invitato_da, accettato_il) values
    (${s.A}, 'invitato-a@esempio.test', 'dipendente', ${randomBytes(16).toString('hex')}, ${il(-7)}, ${id('u1')}, ${il(15)}),
    (${s.A}, 'invitato-a2@esempio.test', 'dipendente', ${randomBytes(16).toString('hex')}, ${il(-7)}, ${id('u1')}, ${il(4)}),
    (${s.B}, 'invitato-b@esempio.test', 'dipendente', ${randomBytes(16).toString('hex')}, ${il(-7)}, ${id('u3')}, null)`;
  for (const [azienda, dimensione] of [
    [s.A, 100],
    [s.A, 250],
    [s.C, 7],
  ] as const) {
    await tx`insert into file (tenant_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, caricato_da)
             values (${azienda}, 'documenti', ${randomUUID()}, 'riservato.pdf', 'application/pdf', ${dimensione},
                     ${createHash('sha256').update(randomUUID()).digest('hex')}, ${id('u1')})`;
  }
  // Accessi (catena unica: progressivi alti per non toccare quelli veri).
  let pa = 9_000_000_000 + Math.floor(Math.random() * 1_000_000) * 100;
  // L'email compare solo negli accessi falliti (vincolo del programma).
  const accesso = (n: string, azione: string, quando: postgres.Fragment) => tx`
    insert into audit_accessi (progressivo, il, utente_id, azione, email, ip, hash)
    values (${(pa += 1)}, ${quando}, ${id(n)}, ${azione},
            ${azione === 'login_fallito' ? 'riservata@esempio.test' : null}, '203.0.113.9', 'x')`;
  await accesso('u1', 'login', il(2)); // A: accesso attribuito, 2 giorni fa
  await accesso('u1', 'login_fallito', il(0)); // non è un accesso riuscito
  await accesso('u3', 'login', il(1)); // consulente di due aziende: non attribuito
  await accesso('u5', 'login', il(0)); // appartenenza scaduta: non conta
  await accesso('u9', 'login_pin', il(7, '23:30')); // fuori dai 7 giorni, dentro i 30
  await accesso('u7', 'registrazione', il(40)); // B: conta solo in B (C è disdetta)
  await accesso('u6', 'login', il(0)); // C disdetta: nessun accesso attribuito
  // Operazioni.
  const progressivi: Record<string, number> = {};
  const operazione = (
    azienda: string,
    n: string | null,
    tipo: string,
    azione: string,
    quando: postgres.Fragment,
  ) => tx`
    insert into audit_log (tenant_id, progressivo, il, utente_id, attore, azione, entita_tipo, motivo, hash)
    values (${azienda}, ${(progressivi[azienda] = (progressivi[azienda] ?? 0) + 1)}, ${quando},
            ${n === null ? null : id(n)}, ${n === null ? 'sistema' : 'utente'}, ${azione}, ${tipo},
            'motivo riservato', 'x')`;
  await operazione(s.A, 'u2', 'registrazione', 'crea', il(20));
  await operazione(s.A, 'u2', 'registrazione', 'crea', il(5));
  await operazione(s.A, 'u2', 'registrazione', 'crea', il(5, '18:00'));
  await operazione(s.A, 'u8', 'documento', 'crea', il(6, '00:30')); // primo istante utile dei 7 giorni
  await operazione(s.A, 'u4', 'non_conformita', 'modifica', il(1)); // utente disattivato: operazione sì, attivo no
  await operazione(s.A, null, 'controllo_atteso', 'segna_mancato', il(0)); // sistema: non conta
  await operazione(s.A, 'u2', 'registrazione', 'crea', il(45)); // prima registrazione, fuori dai 30 giorni
  await operazione(s.B, 'u3', 'documento', 'modifica', il(3));
  await operazione(s.C, 'u6', 'registrazione', 'crea', il(2));
  await tx.unsafe('SET LOCAL session_replication_role = origin');
  return s;
}

describe('crm_lettura.utilizzo_aziende: numeri su dati noti', () => {
  it('ultimo accesso, utenti attivi, passi di avvio, sedi e spazio di ogni azienda', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      const [ora] = await tx<{ adesso: Date }[]>`select now() as adesso`;
      await come(tx, 'crm_app');
      const righe = await utilizzoAziendeCrm(tx);
      return { s, righe, adesso: ora?.adesso };
    });
    const { s } = r;
    const di = (azienda: string) => {
      const riga = r.righe.find((x) => x.aziendaId === azienda);
      if (!riga) throw new Error('azienda non restituita');
      const { aziendaId, adesso, ...resto } = riga;
      expect(aziendaId).toBe(azienda);
      expect(adesso.getTime()).toBe(r.adesso?.getTime());
      return resto;
    };
    expect(di(s.A)).toEqual({
      ultimoAccesso: giorno(s.oggi, 1), // l'operazione di u4, più recente dell'accesso di u1
      ultimaOperazione: giorno(s.oggi, 1),
      utentiAttivi7: 3, // u1 (accesso), u2 e u8 (operazioni)
      utentiAttivi30: 4, // più u9 (accesso 7 giorni fa)
      utentiTotali: 5, // u1, u2, u3, u8, u9: non u4 (disattivato) né u5 (scaduto)
      primoInvitoAccettato: giorno(s.oggi, 15),
      giroFinito: giorno(s.oggi, 10), // solo l'amministratore u1, non u2
      primaRegistrazione: giorno(s.oggi, 45),
      sediAttive: 2,
      primaSede: giorno(s.oggi, 90),
      spazioByte: 350,
    });
    expect(di(s.B)).toEqual({
      ultimoAccesso: giorno(s.oggi, 3), // operazione del consulente; l'accesso di u7 è di 40 giorni fa
      ultimaOperazione: giorno(s.oggi, 3),
      utentiAttivi7: 1, // u3, per l'operazione fatta in B
      utentiAttivi30: 1,
      utentiTotali: 2,
      primoInvitoAccettato: null,
      giroFinito: null, // nessun amministratore
      primaRegistrazione: null,
      sediAttive: 0,
      primaSede: null,
      spazioByte: 0,
    });
    expect(di(s.C)).toEqual({
      ultimoAccesso: giorno(s.oggi, 2), // disdetta: solo l'ultima operazione, non l'accesso di oggi
      ultimaOperazione: giorno(s.oggi, 2),
      utentiAttivi7: 0,
      utentiAttivi30: 0,
      utentiTotali: 2,
      primoInvitoAccettato: null,
      giroFinito: giorno(s.oggi, 200),
      primaRegistrazione: giorno(s.oggi, 2),
      sediAttive: 0,
      primaSede: null,
      spazioByte: 7,
    });
    expect(di(s.D)).toEqual({
      ultimoAccesso: null,
      ultimaOperazione: null,
      utentiAttivi7: 0,
      utentiAttivi30: 0,
      utentiTotali: 0,
      primoInvitoAccettato: null,
      giroFinito: null,
      primaRegistrazione: null,
      sediAttive: 0,
      primaSede: null,
      spazioByte: 0,
    });
  });

  it('senza operazioni l’ultimo accesso è quello attribuito, e il consulente non lo sposta', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      await tx.unsafe('SET LOCAL session_replication_role = replica');
      await tx`delete from audit_log where tenant_id in (${s.A}, ${s.B})`;
      await tx.unsafe('SET LOCAL session_replication_role = origin');
      await come(tx, 'crm_app');
      const righe = await utilizzoAziendeCrm(tx);
      return {
        s,
        a: righe.find((x) => x.aziendaId === s.A),
        b: righe.find((x) => x.aziendaId === s.B),
      };
    });
    // A: u1 è entrato 2 giorni fa; il consulente u3 è entrato ieri ma lavora per due aziende.
    expect(r.a).toMatchObject({
      ultimoAccesso: giorno(r.s.oggi, 2),
      ultimaOperazione: null,
      utentiAttivi7: 1,
      utentiAttivi30: 2,
    });
    // B: resta solo l'accesso di u7 (40 giorni fa), che conta in B perché C è disdetta.
    expect(r.b).toMatchObject({
      ultimoAccesso: giorno(r.s.oggi, 40),
      ultimaOperazione: null,
      utentiAttivi7: 0,
      utentiAttivi30: 0,
    });
  });
});

describe('crm_lettura: anagrafica, sedi, operazioni e settimane', () => {
  it('aziende() e sedi(): anagrafica, stato, piano, comuni delle sedi attive', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      await come(tx, 'crm_app');
      return {
        s,
        tutte: await aziendeCrm(tx),
        a: await aziendaCrm(tx, s.A),
        nessuna: await aziendaCrm(tx, randomUUID()),
        sedi: await sediCrm(tx, s.A),
      };
    });
    expect(r.a).toEqual({
      aziendaId: r.s.A,
      ragioneSociale: 'Prova CRM A',
      piva: '01234567890',
      tipologiaAttivita: 'ristorazione',
      piano: 'pro',
      featureFlags: { etichette: true },
      stato: 'attivo',
      iscrittaIl: giorno(r.s.oggi, 100),
      sediAttive: 2,
      comuni: ['Catanzaro', 'Soverato'],
    });
    expect(r.tutte.find((x) => x.aziendaId === r.s.A)).toEqual(r.a);
    expect(r.tutte.find((x) => x.aziendaId === r.s.C)).toMatchObject({
      stato: 'disdetto',
      comuni: [],
    });
    expect(r.nessuna).toBeNull();
    expect(r.sedi).toEqual([
      { nome: 'Centro', comune: 'Catanzaro', provincia: 'CZ', archiviata: false },
      { nome: 'Mare', comune: ' Soverato ', provincia: 'CZ', archiviata: false },
      { nome: 'Vecchia', comune: 'Lamezia Terme', provincia: 'CZ', archiviata: true },
    ]);
  });

  it('operazioni_giornaliere: per giorno, tipo e azione; solo utenti; estremi compresi', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      await come(tx, 'crm_app');
      const a = await operazioniGiornaliereCrm(tx, {
        dal: giorno(s.oggi, 29),
        al: s.oggi,
        aziendaId: s.A,
      });
      const tutte = await operazioniGiornaliereCrm(tx, { dal: giorno(s.oggi, 6), al: s.oggi });
      const unGiorno = await operazioniGiornaliereCrm(tx, {
        dal: giorno(s.oggi, 5),
        al: giorno(s.oggi, 5),
        aziendaId: s.A,
      });
      const troppo = await erroreDi(tx, (q) =>
        operazioniGiornaliereCrm(q, { dal: giorno(s.oggi, 401), al: s.oggi }),
      );
      const rovescio = await erroreDi(tx, (q) =>
        operazioniGiornaliereCrm(q, { dal: s.oggi, al: giorno(s.oggi, 1) }),
      );
      const limite = await erroreDi(tx, (q) =>
        operazioniGiornaliereCrm(q, { dal: giorno(s.oggi, 400), al: s.oggi, aziendaId: s.A }),
      );
      return { s, a, tutte, unGiorno, troppo, rovescio, limite };
    });
    const { s } = r;
    const riga = (
      azienda: string,
      giorniFa: number,
      entitaTipo: string,
      azione: string,
      operazioni: number,
    ) => ({
      aziendaId: azienda,
      giorno: giorno(s.oggi, giorniFa),
      entitaTipo,
      azione,
      operazioni,
    });
    expect(r.a).toEqual([
      riga(s.A, 20, 'registrazione', 'crea', 1),
      riga(s.A, 6, 'documento', 'crea', 1),
      riga(s.A, 5, 'registrazione', 'crea', 2),
      riga(s.A, 1, 'non_conformita', 'modifica', 1),
    ]);
    // Operazioni a 30 giorni di A = somma dei giorni: 5 (non quella di sistema, non quella a 45 giorni).
    expect(r.a.reduce((n, x) => n + x.operazioni, 0)).toBe(5);
    const mie = r.tutte.filter((x) => [s.A, s.B, s.C, s.D].includes(x.aziendaId));
    expect(mie).toEqual(
      [
        riga(s.A, 6, 'documento', 'crea', 1),
        riga(s.A, 5, 'registrazione', 'crea', 2),
        riga(s.A, 1, 'non_conformita', 'modifica', 1),
        riga(s.B, 3, 'documento', 'modifica', 1),
        riga(s.C, 2, 'registrazione', 'crea', 1),
      ].sort((x, y) => x.aziendaId.localeCompare(y.aziendaId) || x.giorno.localeCompare(y.giorno)),
    );
    expect(r.unGiorno).toEqual([riga(s.A, 5, 'registrazione', 'crea', 2)]);
    expect(r.troppo).toContain('intervallo non valido');
    expect(r.rovescio).toContain('intervallo non valido');
    expect(r.limite).toBe('ACCETTATO');
  });

  it('utenti_attivi_settimanali: persone diverse per settimana, anche le settimane a zero', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      await come(tx, 'crm_app');
      return {
        s,
        a: await utentiAttiviSettimanaliCrm(tx, s.A, 8),
        c: await utentiAttiviSettimanaliCrm(tx, s.C, 2),
        zero: await erroreDi(tx, (q) => utentiAttiviSettimanaliCrm(q, s.A, 0)),
        troppe: await erroreDi(tx, (q) => utentiAttiviSettimanaliCrm(q, s.A, 54)),
      };
    });
    const { s } = r;
    // Segni degli utenti che contano in A: u1 accesso −2; u2 operazioni −5, −20, −45; u8 −6;
    // u9 accesso −7. Non contano u3 (nessuna operazione in A), u4, u5.
    const segni: [string, number][] = [
      ['u1', 2],
      ['u2', 5],
      ['u2', 20],
      ['u2', 45],
      ['u8', 6],
      ['u9', 7],
    ];
    const attese = Array.from({ length: 8 }, (_, i) => {
      const settimana = giorno(lunedi(s.oggi), 7 * (7 - i));
      const persone = new Set(
        segni.filter(([, g]) => lunedi(giorno(s.oggi, g)) === settimana).map(([n]) => n),
      );
      return { settimana, utentiAttivi: persone.size };
    });
    expect(r.a).toEqual(attese);
    expect(r.a.reduce((n, x) => n + x.utentiAttivi, 0)).toBeGreaterThanOrEqual(4);
    expect(r.c).toEqual([
      { settimana: giorno(lunedi(s.oggi), 7), utentiAttivi: 0 },
      { settimana: lunedi(s.oggi), utentiAttivi: 0 },
    ]);
    expect(r.zero).toContain('da 1 a 53 settimane');
    expect(r.troppe).toContain('da 1 a 53 settimane');
  });
});

/** Il cambio dell'ora più recente (ultima domenica del mese), non dopo `oggi`. */
function domenicaDelCambio(oggi: string, mese: '03' | '10'): string {
  const anno = Number(oggi.slice(0, 4));
  for (const a of [anno, anno - 1]) {
    const fine = `${String(a)}-${mese}-31`;
    const domenica = giorno(fine, new Date(`${fine}T00:00:00Z`).getUTCDay());
    if (domenica <= oggi) return domenica;
  }
  throw new Error('nessun cambio trovato');
}

describe('crm_lettura.utenti_attivi_settimanali: casi difficili', () => {
  it('due aziende, sospesi, scaduti, disdetta, cambio dell’ora, settimana a cavallo dell’anno', async () => {
    await inProva(async (tx) => {
      const [g] = await tx<{ oggi: string }[]>`
        select (now() at time zone 'Europe/Rome')::date::text as oggi`;
      const oggi = g?.oggi ?? '';
      const [P, Q, R] = [randomUUID(), randomUUID(), randomUUID()];
      const persone = {
        sola: randomUUID(), // solo di P
        due: randomUUID(), // di P e di Q: contano le operazioni, non gli accessi
        conDisdetta: randomUUID(), // di P e della disdetta R: l'accesso conta per P
        sospesa: randomUUID(),
        scaduta: randomUUID(),
        futura: randomUUID(),
        spenta: randomUUID(), // utente disattivato
      };
      type Chi = keyof typeof persone;
      await tx.unsafe('SET LOCAL session_replication_role = replica');
      await tx`insert into tenant (id, ragione_sociale, stato) values
        (${P}, 'P', 'attivo'), (${Q}, 'Q', 'attivo'), (${R}, 'R', 'disdetto')`;
      for (const [nome, id] of Object.entries(persone)) {
        await tx`insert into utente (id, email, stato) values
          (${id}, ${`${id}@esempio.test`}, ${nome === 'spenta' ? 'disattivato' : 'attivo'})`;
      }
      const membro = (
        chi: Chi,
        t: string,
        stato = 'attivo',
        dal = -500,
        al: number | null = null,
      ) =>
        tx`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, valido_al)
          values (${persone[chi]}, ${t}, 'admin', ${stato}, true, now() + ${dal}::int * interval '1 day',
            now() + ${al}::int * interval '1 day')`;
      await membro('sola', P);
      await membro('due', P);
      await membro('due', Q);
      await membro('conDisdetta', P);
      await membro('conDisdetta', R);
      await membro('sospesa', P, 'sospeso');
      await membro('scaduta', P, 'attivo', -500, -1);
      await membro('futura', P, 'attivo', 1);
      await membro('spenta', P);

      let n = 0;
      const opera = (chi: Chi, il: string, t = P) => tx`
        insert into audit_log (tenant_id, progressivo, il, utente_id, azione, entita_tipo, hash)
        values (${t}, ${(n += 1)}, ${il}, ${persone[chi]}, 'crea', 'documento', 'x')`;
      let p = 8_000_000_000 + Math.floor(Math.random() * 1_000_000) * 100;
      const entra = (chi: Chi, il: string) => tx`
        insert into audit_accessi (progressivo, il, utente_id, azione, hash)
        values (${(p += 1)}, ${il}, ${persone[chi]}, 'login', 'x')`;

      // Domenica 23:30 e lunedì 00:30 a Roma, scritti in UTC: un'ora d'inverno, due d'estate.
      const ottobre = domenicaDelCambio(oggi, '10');
      const marzo = domenicaDelCambio(oggi, '03');
      const capodanno = `${oggi.slice(0, 4)}-01-01`;
      const sanSilvestro = giorno(capodanno, 1);
      const dopo = (g: string) => giorno(g, -1);

      await opera('sola', `${ottobre}T22:30:00Z`);
      await entra('conDisdetta', `${ottobre}T23:30:00Z`);
      await opera('due', `${marzo}T21:30:00Z`);
      await entra('sola', `${marzo}T22:30:00Z`);
      await entra('due', `${marzo}T22:30:00Z`);
      await opera('sola', `${sanSilvestro}T12:00:00Z`);
      await entra('sola', `${capodanno}T12:00:00Z`);
      await opera('conDisdetta', `${capodanno}T12:00:00Z`);
      await opera('sola', `${oggi}T12:00:00Z`);
      await opera('sola', `${oggi}T12:00:00Z`);
      await entra('due', `${oggi}T12:00:00Z`);
      await opera('due', `${oggi}T12:00:00Z`, Q);
      await opera('conDisdetta', `${oggi}T12:00:00Z`, R);
      for (const chi of ['sospesa', 'scaduta', 'futura', 'spenta'] as const) {
        for (const il of [`${ottobre}T22:30:00Z`, `${capodanno}T12:00:00Z`, `${oggi}T12:00:00Z`]) {
          await opera(chi, il);
          await entra(chi, il);
        }
      }
      await tx.unsafe('SET LOCAL session_replication_role = origin');

      // Chi deve contare in P, scritto a mano: [lunedì della settimana, persona].
      const attese: [string, Chi][] = [
        [lunedi(ottobre), 'sola'],
        [dopo(ottobre), 'conDisdetta'],
        [lunedi(marzo), 'due'],
        [dopo(marzo), 'sola'],
        [lunedi(sanSilvestro), 'sola'],
        [lunedi(capodanno), 'sola'],
        [lunedi(capodanno), 'conDisdetta'],
        [lunedi(oggi), 'sola'],
      ];
      const quante = (settimana: string) =>
        new Set(attese.filter(([l]) => l === settimana).map(([, chi]) => chi)).size;

      await come(tx, 'crm_app');
      for (const settimane of [1, 12, 13, 53]) {
        const lunediAttesi = Array.from({ length: settimane }, (_, i) =>
          giorno(lunedi(oggi), 7 * (settimane - 1 - i)),
        );
        expect(await utentiAttiviSettimanaliCrm(tx, P, settimane)).toEqual(
          lunediAttesi.map((l) => ({ settimana: l, utentiAttivi: quante(l) })),
        );
        expect(await utentiAttiviSettimanaliCrm(tx, Q, settimane)).toEqual(
          lunediAttesi.map((l) => ({ settimana: l, utentiAttivi: l === lunedi(oggi) ? 1 : 0 })),
        );
        expect(await utentiAttiviSettimanaliCrm(tx, R, settimane)).toEqual(
          lunediAttesi.map((l) => ({ settimana: l, utentiAttivi: 0 })),
        );
      }
      await comeAdmin(tx);
    });
  });
});

describe('crm_lettura: contesto di sessione e permessi di colonna', () => {
  it('il contesto di sessione è identico prima e dopo ogni chiamata', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      await come(tx, 'crm_app');
      const contesto = async () => {
        const [c] = await tx<Record<string, string | null>[]>`
          select current_setting('app.sedi', true) as sedi,
                 current_setting('app.tenant_id', true) as tenant,
                 current_setting('app.user_id', true) as utente,
                 current_setting('search_path') as percorso,
                 current_user::text as ruolo, session_user::text as sessione`;
        return c;
      };
      const esiti: Record<string, unknown> = {};
      for (const [nome, impostazioni] of [
        ['vuoto', {}],
        [
          'impostato',
          { 'app.sedi': randomUUID(), 'app.tenant_id': s.B, 'app.user_id': randomUUID() },
        ],
      ] as const) {
        for (const [chiave, valore] of Object.entries(impostazioni)) {
          await tx`select set_config(${chiave}, ${valore}, true)`;
        }
        const prima = await contesto();
        const passi = [prima];
        await utilizzoAziendeCrm(tx);
        passi.push(await contesto());
        await aziendeCrm(tx);
        passi.push(await contesto());
        await sediCrm(tx, s.A);
        passi.push(await contesto());
        await operazioniGiornaliereCrm(tx, { dal: giorno(s.oggi, 6), al: s.oggi });
        passi.push(await contesto());
        await utentiAttiviSettimanaliCrm(tx, s.A, 4);
        passi.push(await contesto());
        // Il contesto del chiamante non cambia nemmeno il risultato: A ha sempre due sedi attive.
        const a = (await aziendeCrm(tx)).find((x) => x.aziendaId === s.A);
        esiti[nome] = {
          uguali: passi.every((p) => JSON.stringify(p) === JSON.stringify(prima)),
          prima,
          sedi: a?.sediAttive,
        };
      }
      return esiti;
    });
    expect(r['vuoto']).toMatchObject({
      uguali: true,
      sedi: 2,
      prima: { ruolo: 'crm_app', sessione: 'crm_app' },
    });
    expect(r['impostato']).toMatchObject({ uguali: true, sedi: 2 });
  });

  it('crm_lettore legge le colonne concesse di tutte le aziende e nessun’altra', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      // Solo in prova: il superutente prende il ruolo senza accesso che possiede le funzioni.
      await tx.unsafe('SET LOCAL ROLE crm_lettore');
      await tx`select set_config('app.sedi', '*', true)`;
      const concesse = await tx<{ n: number }[]>`
        select count(*)::int as n from public.sede where tenant_id in (${s.A}, ${s.B})`;
      const negate: Record<string, string> = {};
      for (const [tabella, colonna] of [
        ['tenant', 'codice_fiscale'],
        ['sede', 'indirizzo'],
        ['sede', 'telefono'],
        ['membership', 'pin_hash'],
        ['utente', 'email'],
        ['utente', 'nome'],
        ['invito', 'email'],
        ['invito', 'token_hash'],
        ['audit_accessi', 'email'],
        ['audit_accessi', 'ip'],
        ['audit_log', 'prima'],
        ['audit_log', 'dopo'],
        ['audit_log', 'motivo'],
        ['audit_log', 'entita_id'],
        ['file', 'nome_originale'],
        ['file', 'chiave_storage'],
      ] as const) {
        negate[`${tabella}.${colonna}`] = await erroreDi(tx, (q) =>
          q.unsafe(`select ${colonna} from public.${tabella} limit 1`),
        );
      }
      const altre: Record<string, string> = {};
      for (const tabella of [
        'registrazione',
        'sessione',
        'account_auth',
        'dati_legali_azienda',
        'non_conformita',
      ]) {
        altre[tabella] = await erroreDi(tx, (q) =>
          q.unsafe(`select 1 from public.${tabella} limit 1`),
        );
      }
      const scrittura = await erroreDi(
        tx,
        (q) => q`update public.tenant set piano = 'pro' where id = ${s.A}`,
      );
      return { concesse: concesse[0]?.n, negate, altre, scrittura };
    });
    expect(r.concesse).toBe(3);
    for (const [colonna, esito] of Object.entries(r.negate)) {
      expect(esito, colonna).toContain('permission denied for table');
    }
    for (const [tabella, esito] of Object.entries(r.altre)) {
      expect(esito, tabella).toContain('permission denied for table');
    }
    expect(r.scrittura).toContain('permission denied for table tenant');
  });

  it('crm_app non legge le tabelle del programma nemmeno con il contesto impostato', async () => {
    const r = await inProva(async (tx) => {
      const s = await prepara(tx);
      await come(tx, 'crm_app');
      await tx`select set_config('app.tenant_id', ${s.A}, true)`;
      await tx`select set_config('app.sedi', '*', true)`;
      await tx`select set_config('app.user_id', '00000000-0000-0000-0000-000000000000', true)`;
      const esiti = [];
      for (const tabella of [
        'tenant',
        'sede',
        'membership',
        'utente',
        'audit_log',
        'audit_accessi',
        'file',
        'invito',
      ]) {
        esiti.push(await erroreDi(tx, (q) => q.unsafe(`select 1 from public.${tabella} limit 1`)));
      }
      await comeAdmin(tx);
      return esiti;
    });
    for (const e of r) expect(e).toContain('permission denied for table');
  });
});
