/** F-350: dati commerciali, referenti, note, promemoria ed etichette con il database vero. */
import { randomUUID } from 'node:crypto';
import { aggiungiGiorni, dataLocale } from '@haccp/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disattivaOperatore } from '../comandi/operazioni.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';

let s: ServizioProva;
let carla: OperatoreProva;
let dario: OperatoreProva;
let spento: OperatoreProva;
let ck: string;
let ckDario: string;
const azienda = randomUUID();
const altra = randomUUID();
const sigla = randomUUID().slice(0, 8);
const NESSUNO = randomUUID();
const etichette: string[] = [];

interface Nota {
  id: string;
  testo: string;
  autore: { nome: string };
  modificataIl: string | null;
  modificataDa: { id: string; nome: string } | null;
  versione: number;
}
interface Promemoria {
  id: string;
  titolo: string;
  stato: string;
  scadenza: string;
  completatoDa: { nome: string } | null;
  versione: number;
}
interface Referente {
  id: string;
  nome: string;
  principale: boolean;
  versione: number;
}
interface Vista {
  promemoria: Promemoria[];
  altri: boolean;
  conteggi: { scaduti: number; oggi: number; prossimi: number };
  oggi: string;
}

const chiama = (metodo: string, url: string, corpo?: unknown, cookie = ck) =>
  s.chiedi(metodo, url, { cookie, ...(corpo === undefined ? {} : { corpo }) });
async function bene<T>(metodo: string, url: string, corpo?: unknown, stato = 200, cookie = ck) {
  const r = await chiama(metodo, url, corpo, cookie);
  expect(r.statusCode, `${metodo} ${url} ${r.body}`).toBe(stato);
  return (r.body ? r.json() : null) as T;
}
async function rifiuta(
  metodo: string,
  url: string,
  corpo: unknown,
  stato: number,
  codice?: string,
) {
  const r = await chiama(metodo, url, corpo);
  expect(r.statusCode, `${metodo} ${url} ${JSON.stringify(corpo)} ${r.body}`).toBe(stato);
  if (codice) expect(r.body).toContain(codice);
}
/** Esegue e restituisce le righe di registro lasciate, con la loro azienda. */
async function righeDi(fai: () => Promise<unknown>) {
  const da = await ultimoProgressivo(s);
  await fai();
  const aziende = await s.admin<{ a: string | null }[]>`
    select azienda_id as a from crm.registro where progressivo > ${da} order by progressivo`;
  return (await registroDopo(s, da)).map((r, i) => ({
    azione: r.azione,
    azienda: aziende[i]?.a ?? null,
    dettagli: r.dettagli,
  }));
}
const scheda = (id = azienda) =>
  bene<{ commerciale: unknown; referenti: Referente[] }>('GET', `/api/aziende/${id}`);
const nuovoPromemoria = (dati: Record<string, unknown> = {}) => ({
  titolo: 'Richiamare',
  scadenza: dataLocale(s.orologio()),
  assegnatarioId: carla.id,
  chiave: randomUUID(),
  ...dati,
});

beforeAll(async () => {
  s = await creaServizioProva();
  carla = await creaOperatoreAttivato(s, { nome: 'Carla Prova' });
  dario = await creaOperatoreAttivato(s, { nome: 'Dario Prova' });
  spento = await creaOperatoreAttivato(s, { nome: 'Spento Prova' });
  await disattivaOperatore(s.comando, spento.email);
  ck = await entra(s, carla);
  ckDario = await entra(s, dario);
  await s.admin`insert into tenant (id, ragione_sociale, stato) values
    (${azienda}, ${`Lavoro Uno ${sigla}`}, 'prova'), (${altra}, ${`Lavoro Due ${sigla}`}, 'attivo')`;
});
afterAll(async () => {
  await s.admin`delete from crm.etichetta where id = any(${etichette}::uuid[])`;
  await s.chiudi();
});

