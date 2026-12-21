/** F-348: scheda, utilizzo e attività di un'azienda, con il calcolo e il database veri. */
import { randomUUID } from 'node:crypto';
import { aggiungiGiorni, dataLocale } from '@haccp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { disattivaOperatore } from '../comandi/operazioni.js';
import { calcolaRiepiloghi } from '../utilizzo/calcolo.js';

let s: ServizioProva;
let op: OperatoreProva;
let cookie: string;
let oggi: string;
let etichetta: string;
const piena = randomUUID();
const nuda = randomUUID();
const disdetta = randomUUID();
const tardiva = randomUUID();
const utente = randomUUID();
const sigla = randomUUID().slice(0, 8);
let progressivo = 0;
const fa = (n: number) => aggiungiGiorni(oggi, -n);

async function operazione(azienda: string, tipo: string, giorniFa: number, quante = 1) {
  await s.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica');
    for (let i = 0; i < quante; i++) {
      await tx`
        insert into audit_log (tenant_id, progressivo, il, utente_id, attore, azione, entita_tipo, hash)
        values (${azienda}, ${++progressivo},
          least(now(), (${fa(giorniFa)}::date::timestamp + interval '30 minutes')
            at time zone 'Europe/Rome'), ${utente}, 'utente', 'crea', ${tipo}, 'x')`;
    }
  });
}
const crea = (id: string, nome: string, stato: string, giorniFa: number) =>
  s.admin`insert into tenant (id, ragione_sociale, piva, piano, stato, feature_flags, creato_il)
    values (${id}, ${nome}, null, 'pro', ${stato}, '{"sso": true, "non_prevista": true}',
      (${fa(giorniFa)}::date::timestamp + interval '1 hour') at time zone 'Europe/Rome')`;
const prendi = (url: string) => s.chiedi('GET', url, { cookie });
async function leggi<T>(url: string): Promise<T> {
  const r = await prendi(url);
  expect(r.statusCode, r.body).toBe(200);
  return r.json<T>();
}
interface Attivita {
  dal: string;
  al: string;
  giorni: { giorno: string; operazioni: number; voci: { modulo: string; operazioni: number }[] }[];
  precedente: string | null;
}
interface Utilizzo {
  perModulo: { modulo: string; operazioni: number }[];
  totale: number;
  settimane: { dal: string; operazioni: number; utentiAttivi: number }[];
  calcolatoIl: string | null;
}

beforeAll(async () => {
  s = await creaServizioProva();
  op = await creaOperatoreAttivato(s, { nome: 'Carla Prova' });
  cookie = await entra(s, op);
  oggi = dataLocale(new Date());
  await s.admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
  await crea(piena, `Scheda Piena ${sigla}`, 'attivo', 900);
  await crea(nuda, `Scheda Nuda ${sigla}`, 'prova', 5);
  await crea(disdetta, `Scheda Disdetta ${sigla}`, 'disdetto', 100);
  await s.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica');
    await tx`insert into sede (tenant_id, nome, comune, provincia, archiviata_il) values
      (${piena}, 'Zeta', 'Borgo Finto', 'EE', null), (${piena}, 'Alfa', null, null, now())`;
    await tx`insert into utente (id, email, nome, stato)
      values (${utente}, ${`${sigla}@example.test`}, 'Sentinella', 'attivo')`;
    await tx`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal)
      values (${utente}, ${piena}, 'admin', 'attivo', true, now() - interval '100 days')`;
  });
  await operazione(piena, 'registrazione', 0, 2);
  await operazione(piena, 'verifica_interna', 0); // stesso modulo
  await operazione(piena, 'documento', 0);
  await operazione(piena, 'documento', 6);
  await operazione(piena, 'tipo_mai_visto', 7);
  await operazione(piena, 'documento', 29);
  await operazione(piena, 'documento', 30);
  await operazione(piena, 'fornitore', 850); // più indietro dei giorni conservati
  await operazione(disdetta, 'documento', 20);
  const e = await calcolaRiepiloghi(s.sql, 'servizio');
  if (e.esito !== 'ok') throw e.esito === 'errore' ? e.causa : new Error(e.esito);
  // Nata dopo il calcolo.
  await crea(tardiva, `Scheda Tardiva ${sigla}`, 'prova', 0);

  await s.admin`insert into crm.azienda_scheda (azienda_id, stato_commerciale, fine_prova, assegnatario_id)
    values (${piena}, 'cliente', '2027-03-28', ${op.id})`;
  await s.admin`insert into crm.referente (azienda_id, nome, principale, creato_da, eliminato_il) values
    (${piena}, 'Secondo', false, ${op.id}, null), (${piena}, 'Principale', true, ${op.id}, null),
    (${piena}, 'Eliminato', false, ${op.id}, now())`;
  const [x] = await s.admin<{ id: string }[]>`
    insert into crm.etichetta (nome, colore) values (${`Scheda ${sigla}`}, 'info') returning id`;
  etichetta = x?.id ?? '';
  await s.admin`insert into crm.azienda_etichetta values (${piena}, ${etichetta})`;
}, 120_000);

