/**
 * crm-sicurezza, fase 3: dati in ingresso (docs/security/threat-crm.md, parte E).
 *
 * S-33 ogni modifica, elencata in automatico, rifiuta chiavi in più, tipi sbagliati, testi enormi
 * S-34 frammenti di SQL in ricerca, filtri, ordine e pagine: vuoto o 400, nessuna riga toccata
 * S-35 nella pagina nessun testo è interpretato come HTML (prova statica)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  indirizzoProva,
  ultimoProgressivo,
  type ServizioProva,
} from './prova/aiuti.js';

const MODIFICHE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ID_FINTO = '00000000-0000-4000-8000-000000000000';
const ID_FINTO_BIS = '00000000-0000-4000-8000-000000000001';
const CERCA = '/api/aziende/cerca';

let s: ServizioProva;
let cookie: string;

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
  cookie = await entra(s, await creaOperatoreAttivato(s));
  await s.app.avvisi.finiti();
});
afterAll(async () => {
  await s.chiudi();
});

const REFERENTE = {
  nome: 'x',
  ruolo: 'x',
  telefono: '+39 000 111',
  email: 'x@example.test',
  principale: false,
};
const REFERENTE_AMMESSI = { ruolo: [null], telefono: [null], email: [null], principale: [true] };

const CONFERMA = {
  motivo: 'Motivo di prova',
  confermaNome: 'x',
  codice: '123456',
};

/** Un corpo con la forma giusta per ogni modifica che ha dati; le altre vogliono `{}`. */
const CORPI: Record<string, Record<string, unknown>> = {
  'POST /api/accesso/password': { email: 'nessuno@example.test', password: 'password qualunque' },
  'POST /api/accesso/codice': { codice: '123456' },
  'POST /api/attivazione/verifica': { token: 'a'.repeat(43) },
  'POST /api/attivazione/prepara': { token: 'a'.repeat(43), password: 'una frase lunga di prova' },
  'POST /api/attivazione/completa': { token: 'a'.repeat(43), codice: '123456' },
  'POST /api/profilo/password': {
    passwordAttuale: 'password qualunque',
    passwordNuova: 'una frase lunga di prova',
    codice: '123456',
  },
  'POST /api/profilo/secondo-fattore/prepara': {
    passwordAttuale: 'password qualunque',
    codice: '123456',
  },
  'POST /api/profilo/secondo-fattore/conferma': { codice: '123456' },
  'POST /api/profilo/codici-recupero': { passwordAttuale: 'password qualunque', codice: '123456' },
  'POST /api/aziende/cerca': { cerca: 'x', stato: 'prova', ordina: 'nome', pagina: 1 },
  'POST /api/aziende/esporta': { cerca: 'x', stato: 'prova', ordina: 'nome', codice: '123456' },
  'PUT /api/aziende/:id/commerciale': {
    statoCommerciale: 'cliente',
    fineProva: '2027-01-31',
    assegnatarioId: ID_FINTO,
  },
  'PUT /api/aziende/:id/etichette': { aggiungi: [ID_FINTO], togli: [ID_FINTO_BIS] },
  'POST /api/aziende/:id/stato': {
    statoAttuale: 'attivo',
    nuovoStato: 'sospeso',
    causale: 'sospensione',
    ...CONFERMA,
  },
  'POST /api/aziende/:id/piano': {
    pianoAttuale: 'base',
    piano: 'pro',
    causale: 'cambio_piano',
    ...CONFERMA,
  },
  'POST /api/aziende/:id/eccezioni': {
    eccezioniAttuali: { sso: false },
    modifiche: { sso: true },
    causale: 'cambio_funzioni',
    ...CONFERMA,
  },
  'POST /api/aziende/:id/referenti': REFERENTE,
  'PUT /api/referenti/:id': { ...REFERENTE, versione: 1 },
  'DELETE /api/referenti/:id': { versione: 1 },
  'POST /api/aziende/:id/note': { tipo: 'altro', testo: 'x', chiave: ID_FINTO },
  'PUT /api/note/:id': { tipo: 'altro', testo: 'x', versione: 1 },
  'DELETE /api/note/:id': { versione: 1 },
  'POST /api/aziende/:id/promemoria': {
    titolo: 'x',
    scadenza: '2027-01-31',
    assegnatarioId: ID_FINTO,
    chiave: ID_FINTO,
  },
  'PUT /api/promemoria/:id': {
    titolo: 'x',
    scadenza: '2027-01-31',
    assegnatarioId: ID_FINTO,
    stato: 'annullato',
    versione: 1,
  },
  'POST /api/promemoria/:id/completa': { esito: { tipo: 'altro', testo: 'x' } },
  'POST /api/etichette': { nome: 'x', colore: 'info' },
  'PUT /api/etichette/:id': { nome: 'x', colore: 'info' },
};
/** Valori della prova che in quel campo sono ammessi, scritti uno per uno. */
const AMMESSI: Record<string, Record<string, unknown[]>> = {
  'PUT /api/aziende/:id/commerciale': { fineProva: [null], assegnatarioId: [null] },
  'PUT /api/aziende/:id/etichette': { aggiungi: [[]], togli: [[]] },
  'POST /api/aziende/:id/referenti': REFERENTE_AMMESSI,
  'PUT /api/referenti/:id': REFERENTE_AMMESSI,
};
/** Come `AMMESSI`, per i campi di un oggetto dentro il corpo. */
const AMMESSI_DENTRO: Record<string, Record<string, unknown[]>> = {
  eccezioniAttuali: { sso: [true] },
  modifiche: { sso: [true, null] },
};
const SENZA_DATI = new Set([
  'POST /api/sessione/rinnova',
  'POST /api/uscita',
  'POST /api/uscita-ovunque',
  'DELETE /api/sessioni/:id',
  'POST /api/riepiloghi/ricalcola',
  'POST /api/promemoria/:id/riapri',
  'DELETE /api/etichette/:id',
]);