describe('dati commerciali', () => {
  const url = `/api/aziende/${azienda}/commerciale`;

  it('cambia solo i campi mandati; nel registro prima e dopo di quelli', async () => {
    const righe = await righeDi(async () => {
      expect(
        await bene('PUT', url, { statoCommerciale: 'contattato', assegnatarioId: dario.id }),
      ).toEqual({
        statoCommerciale: 'contattato',
        fineProva: null,
        assegnatario: { id: dario.id, nome: 'Dario Prova', attivo: true },
      });
      await bene('PUT', url, { fineProva: '2027-01-31' });
      // Uguale a prima: nessuna riga.
      await bene('PUT', url, { fineProva: '2027-01-31', statoCommerciale: 'contattato' });
    });
    expect(righe).toEqual([
      {
        azione: 'azienda.commerciale_modificata',
        azienda,
        dettagli: {
          campi: ['statoCommerciale', 'assegnatarioId'],
          prima: { statoCommerciale: 'nuovo', assegnatarioId: null },
          dopo: { statoCommerciale: 'contattato', assegnatarioId: dario.id },
        },
      },
      {
        azione: 'azienda.commerciale_modificata',
        azienda,
        dettagli: {
          campi: ['fineProva'],
          prima: { fineProva: null },
          dopo: { fineProva: '2027-01-31' },
        },
      },
    ]);
    expect((await scheda()).commerciale).toMatchObject({
      statoCommerciale: 'contattato',
      fineProva: '2027-01-31',
    });
    expect(await bene('PUT', url, { fineProva: null, assegnatarioId: null })).toMatchObject({
      fineProva: null,
      assegnatario: null,
    });
  });

  it('assegnatario non attivo: rifiutato, ma se era già scritto resta', async () => {
    await rifiuta('PUT', url, { assegnatarioId: spento.id }, 409, 'ASSEGNATARIO_NON_ATTIVO');
    await rifiuta('PUT', url, { assegnatarioId: NESSUNO }, 409, 'ASSEGNATARIO_NON_ATTIVO');
    await s.admin`update crm.azienda_scheda set assegnatario_id = ${spento.id}
      where azienda_id = ${azienda}`;
    expect(
      await bene('PUT', url, { statoCommerciale: 'cliente', assegnatarioId: spento.id }),
    ).toMatchObject({ statoCommerciale: 'cliente', assegnatario: { attivo: false } });
  });

  it('ingressi sbagliati 400, azienda inesistente 404', async () => {
    for (const corpo of [
      {},
      { statoCommerciale: 'boh' },
      { statoCommerciale: null },
      { fineProva: '2027-02-30' },
      { fineProva: '' },
      { assegnatarioId: 'x' },
      { statoCommerciale: 'nuovo', altro: 1 },
    ]) {
      await rifiuta('PUT', url, corpo, 400);
    }
    await rifiuta('PUT', `/api/aziende/${NESSUNO}/commerciale`, { fineProva: null }, 404);
    await rifiuta('PUT', '/api/aziende/x/commerciale', { fineProva: null }, 400);
  });
});

