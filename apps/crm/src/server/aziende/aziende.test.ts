/** F-346: `POST /api/aziende/cerca` con la rotta e il database veri (docs/12-crm.md §2.3, §4). */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  orologioProva,
  registroDopo,
  ultimoProgressivo,
  type ServizioProva,
} from '../prova/aiuti.js';
import type { Conteggi, RigaElenco } from './elenco.js';

/** Mezzanotte e cinque a Roma: in UTC è ancora il 14. */
const ADESSO = new Date('2027-07-14T22:05:00Z');
const OGGI = '2027-07-15';
const fa = (giorni: number): string =>
  new Date(Date.parse(`${OGGI}T12:00:00Z`) - giorni * 86_400_000).toISOString().slice(0, 10);

interface Seme {
  nome: string;
  piva?: string;
  comuni?: string[];
  stato?: string;
  piano?: string;
  iscritta?: number;
  accesso?: number | null;
  indicatore?: string | null;
  regola?: number;
  fineProva?: string;
  commerciale?: string;
}

const SEMI = {
  osteria: {
    nome: "L'Òstería dell’Àncora",
    piva: '00000000017',
    comuni: ["Sant'Esempio", 'Forlì Finta'],
    piano: 'pro',
    accesso: 0,
    commerciale: 'cliente',
  },
  // Lo stesso accento scritto con il segno separato.
  caffe: { nome: 'Caffe\u0300 100%_Vero', accesso: 3 },
  provaOggi: { nome: 'Prova Oggi', stato: 'prova', accesso: 1, fineProva: fa(0) },
  provaFraSette: { nome: 'Prova Fra Sette', stato: 'prova', accesso: 1, fineProva: fa(-7) },
  provaFraOtto: { nome: 'Prova Fra Otto', stato: 'prova', accesso: 1, fineProva: fa(-8) },
  provaScaduta: { nome: 'Prova Scaduta', stato: 'prova', accesso: 1, fineProva: fa(3) },
  // La fine prova resta scritta dopo il passaggio ad attivo: non è «in scadenza».
  attivaExProva: { nome: 'Attiva Ex Prova', accesso: 2, fineProva: fa(1) },
  ferma: { nome: 'Ferma', accesso: 20, iscritta: 90, indicatore: 'a_rischio', regola: 2 },
  mai: { nome: 'Mai Entrata', accesso: null, iscritta: 40, indicatore: 'a_rischio', regola: 1 },
  daSeguire: { nome: 'Da Seguire', accesso: 9, indicatore: 'da_seguire', regola: 4 },
  sospesa: { nome: 'Sospesa', stato: 'sospeso', accesso: 60, indicatore: null, regola: 0 },
} satisfies Record<string, Seme>;
type Chiave = keyof typeof SEMI;
const TUTTE = Object.keys(SEMI) as Chiave[];

interface Risposta {
  aziende: (RigaElenco & { prossimoPromemoria: string | null })[];
  totale: number;
  conteggi: Conteggi;
  oggi: string;
  calcolatoIl: string | null;
  riepilogoVecchio: boolean;
}

let s: ServizioProva;
let cookie: string;
const id = {} as Record<Chiave, string>;
let etichetta: string;
let operatore: string;

const cerca = (corpo: unknown, c = cookie) =>
  s.chiedi('POST', '/api/aziende/cerca', { corpo, cookie: c });
async function trova(corpo: Record<string, unknown> = {}): Promise<Risposta> {
  const r = await cerca(corpo);
  expect(r.statusCode, r.body).toBe(200);
  return r.json<Risposta>();
}
const chiavi = (r: Risposta): (Chiave | undefined)[] =>
  r.aziende.map((a) => TUTTE.find((k) => id[k] === a.id));
const insieme = async (corpo: Record<string, unknown>) => chiavi(await trova(corpo)).sort();

