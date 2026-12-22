// @vitest-environment jsdom
import { QueryObserver, type InfiniteData } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cambi } from '../i18n/cambi.js';
import { it as testi } from '../i18n/it.js';
import { lavoro } from '../i18n/lavoro.js';
import {
  apri,
  NON_AUTENTICATO,
  novita,
  servizioFinto,
  SESSIONE,
  type ChiamataVista,
  type RispostaFinta,
} from '../test/aiuti.js';
import { elenco, riga } from '../test/aziende.js';
import { OPZIONI } from '../test/cambi.js';
import { elencoPromemoria, LAVORO_VUOTO, nota, note, promemoria } from '../test/lavoro.js';
import { ID, NOME, registro, scheda, utilizzo, voce } from '../test/scheda.js';
import { accendiAggiornamento, ATTESA_MS, RILETTURE_MASSIME } from './aggiornamento.js';
import { queryNote, type PezzoNote } from './lavoro.js';
import { riguarda } from './novita.js';
import { chiaviQuery, creaQueryClient, queryInSospeso, queryScheda } from './query.js';

const t = testi.aggiornamento;
const SCHEDA = `GET /api/aziende/${ID}`;
const NOTE = `GET /api/aziende/${ID}/note`;
const CERCA = 'POST /api/aziende/cerca';
const SEGNALE = `GET /api/novita?dopo=${String(SESSIONE.novita)}`;
const BASE = {
  'GET /api/sessione': { corpo: SESSIONE },
  'GET /api/operatori': { corpo: { operatori: [] } },
  'GET /api/opzioni': { corpo: OPZIONI },
  'GET /api/etichette': { corpo: { etichette: [] } },
  [SCHEDA]: scheda(),
  [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
  ...LAVORO_VUOTO,
};
const automatica = (c: ChiamataVista | undefined) => c?.intestazioni['x-crm-automatica'];
const passa = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const nascosta = (vero: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(vero);
  document.dispatchEvent(new Event('visibilitychange'));
};
/** Una risposta che arriva quando lo decide la prova. */
function lenta(risposta: RispostaFinta) {
  let arriva: () => void = () => undefined;
  const attesa = new Promise<RispostaFinta>((fatto) => {
    arriva = () => {
      fatto(risposta);
    };
  });
  return {
    risposta: () => attesa,
    arriva: () => {
      arriva();
    },
  };
}
const errore = (stato: number, intestazioni: Record<string, string> = {}): RispostaFinta => ({
  stato,
  corpo: { errore: { codice: 'PROVA' } },
  intestazioni,
});

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

describe('il segnale', () => {
  /** Il motore da solo, con la scheda in vista. */
  async function acceso(rotte: Parameters<typeof servizioFinto>[0] = {}) {
    const servizio = servizioFinto({ ...BASE, ...rotte });
    const suSessioneFinita = vi.fn();
    const client = creaQueryClient({ suSessioneFinita });
    client.setQueryData(chiaviQuery.sessione, SESSIONE);
    const smetti = new QueryObserver(client, queryScheda(ID)).subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(100);
    const spegni = accendiAggiornamento({
      client,
      suSessioneFinita,
      senzaSalti: (cambia) => {
        cambia();
      },
      occupato: () => false,
    });
    const segnali = () => servizio.chiamate.filter((c) => c.percorso.startsWith('/api/novita'));
    return { servizio, client, suSessioneFinita, spegni, smetti, segnali };
  }

  it('uno ogni 7 secondi, senza intestazione; se non è cambiato niente non si rilegge', async () => {
    const m = await acceso({
      [SEGNALE]: { corpo: { numero: SESSIONE.novita, tutto: false, parti: [] } },
    });
    await vi.advanceTimersByTimeAsync(ATTESA_MS * 4 + 500);
    expect(m.segnali()).toHaveLength(4);
    expect(m.segnali().map(automatica)).toEqual([undefined, undefined, undefined, undefined]);
    expect(m.servizio.verso(SCHEDA)).toHaveLength(1);
    m.spegni();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.segnali()).toHaveLength(4);
  });

  it('non riparte prima che sia arrivata la risposta di prima', async () => {
    const l = lenta({ corpo: { numero: SESSIONE.novita, tutto: false, parti: [] } });
    const m = await acceso({ [SEGNALE]: l.risposta });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.segnali()).toHaveLength(1);
    l.arriva();
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 100);
    expect(m.segnali()).toHaveLength(2);
    m.spegni();
  });

  it('errori: attese di 7, 14, 28, 56 e poi 60 secondi; riuscito, si torna a 7', async () => {
    const quando: number[] = [];
    const m = await acceso({
      [SEGNALE]: () => {
        quando.push(performance.now());
        return errore(503);
      },
    });
    await vi.advanceTimersByTimeAsync(300_000);
    const attese = quando.slice(1).map((q, n) => Math.round((q - (quando[n] ?? 0)) / 1000));
    expect(attese.slice(0, 5)).toEqual([14, 28, 56, 60, 60]);
    m.servizio.imposta(SEGNALE, {
      corpo: { numero: SESSIONE.novita, tutto: false, parti: [] },
    });
    await vi.advanceTimersByTimeAsync(60_000);
    const prima = m.segnali().length;
    await vi.advanceTimersByTimeAsync(ATTESA_MS * 3);
    expect(m.segnali().length).toBeGreaterThanOrEqual(prima + 2);
    m.spegni();
  });

  it('429: aspetta quanto dice il servizio', async () => {
    const m = await acceso({ [SEGNALE]: errore(429, { 'retry-after': '90' }) });
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 88_000);
    expect(m.segnali()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(m.segnali()).toHaveLength(2);
    m.spegni();
  });

  it('401: si torna all’accesso e non si chiede più niente', async () => {
    const m = await acceso({ [SEGNALE]: NON_AUTENTICATO });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(m.suSessioneFinita).toHaveBeenCalledTimes(1);
    expect(m.segnali()).toHaveLength(1);
  });

  it('scheda del browser nascosta: niente; quando torna, prima il segnale', async () => {
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    nascosta(true);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(m.segnali()).toHaveLength(0);
    const prima = m.servizio.chiamate.length;
    nascosta(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(m.servizio.chiamate.slice(prima).map((c) => c.percorso)).toEqual([
      SEGNALE.slice(4),
      SCHEDA.slice(4),
    ]);
    m.spegni();
  });

  it('un numero più alto dal controllo della sessione non fa saltare dei cambi', async () => {
    const m = await acceso({
      [SEGNALE]: { corpo: { numero: SESSIONE.novita, tutto: false, parti: [] } },
    });
    m.client.setQueryData(chiaviQuery.sessione, { ...SESSIONE, novita: 999 });
    await vi.advanceTimersByTimeAsync(ATTESA_MS * 2);
    expect(m.servizio.verso(SEGNALE).length).toBe(m.segnali().length);
    m.spegni();
  });

  it('la rilettura è dichiarata e i dati non sembrano più freschi', async () => {
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    const letta = m.client.getQueryState(chiaviQuery.scheda(ID))?.dataUpdatedAt;
    m.servizio.imposta(SCHEDA, scheda({ commerciale: { statoCommerciale: 'in_trattativa' } }));
    await vi.advanceTimersByTimeAsync(ATTESA_MS * 3);
    expect(m.servizio.verso(SCHEDA).map(automatica)).toEqual([undefined, '1']);
    const dopo = m.client.getQueryState(queryScheda(ID).queryKey);
    expect(dopo?.data?.commerciale.statoCommerciale).toBe('in_trattativa');
    expect(dopo?.dataUpdatedAt).toBe(letta);
    // Un gesto dopo: richiesta normale, senza intestazione.
    await m.client.refetchQueries({ queryKey: chiaviQuery.scheda(ID) });
    expect(automatica(m.servizio.verso(SCHEDA).at(-1))).toBeUndefined();
    m.spegni();
  });

  it('un gesto mentre la rilettura è in viaggio parte subito, e la rilettura si rifà', async () => {
    const l = lenta(scheda({ commerciale: { statoCommerciale: 'perso' } }));
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    m.servizio.imposta(SCHEDA, l.risposta);
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 100);
    m.servizio.imposta(SCHEDA, scheda({ commerciale: { statoCommerciale: 'in_trattativa' } }));
    await m.client.refetchQueries({ queryKey: chiaviQuery.scheda(ID) });
    expect(m.servizio.verso(SCHEDA).map(automatica)).toEqual([undefined, '1', undefined]);
    l.arriva();
    await vi.advanceTimersByTimeAsync(100);
    const stato = () =>
      m.client.getQueryData(queryScheda(ID).queryKey)?.commerciale.statoCommerciale;
    expect(stato()).toBe('in_trattativa');
    // Il numero non è avanzato: lo stesso segnale, e questa volta la rilettura vale.
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 100);
    expect(m.servizio.verso(SEGNALE)).toHaveLength(2);
    expect(automatica(m.servizio.verso(SCHEDA).at(-1))).toBe('1');
    m.spegni();
  });

  it('4xx di una rilettura: i dati restano, si avvisa e non si ripete', async () => {
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    m.servizio.imposta(SCHEDA, errore(404));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.servizio.verso(SCHEDA)).toHaveLength(2);
    expect(m.client.getQueryState(chiaviQuery.scheda(ID))).toMatchObject({
      status: 'success',
      error: null,
    });
    expect(m.client.getQueryData(queryInSospeso.queryKey)).toHaveLength(1);
    m.spegni();
  });

  it('5xx di una rilettura: il numero resta e l’attesa cresce', async () => {
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    m.servizio.imposta(SCHEDA, errore(500));
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 14_000 + 28_000 + 500);
    expect(m.servizio.verso(SEGNALE)).toHaveLength(3);
    expect(m.client.getQueryState(chiaviQuery.scheda(ID))?.status).toBe('success');
    m.spegni();
  });

  it('una lettura voluta finita in errore resta a chi usa il CRM: nessun giro ripetuto', async () => {
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    m.servizio.imposta(SCHEDA, errore(500));
    await m.client.refetchQueries({ queryKey: chiaviQuery.scheda(ID) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(m.servizio.verso(SEGNALE)).toHaveLength(1);
    expect(m.servizio.verso(SCHEDA).map(automatica)).toEqual([undefined, undefined]);
    m.spegni();
  });

  it('ciò che non si vede si toglie, senza chiederlo; ciò che si vede mai', async () => {
    const m = await acceso(novita());
    m.client.setQueryData(['note', ID], { pages: [], pageParams: [] });
    m.client.setQueryData(chiaviQuery.utilizzo(ID), {});
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 200);
    expect(m.client.getQueryData(['note', ID])).toBeUndefined();
    // L'utilizzo non cambia con i salvataggi degli operatori.
    expect(m.client.getQueryData(chiaviQuery.utilizzo(ID))).toEqual({});
    expect(m.client.getQueryData(chiaviQuery.scheda(ID))).toBeDefined();
    m.spegni();
  });

  it('dopo l’uscita una risposta in viaggio non entra in memoria, nemmeno di un altro', async () => {
    const l = lenta(scheda({ commerciale: { statoCommerciale: 'perso' } }));
    const m = await acceso(novita([{ parte: 'scheda', aziendaId: ID }]));
    m.servizio.imposta(SCHEDA, l.risposta);
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 100);
    // Come all'uscita: si svuota la memoria, e un altro operatore riempie la stessa chiave.
    m.smetti();
    m.client.clear();
    const dellAltro = scheda().corpo;
    m.client.setQueryData(queryScheda(ID).queryKey, dellAltro);
    l.arriva();
    await vi.advanceTimersByTimeAsync(100);
    expect(m.client.getQueryData(queryScheda(ID).queryKey)).toEqual(dellAltro);
    m.spegni();
  });

  it.each([
    [RILETTURE_MASSIME, 1 + RILETTURE_MASSIME, 0],
    [RILETTURE_MASSIME + 1, RILETTURE_MASSIME + 1, 1],
  ])('note in %i pezzi', async (pezzi, letture, avvisi) => {
    const m = await acceso(novita([{ parte: 'note', aziendaId: ID }]));
    const pezzo = (n: number) => ({ note: [nota({ id: `n${String(n)}` })], altre: true });
    const pagine: InfiniteData<PezzoNote, string | undefined> = {
      pages: Array.from({ length: pezzi }, (_, n) => pezzo(n)),
      pageParams: Array.from({ length: pezzi }, (_, n) => (n ? `n${String(n - 1)}` : undefined)),
    };
    m.client.setQueryData(queryNote(ID).queryKey, pagine);
    const smetti = new QueryObserver(m.client, {
      ...(queryNote(ID) as object),
      queryKey: chiaviNote,
    }).subscribe(() => undefined);
    for (let n = 0; n < pezzi; n++) {
      m.servizio.imposta(n ? `${NOTE}?primaDi=n${String(n - 1)}` : NOTE, { corpo: pezzo(n) });
    }
    await vi.advanceTimersByTimeAsync(ATTESA_MS + 500);
    const lette = m.servizio.chiamate.filter((c) => c.percorso.includes('/note'));
    expect(lette).toHaveLength(avvisi === 1 ? 0 : letture - 1);
    expect(lette.every((c) => automatica(c) === '1')).toBe(true);
    expect(m.client.getQueryData(queryInSospeso.queryKey) ?? []).toHaveLength(avvisi);
    smetti();
    m.spegni();
  });
  const chiaviNote = ['note', ID];
});