afterAll(async () => {
  await s.admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
  await s.chiudi();
});

describe('GET /api/aziende/:id', () => {
  it('forma esatta, con i numeri dell’elenco e senza dati in più', async () => {
    const r = await leggi<Record<string, unknown>>(`/api/aziende/${piena}`);
    const elenco = await s.chiedi('POST', '/api/aziende/cerca', {
      cookie,
      corpo: { cerca: `Scheda Piena ${sigla}` },
    });
    const { aziende, calcolatoIl } = elenco.json<{
      aziende: Record<string, unknown>[];
      calcolatoIl: string;
    }>();
    const riga = aziende[0] ?? {};
    expect(r).toEqual({
      azienda: {
        id: piena,
        ragioneSociale: `Scheda Piena ${sigla}`,
        nomeConferma: `Scheda Piena ${sigla}`,
        piva: null,
        tipologiaAttivita: null,
        stato: 'attivo',
        piano: 'pro',
        eccezioni: { sso: true },
        iscrittaIl: fa(900),
        sedi: [
          { nome: 'Zeta', comune: 'Borgo Finto', provincia: 'EE', archiviata: false },
          { nome: 'Alfa', comune: null, provincia: null, archiviata: true },
        ],
      },
      riepilogo: {
        ultimoAccesso: riga.ultimoAccesso,
        ultimaOperazione: oggi,
        utentiAttivi7: riga.utentiAttivi7,
        utentiAttivi30: riga.utentiAttivi30,
        utentiTotali: 1,
        operazioni7: riga.operazioni7,
        operazioni30: 7,
        spazioByte: 0,
        indicatore: riga.indicatore,
        indicatoreRegola: riga.indicatoreRegola,
        indicatoreNumeri: riga.indicatoreNumeri,
        passi: { sede: oggi, invito: null, giro: null, registrazione: oggi },
      },
      commerciale: {
        statoCommerciale: 'cliente',
        fineProva: '2027-03-28',
        assegnatario: { id: op.id, nome: 'Carla Prova', attivo: true },
      },
      referenti: ['Principale', 'Secondo'].map((nome) => ({
        id: expect.any(String) as string,
        nome,
        ruolo: null,
        telefono: null,
        email: null,
        principale: nome === 'Principale',
        versione: 1,
      })),
      etichette: [{ id: etichetta, nome: `Scheda ${sigla}`, colore: 'info' }],
      oggi,
      calcolatoIl,
      riepilogoVecchio: false,
    });
    expect(riga.operazioni7).toBe(5);
  });

  it('assegnatario disattivato: resta scritto, con `attivo: false`', async () => {
    const spento = await creaOperatoreAttivato(s, { nome: 'Spento Prova' });
    await disattivaOperatore(s.comando, spento.email);
    await s.admin`insert into crm.azienda_scheda (azienda_id, assegnatario_id)
      values (${nuda}, ${spento.id})`;
    expect(await leggi(`/api/aziende/${nuda}`)).toMatchObject({
      commerciale: { assegnatario: { id: spento.id, nome: 'Spento Prova', attivo: false } },
    });
  });

  it('nata dopo l’ultimo calcolo: numeri null; senza sedi né scheda commerciale', async () => {
    expect(await leggi(`/api/aziende/${tardiva}`)).toMatchObject({
      azienda: { sedi: [], stato: 'prova' },
      riepilogo: null,
      commerciale: { statoCommerciale: 'nuovo', fineProva: null, assegnatario: null },
      referenti: [],
      etichette: [],
    });
  });

  it('disdetta: la scheda si apre lo stesso', async () => {
    expect(await leggi(`/api/aziende/${disdetta}`)).toMatchObject({
      azienda: { stato: 'disdetto' },
      riepilogo: { indicatore: null, utentiAttivi30: 0 },
    });
  });
});