beforeAll(async () => {
  s = await creaServizioProva({ orologio: orologioProva(ADESSO) });
  const op = await creaOperatoreAttivato(s);
  operatore = op.id;
  cookie = await entra(s, op);
  // Il database è condiviso con le altre prove del pacchetto: qui contano solo queste aziende.
  await s.admin`truncate crm.riepilogo_azienda, crm.calcolo`;
  for (const k of TUTTE) {
    const x: Seme = SEMI[k];
    id[k] = randomUUID();
    await s.admin`insert into public.tenant (id, ragione_sociale) values (${id[k]}, ${x.nome})`;
    await s.admin`
      insert into crm.riepilogo_azienda (azienda_id, ragione_sociale, piva, comuni, stato, piano,
        iscritta_il, ultimo_accesso, indicatore, indicatore_regola, indicatore_numeri, calcolato_il)
      values (${id[k]}, ${x.nome}, ${x.piva ?? null}, ${x.comuni ?? []}, ${x.stato ?? 'attivo'},
        ${x.piano ?? 'base'}, ${fa(x.iscritta ?? 50)},
        ${x.accesso == null ? null : fa(x.accesso)},
        ${x.indicatore === undefined ? 'buono' : x.indicatore}, ${x.regola ?? 7},
        ${s.admin.json({ giorniAccesso: 1 })}, ${ADESSO})`;
    if (x.fineProva ?? x.commerciale) {
      await s.admin`
        insert into crm.azienda_scheda (azienda_id, fine_prova, stato_commerciale)
        values (${id[k]}, ${x.fineProva ?? null}, ${x.commerciale ?? 'nuovo'})`;
    }
  }
  const [e] = await s.admin<{ id: string }[]>`
    insert into crm.etichetta (nome, colore) values (${`Prova ${randomUUID().slice(0, 8)}`}, 'blu') returning id`;
  etichetta = e?.id ?? '';
  await s.admin`insert into crm.azienda_etichetta values (${id.osteria}, ${etichetta})`;
}, 120_000);

beforeEach(async () => {
  await s.admin`truncate crm.calcolo`;
  await s.admin`insert into crm.calcolo (iniziato_il, finito_il, esito)
    values (${ADESSO}, ${ADESSO}, 'ok')`;
});

afterAll(async () => {
  await s.admin`truncate crm.riepilogo_azienda, crm.calcolo`;
  await s.chiudi();
});

describe('risposta', () => {
  it('riga completa, giorni senza ora, oggi di Roma, nessun campo in più', async () => {
    const r = await trova({ cerca: 'osteria' });
    expect(Object.keys(r).sort()).toEqual(
      ['aziende', 'calcolatoIl', 'conteggi', 'oggi', 'riepilogoVecchio', 'totale'].sort(),
    );
    expect(r.oggi).toBe(OGGI);
    expect(r.calcolatoIl).toBe(ADESSO.toISOString());
    expect(r.aziende).toEqual([
      {
        id: id.osteria,
        ragioneSociale: SEMI.osteria.nome,
        piva: '00000000017',
        comuni: SEMI.osteria.comuni,
        sediAttive: 0,
        stato: 'attivo',
        piano: 'pro',
        iscrittaIl: fa(50),
        ultimoAccesso: OGGI,
        utentiAttivi7: 0,
        utentiAttivi30: 0,
        operazioni7: 0,
        indicatore: 'buono',
        indicatoreRegola: 7,
        indicatoreNumeri: { giorniAccesso: 1 },
        fineProva: null,
        statoCommerciale: 'cliente',
        etichette: [
          { id: etichetta, nome: expect.stringMatching(/^Prova /) as string, colore: 'blu' },
        ],
        prossimoPromemoria: null,
      },
    ]);
  });

  it('prossimo promemoria: il più vicino tra quelli aperti, solo la data, subito aggiornato (F-357)', async () => {
    const promemoria: [Chiave, string, string][] = [
      ['osteria', fa(-20), 'aperto'],
      ['osteria', fa(-3), 'aperto'],
      ['osteria', fa(5), 'annullato'],
      ['ferma', fa(4), 'aperto'],
      ['ferma', fa(0), 'aperto'],
      ['mai', fa(1), 'annullato'],
    ];
    try {
      for (const [k, scadenza, stato] of promemoria) {
        await s.admin`
          insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da, stato)
          values (${id[k]}, 'Sentinella titolo', ${scadenza}, ${operatore}, ${operatore}, ${stato})`;
      }
      await s.admin`
        insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da, stato,
          completato_il, completato_da)
        values (${id.mai}, 'Sentinella titolo', ${fa(2)}, ${operatore}, ${operatore}, 'completato',
          ${ADESSO}, ${operatore})`;
      const r = await cerca({});
      expect(r.body).not.toContain('Sentinella');
      const di = async (k: Chiave) =>
        (await trova()).aziende.find((a) => a.id === id[k])?.prossimoPromemoria;
      expect(await di('osteria')).toBe(fa(-3));
      expect(await di('ferma')).toBe(fa(4));
      expect(await di('mai')).toBeNull();
      expect(await di('caffe')).toBeNull();
      await s.admin`update crm.promemoria set stato = 'annullato'
        where azienda_id = ${id.ferma} and scadenza = ${fa(4)}`;
      expect(await di('ferma')).toBe(fa(0));
    } finally {
      await s.admin`delete from crm.promemoria where assegnatario_id = ${operatore}`;
    }
  });

  it('senza scheda commerciale vale «nuovo»; i nulli restano nulli', async () => {
    const [a] = (await trova({ cerca: 'mai entrata' })).aziende;
    expect(a).toMatchObject({
      statoCommerciale: 'nuovo',
      piva: null,
      ultimoAccesso: null,
      fineProva: null,
      etichette: [],
    });
  });

  it('i riepiloghi sono vecchi dopo 2 ore, o se mai calcolati; un errore non conta', async () => {
    expect((await trova()).riepilogoVecchio).toBe(false);
    const prima = new Date(ADESSO.getTime() - 2 * 3_600_000);
    await s.admin`update crm.calcolo set iniziato_il = ${prima}`;
    await s.admin`insert into crm.calcolo (iniziato_il, finito_il, esito)
      values (${ADESSO}, ${ADESSO}, 'errore')`;
    expect(await trova()).toMatchObject({
      riepilogoVecchio: true,
      calcolatoIl: prima.toISOString(),
    });
    await s.admin`truncate crm.calcolo`;
    expect(await trova()).toMatchObject({ riepilogoVecchio: true, calcolatoIl: null });
  });
});