describe('referenti', () => {
  const url = `/api/aziende/${azienda}/referenti`;

  it('crea, cambia, elimina; un solo principale; nel registro mai i valori', async () => {
    let uno = { id: '' };
    let due = { id: '' };
    const versioneDi = async (id: string) =>
      (await scheda()).referenti.find((r) => r.id === id)?.versione;
    const righe = await righeDi(async () => {
      uno = await bene('POST', url, { nome: ' Ada Èsempio ', principale: true }, 201);
      expect(uno).toEqual({
        id: uno.id,
        nome: 'Ada Èsempio',
        ruolo: null,
        telefono: null,
        email: null,
        principale: true,
        versione: 1,
      });
      due = await bene(
        'POST',
        url,
        { nome: 'Bice', telefono: '+39 000 111', email: 'bice@example.test', principale: true },
        201,
      );
      // Non è più principale: anche questo è un cambio, e la versione letta prima non vale più.
      const cambio = { ruolo: 'Titolare', nome: 'Ada Èsempio' };
      const suo = `/api/referenti/${uno.id}`;
      await rifiuta('PUT', suo, { ...cambio, versione: 1 }, 409, 'CAMBIATO_NEL_FRATTEMPO');
      expect(await bene('PUT', suo, { ...cambio, versione: 2 })).toMatchObject({
        ruolo: 'Titolare',
        versione: 3,
      });
    });
    expect(righe).toEqual([
      { azione: 'referente.creato', azienda, dettagli: { referente: uno.id } },
      { azione: 'referente.creato', azienda, dettagli: { referente: due.id } },
      {
        azione: 'referente.modificato',
        azienda,
        dettagli: { referente: uno.id, campi: ['ruolo'] },
      },
    ]);
    const principali = async () =>
      (await scheda()).referenti.map((r) => [r.nome, r.principale] as const);
    expect(await principali()).toEqual([
      ['Bice', true],
      ['Ada Èsempio', false],
    ]);
    await bene('PUT', `/api/referenti/${uno.id}`, { principale: true, versione: 3 });
    expect(await versioneDi(uno.id)).toBe(4);
    expect(await versioneDi(due.id)).toBe(2);
    expect(await principali()).toEqual([
      ['Ada Èsempio', true],
      ['Bice', false],
    ]);
    const fine = await righeDi(() =>
      bene('DELETE', `/api/referenti/${uno.id}`, { versione: 4 }, 204),
    );
    expect(fine).toEqual([
      { azione: 'referente.eliminato', azienda, dettagli: { referente: uno.id } },
    ]);
    expect(await principali()).toEqual([['Bice', false]]);
    await rifiuta('PUT', `/api/referenti/${uno.id}`, { nome: 'X', versione: 5 }, 404);
    await rifiuta('DELETE', `/api/referenti/${uno.id}`, { versione: 5 }, 404);
  });

  it('valori sbagliati 400; oltre 50 referenti 409', async () => {
    for (const corpo of [
      { nome: '   ' },
      { nome: 'x'.repeat(201) },
      { nome: 'a\nb' },
      { nome: 'a\u202eb' },
      { nome: 'a\u2066b' },
      { nome: '\u200b' },
      { nome: 'a\ud800' },
      { nome: 'A', telefono: 'chiamare sera' },
      { nome: 'A', telefono: '--' },
      { nome: 'A', email: 'non-email' },
      { nome: 'A', principale: 'si' },
      { ruolo: 'Titolare' },
    ]) {
      await rifiuta('POST', url, corpo, 400);
    }
    await s.admin`insert into crm.referente (azienda_id, nome, creato_da)
      select ${altra}::uuid, 'R' || i, ${carla.id}::uuid from generate_series(1, 50) i`;
    await rifiuta(
      'POST',
      `/api/aziende/${altra}/referenti`,
      { nome: 'Troppo' },
      409,
      'TROPPI_REFERENTI',
    );
  });
});