it('che cosa riguarda chi', () => {
  const ALTRA = '00000000-0000-4000-8000-0000000000ff';
  const con = (
    parte: 'scheda' | 'note' | 'promemoria' | 'etichette',
    aziendaId: string | null,
  ) => ({
    tutto: false,
    parti: [{ parte, aziendaId }],
  });
  const chiavi = {
    elenco: ['aziende', {}, 1, ''],
    scheda: ['scheda', ID],
    note: ['note', ID],
    suoi: ['promemoria', { aziendaId: ID }],
    tutti: ['promemoria', {}],
    etichette: ['etichette'],
    utilizzo: ['utilizzo', ID, '30'],
    registro: ['registro', {}],
    operatori: ['operatori'],
  };
  const chi = (n: Parameters<typeof riguarda>[1]) =>
    Object.entries(chiavi)
      .filter(([, k]) => riguarda(k, n))
      .map(([nome]) => nome);
  expect(chi(con('scheda', ID))).toEqual(['elenco', 'scheda']);
  expect(chi(con('scheda', ALTRA))).toEqual(['elenco']);
  expect(chi(con('note', ID))).toEqual(['note']);
  expect(chi(con('promemoria', ID))).toEqual(['elenco', 'suoi', 'tutti']);
  expect(chi(con('promemoria', ALTRA))).toEqual(['elenco', 'tutti']);
  expect(chi(con('etichette', null))).toEqual(['elenco', 'scheda', 'etichette']);
  expect(chi({ tutto: true, parti: [] })).toEqual([
    'elenco',
    'scheda',
    'note',
    'suoi',
    'tutti',
    'etichette',
  ]);
});