/** Tutto lo schema `crm`, tranne registro (a parte) e ora dell'ultima attività delle sessioni. */
async function impronta(): Promise<Record<string, string>> {
  const tabelle = await s.admin<{ t: string }[]>`
    select table_name as t from information_schema.tables
    where table_schema = 'crm' and table_type = 'BASE TABLE'
      and table_name not in ('registro', 'registro_testa') order by 1`;
  expect(tabelle.length).toBeGreaterThan(10);
  const r: Record<string, string> = {};
  for (const { t } of tabelle) {
    const [x] = await s.admin<{ h: string }[]>`
      select md5(coalesce(string_agg(riga, '|' order by riga), '')) as h from (
        select (to_jsonb(y) - 'ultima_attivita_il')::text as riga from ${s.admin(`crm.${t}`)} y
      ) z`;
    r[t] = x?.h ?? '';
  }
  return r;
}

/** Ogni campo, uno per volta, con un valore del tipo sbagliato o troppo lungo. */
const sbagliati = (buono: Record<string, unknown>, ammessi: Record<string, unknown[]> = {}) =>
  Object.keys(buono).flatMap((campo) =>
    [7.5, null, true, [], { a: 1 }, 'x'.repeat(5_001)]
      .filter((v) => !ammessi[campo]?.some((a) => JSON.stringify(a) === JSON.stringify(v)))
      .map((v) => ({ ...buono, [campo]: v })),
  );

describe('S-33: corpo delle modifiche', () => {
  it('chiavi in più, tipi sbagliati, testi enormi: 400 o 413, mai 500, nulla cambia', async () => {
    const prima = await impronta();
    const da = await ultimoProgressivo(s);
    const modifiche = s.app.elencoRotte.filter((r) => MODIFICHE.has(r.metodo));
    expect(modifiche.length).toBeGreaterThan(10);
    for (const { metodo, percorso } of modifiche) {
      const nome = `${metodo} ${percorso}`;
      const buono = CORPI[nome] ?? {};
      expect(nome in CORPI || SENZA_DATI.has(nome), `rotta nuova: aggiungere ${nome}`).toBe(true);
      const cattivi: unknown[] = [
        { ...buono, operatoreId: ID_FINTO },
        { ...buono, aziendaId: ID_FINTO },
        { ...buono, chiaveSconosciuta: 1 },
        [],
        [buono],
        'null',
        '"testo"',
        '5',
        '{"json": rotto',
        '{"__proto__": {"operatoreId": 1}}',
        '{"constructor": {"prototype": {}}}',
        ...sbagliati(buono, AMMESSI[nome]),
        // Un oggetto dentro il corpo: gli stessi controlli sui suoi campi.
        ...Object.entries(buono).flatMap(([campo, v]) =>
          typeof v === 'object' && v !== null && !Array.isArray(v)
            ? [
                { ...v, aziendaId: ID_FINTO },
                { ...v, id: ID_FINTO },
                ...sbagliati(v as Record<string, unknown>, AMMESSI_DENTRO[campo]),
              ].map((x) => ({ ...buono, [campo]: x }))
            : [],
        ),
      ];
      const manda = (corpo: unknown) =>
        s.chiedi(metodo, percorso.replace(/:[A-Za-z]+/g, ID_FINTO), {
          corpo,
          cookie,
          ip: indirizzoProva(),
        });
      for (const corpo of cattivi) {
        const r = await manda(corpo);
        expect(r.statusCode, `${nome} ${JSON.stringify(corpo).slice(0, 90)}`).toBe(400);
      }
      expect((await manda({ ...buono, testo: 'x'.repeat(70 * 1024) })).statusCode, nome).toBe(413);
    }
    expect(await impronta()).toEqual(prima);
    expect(await ultimoProgressivo(s)).toBe(da);
  });
});