describe('note', () => {
  const url = `/api/aziende/${azienda}/note`;
  const elenco = (query = '', cookie = ck) =>
    bene<{ note: Nota[]; altre: boolean }>('GET', url + query, undefined, 200, cookie);

  it('la cambiano e la eliminano tutti e due; autore fermo, si vede chi l’ha cambiata (F-356)', async () => {
    const testo = 'Perché no?\nÈ d’accordo: <b>€ 20</b>';
    const nota = await bene<Nota>(
      'POST',
      url,
      { tipo: 'telefonata', testo: `  ${testo}\r\nfine `, chiave: randomUUID() },
      201,
    );
    expect(nota).toMatchObject({
      testo: `${testo}\nfine`,
      autore: { id: carla.id, nome: 'Carla Prova' },
      modificataIl: null,
      modificataDa: null,
      versione: 1,
    });
    const suo = `/api/note/${nota.id}`;
    const righe = await righeDi(async () => {
      const cambio = { tipo: 'demo', testo, versione: 1 };
      const daDario = await bene<Nota>('PUT', suo, cambio, 200, ckDario);
      expect(daDario).toMatchObject({
        testo,
        autore: { id: carla.id, nome: 'Carla Prova' },
        modificataDa: { id: dario.id, nome: 'Dario Prova' },
        versione: 2,
      });
      expect(daDario.modificataIl).not.toBeNull();
      const daCarla = await bene<Nota>('PUT', suo, { tipo: 'altro', testo, versione: 2 });
      expect(daCarla).toMatchObject({ modificataDa: { id: carla.id }, versione: 3 });
    });
    expect(righe).toEqual([
      {
        azione: 'nota.modificata',
        azienda,
        dettagli: { nota: nota.id, campi: ['tipo', 'testo'], autoreId: carla.id },
      },
      {
        azione: 'nota.modificata',
        azienda,
        dettagli: { nota: nota.id, campi: ['tipo'], autoreId: carla.id },
      },
    ]);
    const vista = (await elenco('', ckDario)).note.find((n) => n.id === nota.id);
    expect(vista).toMatchObject({ testo, autore: { nome: 'Carla Prova' }, versione: 3 });
    const via = await righeDi(() => bene('DELETE', suo, { versione: 3 }, 204, ckDario));
    expect(via).toEqual([
      {
        azione: 'nota.eliminata',
        azienda,
        dettagli: { nota: nota.id, tipo: 'altro', autoreId: carla.id },
      },
    ]);
    expect((await elenco()).note.map((n) => n.id)).not.toContain(nota.id);
    await rifiuta('PUT', suo, { tipo: 'altro', testo: 'x', versione: 3 }, 404);
    await rifiuta('DELETE', suo, { versione: 3 }, 404);
  });

  it('stessa chiave: una nota sola; altro contenuto, altra azienda o nota eliminata 409', async () => {
    const corpo = { tipo: 'altro', testo: 'Una volta', chiave: randomUUID() };
    let id = '';
    const righe = await righeDi(async () => {
      id = (await bene<Nota>('POST', url, corpo, 201)).id;
      expect((await bene<Nota>('POST', url, corpo, 200)).id).toBe(id);
    });
    expect(righe).toHaveLength(1);
    await rifiuta('POST', url, { ...corpo, testo: 'Altro' }, 409, 'CHIAVE_GIA_USATA');
    await rifiuta('POST', `/api/aziende/${altra}/note`, corpo, 409, 'CHIAVE_GIA_USATA');
    // La chiave è di chi la usa: un altro operatore può avere la stessa.
    await bene('POST', url, corpo, 201, ckDario);
    await bene('DELETE', `/api/note/${id}`, { versione: 1 }, 204);
    await rifiuta('POST', url, corpo, 409, 'CHIAVE_GIA_USATA');
  });

  it('si scorre 50 per volta, anche da una nota eliminata; non da quella di un’altra azienda', async () => {
    await s.admin`insert into crm.nota (azienda_id, tipo, testo, autore_id, creato_il)
      select ${altra}::uuid, 'altro', 'N' || i, ${carla.id}::uuid,
        '2026-01-01T00:00:00Z'::timestamptz + (i / 2) * interval '1 minute'
      from generate_series(1, 60) i`;
    const base = `/api/aziende/${altra}/note`;
    const prima = await bene<{ note: Nota[]; altre: boolean }>('GET', base);
    expect([prima.note.length, prima.altre]).toEqual([50, true]);
    const ultima = prima.note.at(-1)?.id ?? '';
    await bene('DELETE', `/api/note/${ultima}`, { versione: 1 }, 204);
    const poi = await bene<{ note: Nota[]; altre: boolean }>('GET', `${base}?primaDi=${ultima}`);
    expect([poi.note.length, poi.altre]).toEqual([10, false]);
    expect(new Set([...prima.note, ...poi.note].map((n) => n.id)).size).toBe(60);
    await rifiuta('GET', `${url}?primaDi=${ultima}`, undefined, 400);
    await rifiuta('GET', `${url}?primaDi=${NESSUNO}`, undefined, 400);
  });

  it('ingressi sbagliati 400; azienda inesistente 404', async () => {
    const buona = { tipo: 'altro', testo: 'x', chiave: randomUUID() };
    for (const cambio of [
      { tipo: 'cambio_crm' },
      { testo: ' \n ' },
      { testo: 'x'.repeat(5001) },
      { testo: 'a\u0000b' },
      { chiave: 'corta' },
      { autoreId: dario.id },
    ]) {
      await rifiuta('POST', url, { ...buona, ...cambio }, 400);
    }
    await rifiuta('POST', `/api/aziende/${NESSUNO}/note`, buona, 404);
    await rifiuta('GET', `/api/aziende/${NESSUNO}/note`, undefined, 404);
  });
});

