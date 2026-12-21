/** F-346: `POST /api/aziende/esporta` (docs/12-crm.md §4, S-37). */
import { randomUUID } from 'node:crypto';
import { leggiCsv } from '@haccp/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { sha256 } from '../cripto.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { COLONNE_CSV } from './esporta.js';

let s: ServizioProva;
let op: OperatoreProva;
let cookie: string;

const esporta = (corpo: unknown, c = cookie) =>
  s.chiedi('POST', '/api/aziende/esporta', { corpo, cookie: c });

beforeAll(async () => {
  s = await creaServizioProva();
  op = await creaOperatoreAttivato(s);
  cookie = await entra(s, op);
  await s.app.avvisi.finiti();
  await s.admin`truncate crm.riepilogo_azienda, crm.calcolo`;
  const azienda = async (nome: string, stato: string, comuni: string[]) => {
    const id = randomUUID();
    await s.admin`insert into public.tenant (id, ragione_sociale) values (${id}, ${nome})`;
    await s.admin`
      insert into crm.riepilogo_azienda (azienda_id, ragione_sociale, piva, comuni, stato, piano,
        iscritta_il, ultimo_accesso, calcolato_il)
      values (${id}, ${nome}, '00000000035', ${comuni}, ${stato}, 'base', '2026-01-02',
        '2026-12-01', now())`;
    return id;
  };
  const ostile = await azienda('=HYPERLINK("http://x.example";"clicca")', 'prova', ['+Comune']);
  await azienda('\n@Formula dopo un a capo', 'prova', []);
  await azienda('Caffè; "Città"', 'attivo', ['Uno', 'Due']);
  const [e] = await s.admin<{ id: string }[]>`
    insert into crm.etichetta (nome, colore)
    values (${`-prova ${randomUUID().slice(0, 8)}`}, 'blu') returning id`;
  await s.admin`insert into crm.azienda_etichetta values (${ostile}, ${e?.id ?? ''})`;
}, 120_000);
afterAll(async () => {
  await s.admin`truncate crm.riepilogo_azienda, crm.calcolo`;
  await s.chiudi();
});

it('file da scaricare, colonne approvate, formule innocue, riga nel registro con la sua impronta', async () => {
  const da = await ultimoProgressivo(s);
  const r = await esporta({ ordina: 'nome', stato: 'prova', codice: op.codice() });
  expect(r.statusCode, r.body).toBe(200);
  expect(r.headers['content-type']).toBe('text/csv; charset=utf-8');
  expect(r.headers['content-disposition']).toBe('attachment; filename="aziende-crm.csv"');
  expect(r.headers['cache-control']).toContain('no-store');

  const righe = leggiCsv(r.body);
  const colonne = COLONNE_CSV.map(([nome]) => nome);
  expect(righe[0]).toEqual(colonne);
  expect(colonne).toEqual([
    'ragione_sociale',
    'partita_iva',
    'comuni',
    'sedi_attive',
    'stato',
    'piano',
    'iscritta_il',
    'ultimo_accesso',
    'utenti_attivi_7',
    'utenti_attivi_30',
    'operazioni_7',
    'indicatore',
    'fine_prova',
    'stato_commerciale',
    'etichette',
  ]);
  expect(righe).toHaveLength(3);
  expect(righe.map((x) => x[0])).toContain('=HYPERLINK("http://x.example";"clicca")');
  // Nel file ogni cella pericolosa ha l'apostrofo davanti, anche dopo un a capo.
  expect(r.body).toContain(`"'=HYPERLINK(""http`);
  expect(r.body).toContain(`"'\n@Formula`);
  expect(r.body).toContain(`;'+Comune;`);
  expect(r.body).toMatch(/;'-prova [0-9a-f]{8}\r\n/);
  // Nessun identificativo.
  expect(r.body).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);

  expect(await registroDopo(s, da)).toMatchObject([
    {
      azione: 'elenco.esportato',
      attore: 'operatore',
      operatore_id: op.id,
      dettagli: {
        filtri: { ordina: 'nome', stato: 'prova', ricerca: false },
        righe: 2,
        colonne,
        sha256: sha256(r.body),
      },
    },
  ]);
  s.orologio.prossimoCodice();
});

it('ogni esportazione lascia la sua riga; del testo cercato solo che c’era', async () => {
  const da = await ultimoProgressivo(s);
  for (let i = 0; i < 2; i++) {
    const r = await esporta({ cerca: 'CITTA', codice: op.codice() });
    expect(
      leggiCsv(r.body)
        .slice(1)
        .map((x) => x[0]),
    ).toEqual(['Caffè; "Città"']);
    s.orologio.prossimoCodice();
  }
  const righe = await registroDopo(s, da);
  expect(righe.map((r) => r.azione)).toEqual(['elenco.esportato', 'elenco.esportato']);
  expect(righe[0]?.dettagli.filtri).toEqual({ ricerca: true });
  expect(JSON.stringify(righe).toLowerCase()).not.toContain('citta');
});

it('un codice vale una volta; se il registro non si scrive non esce niente', async () => {
  const codice = op.codice();
  await s.admin.unsafe(`alter table crm.registro
    add constraint prova_guasto check (azione <> 'elenco.esportato') not valid`);
  try {
    const r = await esporta({ codice });
    expect(r.statusCode).toBe(500);
    expect(r.body).not.toContain('Caff');
  } finally {
    await s.admin.unsafe('alter table crm.registro drop constraint prova_guasto');
  }
  expect((await esporta({ codice })).statusCode).toBe(200);
  const r = await esporta({ codice });
  expect(r.statusCode).toBe(403);
  expect(r.json()).toMatchObject({ errore: { codice: 'CONFERMA_ERRATA' } });
  s.orologio.prossimoCodice();
});

it('corpo non previsto 400, senza sessione 401; alla quinta conferma sbagliata si esce', async () => {
  const altro = await creaOperatoreAttivato(s);
  const c = await entra(s, altro);
  for (const corpo of [{}, { codice: 'abc' }, { codice: '123456', pagina: 1 }]) {
    expect((await esporta(corpo, c)).statusCode).toBe(400);
  }
  expect((await esporta({ codice: '123456' }, '')).statusCode).toBe(401);
  await s.app.avvisi.finiti();
  const da = await ultimoProgressivo(s);
  const sbagliato = altro.codice() === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) {
    expect((await esporta({ codice: sbagliato }, c)).statusCode).toBe(403);
  }
  expect((await esporta({ codice: altro.codice() }, c)).statusCode).toBe(401);
  const righe = await registroDopo(s, da);
  expect(righe.filter((r) => r.azione === 'profilo.conferma_errata')).toHaveLength(5);
  expect(righe.at(-1)?.dettagli).toEqual({ azione: 'esportazione', sessioneChiusa: true });
});