describe('S-34: ricerca, filtri, ordine e pagine', () => {
  const SQL = [
    "' or '1'='1",
    "'; delete from crm.sessione; --",
    "x') union select token_hash from crm.sessione --",
    '1; select pg_sleep(5)',
    'r.ragione_sociale desc, (select password_hash from crm.operatore limit 1)',
    '$1',
    '\\',
    "%' escape '",
  ];
  it('SQL nel testo: nessun risultato; altrove 400; nessuna riga cambia', async () => {
    const prima = await impronta();
    for (const frammento of SQL) {
      const r = await s.chiedi('POST', CERCA, { cookie, corpo: { cerca: frammento } });
      expect(r.statusCode, frammento).toBe(200);
      expect(r.json<{ totale: number; aziende: unknown[] }>(), frammento).toMatchObject({
        totale: 0,
        aziende: [],
      });
      for (const campo of [
        'stato',
        'piano',
        'indicatore',
        'statoCommerciale',
        'etichetta',
        'vista',
        'ordina',
        'direzione',
        'pagina',
        'perPagina',
      ]) {
        const x = await s.chiedi('POST', CERCA, { cookie, corpo: { [campo]: frammento } });
        expect(x.statusCode, `${campo}: ${frammento}`).toBe(400);
        expect(x.body).not.toContain(frammento);
      }
    }
    expect(await impronta()).toEqual(prima);
  });

  it('SQL e tipi sbagliati nell’indirizzo di ogni lettura con parametri: 400, nessuna riga cambia', async () => {
    const prima = await impronta();
    const da = await ultimoProgressivo(s);
    const parametri: Record<string, string[]> = {
      '/api/registro': ['dal', 'al', 'operatoreId', 'gruppo', 'aziendaId', 'primaDi', 'inventato'],
      [`/api/aziende/${ID_FINTO}/utilizzo`]: ['periodo', 'inventato'],
      [`/api/aziende/${ID_FINTO}/attivita`]: ['dal', 'al', 'modulo', 'inventato'],
      [`/api/aziende/${ID_FINTO}/note`]: ['primaDi', 'inventato'],
      '/api/promemoria': ['vista', 'assegnatarioId', 'aziendaId', 'inventato'],
    };
    for (const [percorso, campi] of Object.entries(parametri)) {
      for (const campo of campi) {
        for (const valore of [...SQL, '', '__proto__', '1e9', '2026-02-30', 'x'.repeat(3_000)]) {
          const url = `${percorso}?${campo}=${encodeURIComponent(valore)}`;
          const r = await s.chiedi('GET', url, { cookie });
          expect(r.statusCode, url.slice(0, 120)).toBe(400);
        }
        const doppio = await s.chiedi('GET', `${percorso}?${campo}=1&${campo}=2`, { cookie });
        expect(doppio.statusCode, `${percorso} ${campo} ripetuto`).toBe(400);
      }
    }
    const conId = s.app.elencoRotte.filter(
      (r) => r.percorso.includes(':id') && r.metodo !== 'OPTIONS',
    );
    expect(conId.length).toBeGreaterThan(15);
    for (const { metodo, percorso } of conId) {
      for (const id of [...SQL, `${ID_FINTO}x`]) {
        const url = percorso.replace(':id', encodeURIComponent(id));
        const corpo = MODIFICHE.has(metodo) ? (CORPI[`${metodo} ${percorso}`] ?? {}) : undefined;
        const r = await s.chiedi(metodo, url, { cookie, corpo });
        expect(r.statusCode, `${metodo} ${url}`).toBe(400);
      }
    }
    expect(await impronta()).toEqual(prima);
    expect(await ultimoProgressivo(s)).toBe(da);
  });

  it('una pagina non supera mai 100 righe', async () => {
    for (const perPagina of [101, 100_000, -1, 0]) {
      const r = await s.chiedi('POST', CERCA, { cookie, corpo: { perPagina } });
      expect(r.statusCode, String(perPagina)).toBe(400);
    }
  });
});

describe('S-35: nessun testo diventa HTML', () => {
  it('nei sorgenti della pagina non c’è nessun modo di interpretarlo', () => {
    const radice = join(import.meta.dirname, '../web');
    const file = readdirSync(radice, { recursive: true, encoding: 'utf8' }).filter(
      (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
    );
    expect(file.length).toBeGreaterThan(30);
    const vietati =
      /dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write|srcDoc|createContextualFragment|DOMParser|\beval\(|new Function/;
    expect(file.filter((f) => vietati.test(readFileSync(join(radice, f), 'utf8')))).toEqual([]);
  });
});