describe('promemoria', () => {
  const url = `/api/aziende/${azienda}/promemoria`;
  const vista = (query = '') => bene<Vista>('GET', `/api/promemoria?aziendaId=${azienda}${query}`);
  const crea = (dati: Record<string, unknown> = {}) =>
    bene<Promemoria>('POST', url, nuovoPromemoria(dati), 201);
  const pulisci = () => s.admin`delete from crm.promemoria where azienda_id = ${azienda}`;

  it('viste e conteggi seguono il giorno di Roma, anche a cavallo di mezzanotte', async () => {
    await pulisci();
    const partenza = s.orologio();
    const oggi = dataLocale(partenza);
    const giorni = { ieri: -1, oggi: 0, domani: 1, sette: 7, otto: 8 };
    for (const [titolo, n] of Object.entries(giorni)) {
      await crea({ titolo, scadenza: aggiungiGiorni(oggi, n) });
    }
    const titoli = async (v: string) =>
      (await vista(`&vista=${v}`)).promemoria.map((p) => p.titolo);
    expect(await titoli('scaduti')).toEqual(['ieri']);
    expect(await titoli('oggi')).toEqual(['oggi']);
    expect(await titoli('prossimi')).toEqual(['domani', 'sette']);
    expect(await titoli('tutti')).toEqual(['ieri', 'oggi', 'domani', 'sette', 'otto']);
    expect(await vista()).toMatchObject({
      conteggi: { scaduti: 1, oggi: 1, prossimi: 2 },
      oggi,
      altri: false,
    });
    expect((await vista(`&assegnatarioId=${dario.id}`)).conteggi.oggi).toBe(0);
    // Un minuto prima e un minuto dopo la mezzanotte di Roma.
    const domani = aggiungiGiorni(oggi, 1);
    let mezzanotte = partenza.getTime();
    while (dataLocale(new Date(mezzanotte)) !== domani) mezzanotte += 60_000;
    try {
      s.orologio.imposta(new Date(mezzanotte - 60_000));
      ck = await entra(s, carla);
      s.orologio.imposta(new Date(mezzanotte - 60_000));
      expect((await vista()).oggi).toBe(oggi);
      s.orologio.imposta(new Date(mezzanotte + 60_000));
      expect(await vista()).toMatchObject({ oggi: domani, conteggi: { scaduti: 2, oggi: 1 } });
    } finally {
      s.orologio.prossimoCodice();
      ck = await entra(s, carla);
      ckDario = await entra(s, dario);
    }
  });

  it('completa con esito: nota collegata sull’azienda; riapre; senza esito si chiude lo stesso', async () => {
    await pulisci();
    const p = await crea();
    let nota: Nota | null = null;
    const righe = await righeDi(async () => {
      const r = await bene<{ promemoria: Promemoria; nota: Nota }>(
        'POST',
        `/api/promemoria/${p.id}/completa`,
        { esito: { tipo: 'telefonata', testo: 'Tutto bene' } },
      );
      nota = r.nota;
      expect(r.promemoria).toMatchObject({
        stato: 'completato',
        completatoDa: { nome: 'Carla Prova' },
      });
    });
    const idNota = (nota as Nota | null)?.id;
    expect(righe).toEqual([
      {
        azione: 'promemoria.completato',
        azienda,
        dettagli: { promemoria: p.id, conEsito: true, nota: idNota },
      },
    ]);
    const [collegata] = await s.admin`
      select n.azienda_id, n.testo from crm.promemoria p join crm.nota n on n.id = p.nota_esito_id
      where p.id = ${p.id}`;
    expect(collegata).toEqual({ azienda_id: azienda, testo: 'Tutto bene' });
    expect((await vista('&vista=fatti')).promemoria.map((x) => x.id)).toEqual([p.id]);

    await rifiuta('POST', `/api/promemoria/${p.id}/completa`, {}, 409, 'PROMEMORIA_CHIUSO');
    await rifiuta(
      'PUT',
      `/api/promemoria/${p.id}`,
      { stato: 'aperto', versione: 2 },
      409,
      'PROMEMORIA_CHIUSO',
    );
    const riaperto = await righeDi(async () => {
      expect(await bene('POST', `/api/promemoria/${p.id}/riapri`, {})).toMatchObject({
        promemoria: { stato: 'aperto', completatoIl: null, completatoDa: null },
      });
    });
    expect(riaperto).toEqual([
      { azione: 'promemoria.riaperto', azienda, dettagli: { promemoria: p.id } },
    ]);
    await rifiuta('POST', `/api/promemoria/${p.id}/riapri`, {}, 409, 'PROMEMORIA_NON_CHIUSO');
    const note = await bene<{ note: Nota[] }>('GET', `/api/aziende/${azienda}/note`);
    expect(note.note.map((n) => n.id)).toContain(idNota);
    expect(await bene('POST', `/api/promemoria/${p.id}/completa`, {})).toMatchObject({
      promemoria: { stato: 'completato' },
      nota: null,
    });
  });

  it('modifica: prima e dopo, mai il titolo; assegnatario attivo; annullato si riapre', async () => {
    const p = await crea({ titolo: 'Segreto' });
    const righe = await righeDi(async () => {
      await bene('PUT', `/api/promemoria/${p.id}`, {
        titolo: 'Riservato',
        scadenza: '2027-03-01',
        assegnatarioId: dario.id,
        versione: 1,
      });
      await bene('PUT', `/api/promemoria/${p.id}`, { scadenza: '2027-03-01', versione: 2 }, 204);
    });
    expect(righe).toEqual([
      {
        azione: 'promemoria.modificato',
        azienda,
        dettagli: {
          promemoria: p.id,
          campi: ['titolo', 'scadenza', 'assegnatarioId'],
          prima: { scadenza: p.scadenza, assegnatarioId: carla.id },
          dopo: { scadenza: '2027-03-01', assegnatarioId: dario.id },
        },
      },
    ]);
    const suo = `/api/promemoria/${p.id}`;
    const aSpento = { assegnatarioId: spento.id, versione: 2 };
    await rifiuta('PUT', suo, aSpento, 409, 'ASSEGNATARIO_NON_ATTIVO');
    const annulla = { stato: 'annullato', versione: 2 };
    expect(await bene('PUT', suo, annulla)).toMatchObject({ stato: 'annullato', versione: 3 });
    // Annullato: si può solo riaprire. Annullarlo di nuovo non cambia niente e non è un errore.
    for (const corpo of [{ titolo: 'Altro' }, { titolo: 'Altro', stato: 'annullato' }]) {
      await rifiuta('PUT', suo, { ...corpo, versione: 3 }, 409, 'PROMEMORIA_CHIUSO');
    }
    expect(await righeDi(() => bene('PUT', suo, annulla, 204))).toEqual([]);
    await rifiuta('POST', `${suo}/completa`, {}, 409, 'PROMEMORIA_CHIUSO');
    await rifiuta('PUT', suo, { stato: 'aperto', versione: 2 }, 409, 'CAMBIATO_NEL_FRATTEMPO');
    expect(await bene('PUT', suo, { stato: 'aperto', versione: 3 })).toMatchObject({
      stato: 'aperto',
      versione: 4,
    });
    await rifiuta('PUT', suo, { stato: 'completato', versione: 4 }, 400);
    await rifiuta('PUT', `/api/promemoria/${NESSUNO}`, { titolo: 'X', versione: 1 }, 404);
  });

  it('stessa chiave: un promemoria solo; ingressi sbagliati 400', async () => {
    const corpo = nuovoPromemoria();
    const p = await bene<Promemoria>('POST', url, corpo, 201);
    expect((await bene<Promemoria>('POST', url, corpo, 200)).id).toBe(p.id);
    for (const cambio of [
      { titolo: 'Altro' },
      { scadenza: '2027-05-05' },
      { assegnatarioId: dario.id },
    ]) {
      await rifiuta('POST', url, { ...corpo, ...cambio }, 409, 'CHIAVE_GIA_USATA');
    }
    await rifiuta('POST', `/api/aziende/${altra}/promemoria`, corpo, 409, 'CHIAVE_GIA_USATA');
    for (const cambio of [{ titolo: '' }, { titolo: 'a\u202ab' }, { scadenza: 'domani' }]) {
      await rifiuta('POST', url, { ...corpo, ...cambio }, 400);
    }
    await rifiuta('POST', url, nuovoPromemoria({ assegnatarioId: spento.id }), 409);
    await rifiuta('GET', '/api/promemoria?vista=ieri', undefined, 400);
  });
});