describe('ricerca', () => {
  it('ignora maiuscole, accenti e tipo di apostrofo, nei due versi', async () => {
    for (const cercato of [
      'osteria',
      'ÒSTERÍA',
      "l'osteria dell'ancora",
      'L’Òstería dell’Àncora',
      'dell’A\u0300ncora',
      '  osteria  ',
    ]) {
      expect(await insieme({ cerca: cercato }), cercato).toEqual(['osteria']);
    }
    for (const cercato of ['caffè', 'CAFFE', 'caffe\u0300']) {
      expect(await insieme({ cerca: cercato }), cercato).toEqual(['caffe']);
    }
  });

  it('cerca in partita IVA e comuni', async () => {
    expect(await insieme({ cerca: '0000017' })).toEqual(['osteria']);
    expect(await insieme({ cerca: 'sant’esempio' })).toEqual(['osteria']);
    expect(await insieme({ cerca: 'forli' })).toEqual(['osteria']);
  });

  it('%, _ e \\ sono testo; vuota o di soli spazi = nessuna ricerca', async () => {
    expect(await insieme({ cerca: '%' })).toEqual(['caffe']);
    expect(await insieme({ cerca: '_' })).toEqual(['caffe']);
    expect(await insieme({ cerca: '\\' })).toEqual([]);
    expect(await insieme({ cerca: '\u0301' })).toEqual([]);
    expect(await insieme({ cerca: '' })).toHaveLength(TUTTE.length);
    expect(await insieme({ cerca: '   ' })).toHaveLength(TUTTE.length);
  });
});