describe('GET /api/aziende/:id/utilizzo', () => {
  it.each([
    ['7', 5],
    ['30', 7],
    ['90', 8],
    ['365', 8],
  ])('periodo %s: totale %i, uguale alla somma dei moduli', async (periodo, atteso) => {
    const r = await leggi<Utilizzo>(`/api/aziende/${piena}/utilizzo?periodo=${periodo}`);
    expect(r.totale).toBe(atteso);
    expect(r.perModulo.reduce((n, x) => n + x.operazioni, 0)).toBe(atteso);
    const numeri = r.perModulo.map((x) => x.operazioni);
    expect(numeri).toEqual([...numeri].sort((a, b) => b - a));
  });

  it('12 settimane dal lunedì, zeri compresi; predefinito 30 giorni', async () => {
    const r = await leggi<Utilizzo>(`/api/aziende/${piena}/utilizzo`);
    expect(r.totale).toBe(7);
    expect(r.settimane).toHaveLength(12);
    for (const [i, w] of r.settimane.entries()) {
      expect(new Date(`${w.dal}T00:00:00Z`).getUTCDay()).toBe(1);
      if (i > 0) expect(w.dal).toBe(aggiungiGiorni(r.settimane[i - 1]?.dal ?? '', 7));
    }
    expect(r.settimane.reduce((n, w) => n + w.operazioni, 0)).toBe(8);
    expect(r.settimane.at(-1)?.utentiAttivi).toBe(1);
    expect((r.settimane.at(-1)?.dal ?? '') <= oggi).toBe(true);
    const vuota = await leggi<Utilizzo>(`/api/aziende/${nuda}/utilizzo`);
    expect(vuota).toMatchObject({ perModulo: [], totale: 0 });
    expect(vuota.settimane).toHaveLength(12);
  });

  it('calcolo fermo da tre settimane: gli utenti attivi ci sono anche nella prima mostrata', async () => {
    const azienda = randomUUID();
    const persona = randomUUID();
    await crea(azienda, `Scheda Ferma ${azienda.slice(0, 8)}`, 'attivo', 300);
    const lunediDi = (g: string) =>
      aggiungiGiorni(g, -((new Date(`${g}T00:00:00Z`).getUTCDay() + 6) % 7));
    const ultima = lunediDi(fa(21));
    const prima = aggiungiGiorni(ultima, -77);
    await s.admin.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica');
      await tx`insert into utente (id, email, stato) values (${persona}, ${`${persona}@example.test`}, 'attivo')`;
      await tx`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal)
        values (${persona}, ${azienda}, 'admin', 'attivo', true, now() - interval '200 days')`;
      // Il lunedì prima, il primo mostrato, l'ultimo mostrato e oggi: contano i due in mezzo.
      for (const [i, g] of [aggiungiGiorni(prima, -7), prima, ultima, oggi].entries()) {
        await tx`insert into audit_log (tenant_id, progressivo, il, utente_id, azione, entita_tipo, hash)
          values (${azienda}, ${i + 1}, (${g}::date + time '12:00') at time zone 'Europe/Rome',
            ${persona}, 'crea', 'documento', 'x')`;
      }
    });
    const sposta = (giorni: number) => s.admin`
      update crm.calcolo set iniziato_il = iniziato_il + ${giorni}::integer * interval '1 day',
        finito_il = finito_il + ${giorni}::integer * interval '1 day'`;
    await sposta(-21);
    try {
      const r = await leggi<Utilizzo>(`/api/aziende/${azienda}/utilizzo`);
      expect(r.settimane.map((w) => w.dal)).toEqual(
        Array.from({ length: 12 }, (_, i) => aggiungiGiorni(prima, i * 7)),
      );
      expect(r.settimane.map((w) => w.utentiAttivi)).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    } finally {
      await sposta(21);
    }
  });

  it.each([
    // Mercoledì, mezzanotte e mezza a Roma: in UTC è ancora il giorno prima.
    ['ora solare', '2027-11-02T23:30:00Z', '2027-10-31', '2027-10-25', '2027-11-01'],
    ['ora legale', '2027-03-30T22:30:00Z', '2027-03-28', '2027-03-22', '2027-03-29'],
  ])('settimane a cavallo del cambio: %s', async (_nome, calcolo, domenica, prima, ultima) => {
    const azienda = randomUUID();
    await crea(azienda, `Scheda Cambio ${azienda.slice(0, 8)}`, 'attivo', 10);
    const [c] = await s.admin<{ id: string }[]>`
      insert into crm.calcolo (iniziato_il, finito_il, esito)
      values (${calcolo}, ${calcolo}, 'ok') returning id`;
    await s.admin`insert into crm.utilizzo_giornaliero values
      (${azienda}, ${domenica}, 'registri', 3), (${azienda}, ${ultima}, 'registri', 5)`;
    try {
      const r = await leggi<Utilizzo>(`/api/aziende/${azienda}/utilizzo?periodo=7`);
      expect(r.totale).toBe(8);
      expect(r.settimane.slice(-2)).toMatchObject([
        { dal: prima, operazioni: 3 },
        { dal: ultima, operazioni: 5 },
      ]);
    } finally {
      await s.admin`delete from crm.calcolo where id = ${c?.id ?? ''}`;
    }
  });
});