describe('cambiato nel frattempo (F-356, T-18)', () => {
  const nuovi: Record<string, () => Promise<{ id: string; versione: number }>> = {
    note: () =>
      bene(
        'POST',
        `/api/aziende/${azienda}/note`,
        { tipo: 'altro', testo: 'Prima', chiave: randomUUID() },
        201,
      ),
    referenti: () => bene('POST', `/api/aziende/${azienda}/referenti`, { nome: 'Prima' }, 201),
    promemoria: () =>
      bene('POST', `/api/aziende/${azienda}/promemoria`, nuovoPromemoria({ titolo: 'Prima' }), 201),
  };
  const corpo = (che: string, valore: string) =>
    che === 'note'
      ? { tipo: 'altro', testo: valore }
      : che === 'referenti'
        ? { nome: valore }
        : { titolo: valore };
  const togli = (che: string, url: string, versione: unknown) =>
    che === 'promemoria'
      ? chiama('PUT', url, { stato: 'annullato', versione })
      : chiama('DELETE', url, { versione });

  it.each(Object.keys(nuovi))(
    '%s: chi ha letto prima non copre e non toglie la versione dell’altro',
    async (che) => {
      const nuovo = await nuovi[che]?.();
      expect(nuovo?.versione).toBe(1);
      const url = `/api/${che}/${nuovo?.id ?? ''}`;
      const testoDario = `Numero di Dario ${che}`;
      const daDario = { ...corpo(che, testoDario), versione: 1 };
      await bene('PUT', url, daDario, 200, ckDario);

      const righe = await righeDi(async () => {
        const salva = await chiama('PUT', url, { ...corpo(che, 'Di Carla'), versione: 1 });
        for (const r of [salva, await togli(che, url, 1)]) {
          expect(r.statusCode).toBe(409);
          expect(r.body).toContain('CAMBIATO_NEL_FRATTEMPO');
          expect(r.body).not.toContain(testoDario);
        }
        // Già com'è chiesto: nessun dato in risposta, né con la versione di prima né con quella
        // giusta. Altrimenti, provando i numeri, si rileggerebbe la riga senza traccia (L-39).
        for (const versione of [1, 2, 3]) {
          const ripetuto = await chiama('PUT', url, { ...daDario, versione }, ckDario);
          expect([ripetuto.statusCode, ripetuto.body], String(versione)).toEqual([204, '']);
        }
      });
      expect(righe).toEqual([]);

      // Una terza versione, mai vista, non si copre nemmeno con «Salva lo stesso».
      await bene('PUT', url, { ...corpo(che, 'Terza'), versione: 2 }, 200, ckDario);
      const loStesso = { ...corpo(che, 'Di Carla'), versione: 2 };
      await rifiuta('PUT', url, loStesso, 409, 'CAMBIATO_NEL_FRATTEMPO');
      expect(await bene('PUT', url, { ...loStesso, versione: 3 })).toMatchObject({ versione: 4 });
      expect((await togli(che, url, 4)).statusCode).toBe(che === 'promemoria' ? 200 : 204);
    },
  );

  it.each(Object.keys(nuovi))('%s: versione mancante o sbagliata 400', async (che) => {
    const url = `/api/${che}/${(await nuovi[che]?.())?.id ?? ''}`;
    for (const versione of [undefined, null, 0, -1, 1.5, '1', 2 ** 31]) {
      await rifiuta('PUT', url, { ...corpo(che, 'X'), versione }, 400);
      expect((await togli(che, url, versione)).statusCode, String(versione)).toBe(400);
    }
    // La sola versione non è una modifica.
    await rifiuta('PUT', url, { versione: 1 }, 400);
    await rifiuta('PUT', url, { ...corpo(che, 'X'), versione: 1, forza: true }, 400);
  });

  it('completare e riaprire un promemoria ne aumentano la versione', async () => {
    const p = await nuovi.promemoria?.();
    const url = `/api/promemoria/${p?.id ?? ''}`;
    const versioneDopo = async (azione: string) =>
      (await bene<{ promemoria: Promemoria }>('POST', `${url}/${azione}`, {})).promemoria.versione;
    expect(await versioneDopo('completa')).toBe(2);
    expect(await versioneDopo('riapri')).toBe(3);
  });
});