describe('filtri e viste', () => {
  it('ogni filtro, da solo e insieme', async () => {
    expect(await insieme({ stato: 'sospeso' })).toEqual(['sospesa']);
    expect(await insieme({ piano: 'pro' })).toEqual(['osteria']);
    expect(await insieme({ indicatore: 'da_seguire' })).toEqual(['daSeguire']);
    expect(await insieme({ indicatore: 'non_valutato' })).toEqual(['sospesa']);
    expect(await insieme({ statoCommerciale: 'cliente' })).toEqual(['osteria']);
    expect(await insieme({ statoCommerciale: 'nuovo' })).toHaveLength(TUTTE.length - 1);
    expect(await insieme({ etichetta })).toEqual(['osteria']);
    expect(await insieme({ etichetta: randomUUID() })).toEqual([]);
    expect(await insieme({ stato: 'attivo', indicatore: 'a_rischio' })).toEqual(['ferma', 'mai']);
    expect(await insieme({ cerca: 'osteria', piano: 'base' })).toEqual([]);
  });

  it('in scadenza: solo in prova, entro 7 giorni o già scadute, dalla più vecchia', async () => {
    expect(chiavi(await trova({ vista: 'in_scadenza' }))).toEqual([
      'provaScaduta',
      'provaOggi',
      'provaFraSette',
    ]);
  });

  it('da richiamare: chi non entra da tempo, dal più lontano', async () => {
    expect(chiavi(await trova({ vista: 'da_richiamare' }))).toEqual(['mai', 'ferma']);
  });

  it('i conteggi non cambiano con ricerca e filtri; il totale sì', async () => {
    const conteggi = { tutte: TUTTE.length, inScadenza: 3, daRichiamare: 2 };
    expect(await trova()).toMatchObject({ conteggi, totale: TUTTE.length });
    expect(await trova({ cerca: 'osteria', vista: 'in_scadenza' })).toMatchObject({
      conteggi,
      totale: 0,
    });
  });
});

describe('ordine e pagine', () => {
  const primaEUltima = async (corpo: Record<string, unknown>) => {
    const k = chiavi(await trova(corpo));
    return [k[0], k.at(-1)];
  };

  it('partenza: accesso più recente prima, «mai» in fondo', async () => {
    expect(await primaEUltima({})).toEqual(['osteria', 'mai']);
  });

  it('ogni ordinamento nei due versi', async () => {
    expect(await primaEUltima({ ordina: 'nome' })).toEqual(['attivaExProva', 'sospesa']);
    expect(await primaEUltima({ ordina: 'nome', direzione: 'desc' })).toEqual([
      'sospesa',
      'attivaExProva',
    ]);
    expect((await primaEUltima({ ordina: 'iscrizione' }))[0]).toBe('ferma');
    expect((await primaEUltima({ ordina: 'iscrizione', direzione: 'desc' }))[0]).toBe('mai');
    expect(await primaEUltima({ ordina: 'ultimo_accesso', direzione: 'asc' })).toEqual([
      'mai',
      'osteria',
    ]);
    expect(await primaEUltima({ ordina: 'ultimo_accesso', direzione: 'desc' })).toEqual([
      'osteria',
      'mai',
    ]);
    const indicatori = (await trova({ ordina: 'indicatore' })).aziende.map((a) => a.indicatore);
    expect([...new Set(indicatori)]).toEqual(['a_rischio', 'da_seguire', 'buono', null]);
  });

  it('fine prova: chi non ce l’ha sta in fondo nei due versi', async () => {
    const date = async (direzione: string) =>
      (await trova({ ordina: 'fine_prova', direzione })).aziende.map((a) => a.fineProva);
    const conData = [fa(3), fa(1), fa(0), fa(-7), fa(-8)];
    const vuote = Array<null>(TUTTE.length - conData.length).fill(null);
    expect(await date('asc')).toEqual([...conData, ...vuote]);
    expect(await date('desc')).toEqual([...conData.toReversed(), ...vuote]);
  });

  it('le pagine coprono tutto una volta sola, anche a parità; oltre l’ultima è vuota', async () => {
    const viste: string[] = [];
    for (let pagina = 1; pagina <= 4; pagina++) {
      const r = await trova({ ordina: 'iscrizione', pagina, perPagina: 3 });
      expect(r.totale).toBe(TUTTE.length);
      expect(r.aziende).toHaveLength(pagina === 4 ? 2 : 3);
      viste.push(...r.aziende.map((a) => a.id));
    }
    expect(new Set(viste).size).toBe(TUTTE.length);
    expect(await trova({ pagina: 99 })).toMatchObject({ aziende: [], totale: TUTTE.length });
  });
});