describe('GET /api/aziende/:id/attivita', () => {
  it('ultimi 7 giorni, dal più recente: solo giorni con operazioni e solo moduli', async () => {
    expect(await leggi(`/api/aziende/${piena}/attivita`)).toEqual({
      dal: fa(6),
      al: oggi,
      giorni: [
        {
          giorno: oggi,
          operazioni: 4,
          voci: [
            { modulo: 'registri', operazioni: 3 },
            { modulo: 'documenti', operazioni: 1 },
          ],
        },
        { giorno: fa(6), operazioni: 1, voci: [{ modulo: 'documenti', operazioni: 1 }] },
      ],
      precedente: fa(7),
    });
  });

  it('seguendo `precedente` si arriva alla prima operazione, senza finestre vuote', async () => {
    const viste: string[] = [];
    let al: string | null = oggi;
    while (al) {
      const r: Attivita = await leggi(
        `/api/aziende/${piena}/attivita?dal=${aggiungiGiorni(al, -6)}&al=${al}`,
      );
      expect(r.giorni[0]?.giorno).toBe(al);
      viste.push(...r.giorni.map((g) => g.giorno));
      al = r.precedente;
    }
    expect(viste).toEqual([0, 6, 7, 29, 30, 850].map(fa));
  });

  it('filtro per modulo, anche su `precedente` e per i tipi non previsti', async () => {
    const con = (modulo: string) =>
      leggi<Attivita>(`/api/aziende/${piena}/attivita?modulo=${modulo}`);
    expect(await con('registri')).toMatchObject({
      giorni: [{ giorno: oggi, operazioni: 3 }],
      precedente: null,
    });
    expect(await con('documenti')).toMatchObject({ precedente: fa(29) });
    expect(await con('altro')).toMatchObject({ giorni: [], precedente: fa(7) });
  });

  it('31 giorni sì, 32 no; date al contrario o inesistenti no', async () => {
    const stato = async (q: string) =>
      (await prendi(`/api/aziende/${piena}/attivita?${q}`)).statusCode;
    expect(await stato(`dal=${fa(30)}&al=${oggi}`)).toBe(200);
    for (const q of [
      `dal=${fa(31)}&al=${oggi}`,
      `dal=${oggi}&al=${fa(1)}`,
      'al=2027-02-30',
      'al=1999-12-31',
      'al=ieri',
      'modulo=non_esiste',
      `al=${oggi}&al=${oggi}`,
      'pagina=2',
    ]) {
      expect(await stato(q), q).toBe(400);
    }
  });
});

describe('ingressi e registro', () => {
  const PERCORSI = ['', '/utilizzo', '/attivita'];

  it('id non valido 400, azienda che non esiste 404, senza sessione 401; nessuna riga', async () => {
    const da = await ultimoProgressivo(s);
    for (const p of PERCORSI) {
      expect((await prendi(`/api/aziende/1'%20or%201=1${p}`)).statusCode, p).toBe(400);
      expect((await prendi(`/api/aziende/${randomUUID()}${p}`)).statusCode, p).toBe(404);
      expect((await s.chiedi('GET', `/api/aziende/${piena}${p}`)).statusCode, p).toBe(401);
    }
    expect(await registroDopo(s, da)).toEqual([]);
  });

  it('ogni azienda e ogni parametro lascia la sua riga; la stessa lettura entro 5 minuti no', async () => {
    const mio = await entra(s, await creaOperatoreAttivato(s));
    await s.app.avvisi.finiti();
    const da = await ultimoProgressivo(s);
    for (const url of [
      `/api/aziende/${piena}`,
      `/api/aziende/${piena}`,
      `/api/aziende/${nuda}`,
      `/api/aziende/${piena}/utilizzo`,
      `/api/aziende/${piena}/utilizzo?periodo=7`,
      `/api/aziende/${piena}/attivita`,
      `/api/aziende/${piena}/attivita?modulo=registri`,
    ]) {
      expect((await s.chiedi('GET', url, { cookie: mio })).statusCode).toBe(200);
    }
    const righe = await s.admin<{ azione: string; azienda_id: string; dettagli: object }[]>`
      select azione, azienda_id, dettagli from crm.registro where progressivo > ${da}
      order by progressivo`;
    expect(righe.map((r) => [r.azione, r.azienda_id, r.dettagli])).toEqual([
      ['azienda.aperta', piena, {}],
      ['azienda.aperta', nuda, {}],
      ['azienda.utilizzo_consultato', piena, { periodo: 30 }],
      ['azienda.utilizzo_consultato', piena, { periodo: 7 }],
      ['azienda.attivita_consultata', piena, { dal: fa(6), al: oggi, giorni: 2 }],
      [
        'azienda.attivita_consultata',
        piena,
        { dal: fa(6), al: oggi, modulo: 'registri', giorni: 1 },
      ],
    ]);
  });
});