describe('etichette', () => {
  it('crea, rinomina, assegna, toglie, elimina; doppioni rifiutati', async () => {
    const nome = `Vip ${sigla}`;
    const crea = async (n: string, colore = 'info') => {
      const e = await bene<{ id: string }>('POST', '/api/etichette', { nome: n, colore }, 201);
      etichette.push(e.id);
      return e.id;
    };
    let a = '';
    const nate = await righeDi(async () => {
      a = await crea(nome);
    });
    expect(nate).toEqual([
      { azione: 'etichetta.creata', azienda: null, dettagli: { etichetta: a, colore: 'info' } },
    ]);
    const b = await crea(`Fiera ${sigla}`);
    const doppia = { nome: ` vIP ${sigla} `, colore: 'neutro' };
    await rifiuta('POST', '/api/etichette', doppia, 409, 'ETICHETTA_DOPPIA');
    await rifiuta('PUT', `/api/etichette/${b}`, doppia, 409, 'ETICHETTA_DOPPIA');
    // Il proprio nome, scritto diverso, si può cambiare.
    await bene('PUT', `/api/etichette/${a}`, doppia);

    const url = `/api/aziende/${azienda}/etichette`;
    const righe = await righeDi(async () => {
      await bene('PUT', url, { aggiungi: [a] });
      expect(await bene('PUT', url, { aggiungi: [b], togli: [a] })).toMatchObject({
        etichette: [{ id: b }],
      });
      // Già come chiesto: nessuna riga.
      await bene('PUT', url, { aggiungi: [b], togli: [a] });
    });
    expect(righe.map((r) => [r.azione, r.azienda, r.dettagli])).toEqual([
      ['azienda.etichette_modificate', azienda, { aggiunte: [a], tolte: [] }],
      ['azienda.etichette_modificate', azienda, { aggiunte: [b], tolte: [a] }],
    ]);
    await rifiuta('PUT', url, { aggiungi: [NESSUNO], togli: [b] }, 404);
    for (const corpo of [{}, { aggiungi: [b, b] }, { aggiungi: [b], togli: [b] }]) {
      await rifiuta('PUT', url, corpo, 400);
    }

    const elenco = await bene<{ etichette: { id: string; aziende: number }[] }>(
      'GET',
      '/api/etichette',
    );
    expect(elenco.etichette.find((e) => e.id === b)?.aziende).toBe(1);
    const via = await righeDi(() => bene('DELETE', `/api/etichette/${b}`, {}, 204));
    expect(via[0]?.dettagli).toEqual({ etichetta: b, aziende: 1 });
    expect(await scheda()).toMatchObject({ etichette: [] });
    await rifiuta('DELETE', `/api/etichette/${b}`, {}, 404);
    for (const corpo of [
      { nome: 'X', colore: 'rosso' },
      { nome: 'x'.repeat(41), colore: 'info' },
      { nome: 'a\u2067b', colore: 'info' },
    ]) {
      await rifiuta('POST', '/api/etichette', corpo, 400);
    }
  });

  it('oltre 100 etichette: 409', async () => {
    const messe = await s.admin<{ id: string }[]>`
      insert into crm.etichetta (nome, colore)
      select ${`T${sigla} `} || i, 'neutro' from generate_series(1, 100) i returning id`;
    etichette.push(...messe.map((e) => e.id));
    const url = `/api/aziende/${altra}/etichette`;
    const ids = messe.map((e) => e.id);
    await bene('PUT', url, { aggiungi: ids.slice(0, 20) });
    await rifiuta('PUT', url, { aggiungi: ids.slice(20, 21) }, 409, 'TROPPE_ETICHETTE');
    await bene('PUT', url, { aggiungi: ids.slice(20, 21), togli: ids.slice(0, 1) });
    await rifiuta(
      'POST',
      '/api/etichette',
      { nome: `Oltre ${sigla}`, colore: 'info' },
      409,
      'TROPPE_ETICHETTE',
    );
  });
});