describe('ingressi', () => {
  it('ciò che non è previsto dà 400', async () => {
    for (const corpo of [
      { cerca: 'a'.repeat(101) },
      { cerca: 'a\u0000b' },
      { cerca: 'a\nb' },
      { cerca: 5 },
      { stato: 'altro' },
      { piano: "pro' or 1=1" },
      { indicatore: 'verde' },
      { etichetta: 'x' },
      { vista: 'tutte' },
      { ordina: 'ragione_sociale; drop table crm.nota' },
      { direzione: 'ASC' },
      { pagina: 0 },
      { pagina: 1.5 },
      { pagina: 1e9 },
      { perPagina: 101 },
      { perPagina: '10' },
      { operatoreId: randomUUID() },
      [],
      'null',
    ]) {
      const r = await cerca(corpo);
      expect(r.statusCode, JSON.stringify(corpo)).toBe(400);
    }
  });

  it('testo ostile nella ricerca: nessun risultato, mai un errore', async () => {
    for (const cercato of ["' or 1=1 --", "'; drop table crm.nota; --", '$1', '\ud800', '(((']) {
      expect(await insieme({ cerca: cercato }), cercato).toEqual([]);
    }
  });

  it('senza sessione 401; in GET non si cerca: `cerca` è letto come id e rifiutato', async () => {
    expect((await cerca({}, '')).statusCode).toBe(401);
    expect((await s.chiedi('GET', '/api/aziende/cerca', { cookie })).statusCode).toBe(400);
  });
});

describe('etichette', () => {
  it('GET /api/etichette: id, nome e colore, solo con sessione, una riga nel registro', async () => {
    const da = await ultimoProgressivo(s);
    const r = await s.chiedi('GET', '/api/etichette', { cookie });
    expect(r.statusCode).toBe(200);
    const { etichette } = r.json<{ etichette: Record<string, string>[] }>();
    expect(etichette).toContainEqual({
      id: etichetta,
      nome: expect.stringMatching(/^Prova /) as string,
      colore: 'blu',
      aziende: 1,
    });
    expect((await s.chiedi('GET', '/api/etichette', { cookie })).statusCode).toBe(200);
    expect(await registroDopo(s, da)).toMatchObject([
      { azione: 'etichette.consultate', dettagli: { righe: etichette.length } },
    ]);
    expect((await s.chiedi('GET', '/api/etichette')).statusCode).toBe(401);
  });
});

describe('registro', () => {
  it('scrive filtri e «ricerca sì/no», mai il testo', async () => {
    const da = await ultimoProgressivo(s);
    await trova({ cerca: 'Rossi Sentinella', stato: 'prova', pagina: 2 });
    await trova({ stato: 'disdetto', cerca: '  ' });
    const righe = await registroDopo(s, da);
    expect(righe.map((r) => [r.azione, r.attore, r.esito])).toEqual([
      ['elenco.consultato', 'operatore', 'ok'],
      ['elenco.consultato', 'operatore', 'ok'],
    ]);
    expect(righe[0]?.dettagli).toEqual({
      filtri: { stato: 'prova', ricerca: true },
      pagina: 2,
      righe: 0,
    });
    expect(righe[1]?.dettagli).toEqual({
      filtri: { stato: 'disdetto', ricerca: false },
      pagina: 1,
      righe: 0,
    });
    expect(JSON.stringify(righe).toLowerCase()).not.toContain('sentinella');
  });

  it('la stessa lettura entro 5 minuti non si ripete; un testo diverso sì', async () => {
    const da = await ultimoProgressivo(s);
    const quante = async () => (await registroDopo(s, da)).length;
    await trova({ cerca: 'uno' });
    await trova({ cerca: 'uno' });
    expect(await quante()).toBe(1);
    await trova({ cerca: 'due' });
    expect(await quante()).toBe(2);
    s.orologio.avanza(5 * 60_000);
    await trova({ cerca: 'uno' });
    expect(await quante()).toBe(3);
  });

  it('se la riga non si scrive i dati non escono, nemmeno riprovando subito (L-17)', async () => {
    const da = await ultimoProgressivo(s);
    await s.admin.unsafe(`alter table crm.registro
      add constraint prova_guasto check (azione <> 'elenco.consultato') not valid`);
    try {
      for (let i = 0; i < 2; i++) {
        const r = await cerca({ cerca: 'caffe vero' });
        expect(r.statusCode).toBe(500);
        expect(r.body).not.toContain('aziende');
      }
    } finally {
      await s.admin.unsafe('alter table crm.registro drop constraint prova_guasto');
    }
    await trova({ cerca: 'caffe vero' });
    await trova({ cerca: 'caffe vero' });
    expect(await registroDopo(s, da)).toHaveLength(1);
  });
});