describe('nelle pagine', () => {
  it('la nota dell’altro compare, il testo a metà resta e lo si dice una volta', async () => {
    const servizio = servizioFinto({ ...BASE, ...novita([{ parte: 'note', aziendaId: ID }]) });
    apri(`/aziende/${ID}`);
    const campo = await screen.findByLabelText<HTMLTextAreaElement>(lavoro.note.nuova);
    fireEvent.change(campo, { target: { value: 'A metà' } });
    await screen.findByText(lavoro.note.vuota);
    servizio.imposta(NOTE, note([nota({ testo: 'Scritta dall’altro' })]));
    await passa(ATTESA_MS + 200);
    expect(await screen.findByText('Scritta dall’altro')).toBeTruthy();
    expect(campo.value).toBe('A metà');
    expect(screen.getByText('Aggiornato: note.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: t.aggiorna })).toBeNull();
  });

  it('un salvataggio mio, riletto uguale, non si annuncia', async () => {
    servizioFinto({ ...BASE, ...novita([{ parte: 'note', aziendaId: ID }]) });
    apri(`/aziende/${ID}`);
    await screen.findByText(lavoro.note.vuota);
    await passa(ATTESA_MS + 200);
    expect(screen.queryByText(/^Aggiornato/)).toBeNull();
  });

  it('nota in modifica: si vede quella dell’altro, e quello che scrivo resta', async () => {
    const servizio = servizioFinto({
      ...BASE,
      ...novita([{ parte: 'note', aziendaId: ID }]),
      [NOTE]: note([nota()]),
    });
    apri(`/aziende/${ID}`);
    await screen.findByText('Ha chiamato il titolare.');
    fireEvent.click(screen.getByRole('button', { name: lavoro.comune.modifica }));
    const pannello = within(await screen.findByRole('dialog'));
    const campo = pannello.getByLabelText<HTMLTextAreaElement>(lavoro.note.testo);
    fireEvent.change(campo, { target: { value: 'Il mio testo' } });
    campo.focus();
    servizio.imposta(NOTE, note([nota({ testo: 'Il testo dell’altro', versione: 2 })]));
    await passa(ATTESA_MS + 200);
    expect(await pannello.findByText(lavoro.conflitto.intanto)).toBeTruthy();
    expect(pannello.getByText('Il testo dell’altro')).toBeTruthy();
    expect(campo.value).toBe('Il mio testo');
    expect(document.activeElement).toBe(campo);
    servizio.imposta('PUT /api/note/n1', errore(409));
    fireEvent.click(pannello.getByRole('button', { name: lavoro.comune.salva }));
    await waitFor(() => {
      expect(servizio.verso('PUT /api/note/n1')[0]?.corpo).toMatchObject({ versione: 1 });
    });
  });

  it('cambio di stato aperto: resta com’era, lo dice, e manda il valore dell’apertura', async () => {
    const CAMBIA = `POST /api/aziende/${ID}/stato`;
    const servizio = servizioFinto({
      ...BASE,
      ...novita([{ parte: 'scheda', aziendaId: ID }]),
      [CAMBIA]: { stato: 409, corpo: { errore: { codice: 'CAMBIATO_NEL_FRATTEMPO' } } },
    });
    apri(`/aziende/${ID}`);
    fireEvent.click(await screen.findByRole('button', { name: cambi.cambiaStato }));
    fireEvent.click(await screen.findByRole('radio', { name: /^Sospendi/ }));
    fireEvent.change(screen.getByLabelText(cambi.motivo), {
      target: { value: 'Un motivo abbastanza lungo' },
    });
    servizio.imposta(SCHEDA, scheda({ azienda: { stato: 'disdetto' } }));
    await passa(ATTESA_MS + 200);
    const avviso = cambi.cambiatoIntanto(testi.azienda.stati.disdetto, testi.azienda.piani.pro);
    expect(await screen.findByText(avviso)).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Sospendi/ }).checked).toBe(true);
    expect(screen.getByText(cambi.adesso(testi.azienda.stati.attivo))).toBeTruthy();
    fireEvent.change(screen.getByLabelText(cambi.scriviNome), { target: { value: NOME } });
    fireEvent.change(screen.getByLabelText(cambi.codice), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: cambi.conferma.sospendi }));
    await waitFor(() => {
      expect(servizio.verso(CAMBIA)[0]?.corpo).toMatchObject({
        statoAttuale: 'attivo',
        nuovoStato: 'sospeso',
      });
    });
    // Dopo il rifiuto il pannello rilegge da sé, come gesto: adesso mostra lo stato vero.
    expect(await screen.findByText(cambi.adesso(testi.azienda.stati.disdetto))).toBeTruthy();
    expect(screen.queryByText(avviso)).toBeNull();
  });

  it('elenco: i valori cambiano al loro posto; se cambia l’ordine si chiede', async () => {
    const A = riga({ id: 'a', ragioneSociale: 'Azienda A' });
    const B = riga({ id: 'b', ragioneSociale: 'Azienda B' });
    const servizio = servizioFinto({
      ...BASE,
      ...novita([{ parte: 'scheda', aziendaId: 'b' }]),
      [CERCA]: elenco([A, B]),
    });
    apri('/');
    await screen.findByText('Azienda A');
    servizio.imposta(CERCA, elenco([{ ...B, stato: 'sospeso', operazioni7: 0 }, A]));
    await passa(ATTESA_MS + 200);
    expect(await screen.findByText(t.elenco)).toBeTruthy();
    const nomi = () => screen.getAllByRole('link', { name: /^Azienda/ }).map((x) => x.textContent);
    expect(nomi()).toEqual(['Azienda A', 'Azienda B']);
    expect(screen.getByText(testi.azienda.stati.sospeso)).toBeTruthy();
    const avviso = screen.getByText(t.elenco).parentElement as HTMLElement;
    fireEvent.click(within(avviso).getByRole('button', { name: t.aggiorna }));
    await waitFor(() => {
      expect(nomi()).toEqual(['Azienda B', 'Azienda A']);
    });
    expect(screen.queryByText(t.elenco)).toBeNull();
    expect(servizio.verso(CERCA).map(automatica)).toEqual([undefined, '1', undefined]);
  });

  it('404 automatico sulla scheda: la pagina e il testo a metà restano', async () => {
    const servizio = servizioFinto({ ...BASE, ...novita([{ parte: 'scheda', aziendaId: ID }]) });
    apri(`/aziende/${ID}`);
    const campo = await screen.findByLabelText<HTMLTextAreaElement>(lavoro.note.nuova);
    fireEvent.change(campo, { target: { value: 'A metà' } });
    servizio.imposta(SCHEDA, errore(404));
    await passa(ATTESA_MS + 200);
    expect(await screen.findByText(t.novita)).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>(lavoro.note.nuova).value).toBe('A metà');
  });

  it('registro: non si aggiorna da solo, dice che ci sono righe nuove', async () => {
    const servizio = servizioFinto({
      ...BASE,
      ...novita([{ parte: 'note', aziendaId: ID }]),
      'GET /api/registro': registro([voce(1)]),
    });
    apri('/registro');
    await screen.findByText(testi.registro.quante(1, false));
    await passa(ATTESA_MS + 200);
    const avviso = (await screen.findByText(t.registro)).parentElement as HTMLElement;
    expect(servizio.verso('GET /api/registro')).toHaveLength(1);
    servizio.imposta('GET /api/registro', registro([voce(2), voce(1)]));
    fireEvent.click(within(avviso).getByRole('button', { name: t.aggiorna }));
    await screen.findByText(testi.registro.quante(2, false));
    expect(automatica(servizio.verso('GET /api/registro')[1])).toBeUndefined();
  });

  it('promemoria chiuso dall’altro: sparisce, e il focus va al titolo della sezione', async () => {
    const LEGGI = `GET /api/promemoria?aziendaId=${ID}`;
    const servizio = servizioFinto({
      ...BASE,
      ...novita([{ parte: 'promemoria', aziendaId: ID }]),
      [LEGGI]: elencoPromemoria([promemoria()]),
    });
    apri(`/aziende/${ID}`);
    const nome = lavoro.promemoria.di(lavoro.promemoria.segnaFatto, 'Richiamare il titolare');
    (await screen.findByRole('button', { name: nome })).focus();
    servizio.imposta(LEGGI, elencoPromemoria([]));
    await passa(ATTESA_MS + 200);
    expect(await screen.findByText(lavoro.promemoria.vuotoAzienda)).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(lavoro.promemoria.titolo);
    });
  });
});