it('se la riga di registro non si scrive, la modifica non resta (S-57)', async () => {
  const conta = async () => {
    const [r] = await s.admin`select
      (select count(*)::int from crm.nota) as note, (select count(*)::int from crm.promemoria) as p,
      (select count(*)::int from crm.referente) as r,
      (select stato_commerciale from crm.azienda_scheda where azienda_id = ${azienda}) as stato`;
    return r;
  };
  const prima = await conta();
  await s.admin.unsafe(`create function crm.prova_blocca() returns trigger language plpgsql as
    $$ begin raise exception 'registro fermo'; end $$`);
  await s.admin.unsafe(`create trigger aaa_prova_blocca before insert on crm.registro
    for each row execute function crm.prova_blocca()`);
  try {
    const prove: [string, string, unknown][] = [
      ['POST', 'note', { tipo: 'altro', testo: 'x', chiave: randomUUID() }],
      ['POST', 'promemoria', nuovoPromemoria()],
      ['POST', 'referenti', { nome: 'Fantasma' }],
      ['PUT', 'commerciale', { statoCommerciale: 'perso' }],
    ];
    for (const [metodo, parte, corpo] of prove) {
      const r = await chiama(metodo, `/api/aziende/${azienda}/${parte}`, corpo);
      expect(r.statusCode, parte).toBeGreaterThanOrEqual(500);
    }
  } finally {
    await s.admin.unsafe('drop trigger aaa_prova_blocca on crm.registro');
    await s.admin.unsafe('drop function crm.prova_blocca()');
  }
  expect(await conta()).toEqual(prima);
});
