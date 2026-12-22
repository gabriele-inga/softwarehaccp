// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ElencoAziende, RigaAzienda } from '../../api/schemi.js';
import { it as testi } from '../../i18n/it.js';
import {
  apri,
  controlliBassi,
  NON_AUTENTICATO,
  servizioFinto,
  SESSIONE,
  type ChiamataVista,
} from '../../test/aiuti.js';
import { elenco, riga } from '../../test/aziende.js';
import { ID, scheda, utilizzo } from '../../test/scheda.js';

const t = testi.clienti;
const CERCA = 'POST /api/aziende/cerca';
const ESPORTA = 'POST /api/aziende/esporta';
const ETICHETTA = { id: '00000000-0000-4000-8000-0000000000e1', nome: 'VIP', colore: 'info' };

type Rotte = Parameters<typeof servizioFinto>[0];
const servizio = (rotte: Rotte = {}) =>
  servizioFinto({
    'GET /api/sessione': { corpo: SESSIONE },
    'GET /api/etichette': { corpo: { etichette: [ETICHETTA] } },
    [CERCA]: elenco(),
    ...rotte,
  });
const vuota = (campi: Partial<ElencoAziende> = {}) => elenco([], campi);

/** jsdom non ha `matchMedia`: senza, la pagina è quella del telefono. */
function schermoLargo() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const premi = (nome: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const scegli = (campo: string, valore: string) => {
  fireEvent.change(screen.getByRole('combobox', { name: campo }), { target: { value: valore } });
};
const campoRicerca = () => screen.getByRole<HTMLInputElement>('searchbox', { name: t.cerca });
const cerca = (testo: string) => {
  fireEvent.change(campoRicerca(), { target: { value: testo } });
  premi(t.avviaRicerca);
};
const corpi = (s: ReturnType<typeof servizio>) => s.verso(CERCA).map((c) => c.corpo);
const pronto = () => screen.findByText('Trattoria di Prova (esempio)');

describe('elenco dei clienti', () => {
  it('su computer è una tabella con intestazioni, ordine attivo e tutti i valori', async () => {
    schermoLargo();
    servizio({
      [CERCA]: elenco([
        riga({
          stato: 'prova',
          fineProva: '2026-12-24',
          statoCommerciale: 'in_trattativa',
          etichette: [ETICHETTA],
        }),
      ]),
    });
    apri('/');
    const tabella = await screen.findByRole('table', { name: t.elenco });
    expect(
      within(tabella)
        .getAllByRole('columnheader')
        .map((c) => [c.textContent, c.getAttribute('scope'), c.getAttribute('aria-sort')]),
    ).toEqual([
      [t.colonne.azienda, 'col', null],
      [t.colonne.stato, 'col', null],
      [t.colonne.piano, 'col', null],
      [t.colonne.iscrizione, 'col', null],
      [t.colonne.ultimoAccesso, 'col', 'descending'],
      [t.colonne.utenti, 'col', null],
      [t.colonne.utilizzo, 'col', null],
    ]);
    const intestazione = within(tabella).getByRole('rowheader');
    expect(within(intestazione).getAllByRole('link')).toHaveLength(1);
    const testo = tabella.textContent;
    for (const atteso of [
      'Paese Inventato · P.\u00a0IVA\u00a000000000000',
      'VIP',
      'In prova',
      'Scade tra 3 giorni (24/12/2026)',
      'Rapporto: in trattativa',
      'Pro',
      '02/03/2026',
      'oggi',
      '3 in 7 giorni',
      '5 in 30 giorni',
      'Buono',
      'Ultimo accesso oggi, 42 operazioni in 7 giorni',
    ]) {
      expect(testo).toContain(atteso);
    }
    expect(screen.getByText(t.calcolatoOggi('10:00'))).toBeTruthy();
    expect(screen.queryByRole('list', { name: t.elenco })).toBeNull();
  });

  it('sul telefono sono righe, con comandi alti 48 px e gli stessi stati in parole', async () => {
    servizio();
    apri('/');
    const lista = await screen.findByRole('list', { name: t.elenco });
    expect(lista.textContent).toContain('Attivo');
    expect(lista.textContent).toContain('Buono');
    expect(lista.textContent).toContain('Ultimo accesso oggi, 42 operazioni in 7 giorni');
    expect(lista.textContent).not.toContain(t.conAccesso('oggi'));
    expect(screen.queryByRole('table')).toBeNull();
    expect(controlliBassi()).toEqual([]);
    expect(within(lista).getByRole('link').classList.contains('min-h-tocco')).toBe(true);
  });

  it('sul telefono l’ultimo accesso si vede anche quando il motivo non lo dice o è di ieri', async () => {
    const avvio = { indicatoreRegola: 6, indicatoreNumeri: { passi: 2 } };
    servizio({
      [CERCA]: elenco([
        riga({ id: 'a', ultimoAccesso: '2026-12-20', ...avvio }),
        riga({ id: 'b', ultimoAccesso: '2026-12-19', indicatoreNumeri: { giorniAccesso: 1 } }),
      ]),
    });
    apri('/');
    const righe = within(await screen.findByRole('list', { name: t.elenco })).getAllByRole(
      'listitem',
    );
    expect(righe[0]?.textContent).toContain(t.conAccesso('ieri'));
    expect(righe[1]?.textContent).toContain(t.conAccesso(t.giornoFa('19/12/2026', 2)));
  });

  it.each([
    ['computer', 'table'],
    ['telefono', 'list'],
  ])('su %s dice il prossimo promemoria, e «scaduto» a parole', async (schermo, ruolo) => {
    if (schermo === 'computer') schermoLargo();
    servizio({
      [CERCA]: elenco([
        riga({ id: 'a', ragioneSociale: 'Azienda A', prossimoPromemoria: '2026-12-18' }),
        riga({ id: 'b', ragioneSociale: 'Azienda B', prossimoPromemoria: '2026-12-28' }),
        riga({ id: 'c', ragioneSociale: 'Azienda C' }),
      ]),
    });
    apri('/');
    const tutte = within(await screen.findByRole(ruolo, { name: t.elenco }));
    const testoDi = (nome: string) =>
      tutte.getByRole('link', { name: nome }).closest('tr, li')?.textContent;
    expect(testoDi('Azienda A')).toContain('Promemoria scaduto da 3 giorni (18/12/2026)');
    expect(testoDi('Azienda B')).toContain('Promemoria per il 28/12/2026');
    expect(testoDi('Azienda C')).not.toContain('Promemoria');
  });

  it('il titolo con il numero di righe ha un nome: l’annuncio sta fuori dal titolo', async () => {
    servizio();
    apri('/');
    await pronto();
    // Uno `status` dentro il titolo gli toglie il nome in Chromium (P-011).
    const titolo = screen.getByRole('heading', { level: 2, name: t.quante(1) });
    expect(titolo.querySelector('[role]')).toBeNull();
    expect(titolo.parentElement?.getAttribute('role')).toBe('status');
  });

  it('la prima richiesta è una sola e chiede la prima pagina da 50', async () => {
    const s = servizio();
    apri('/');
    await pronto();
    expect(corpi(s)).toEqual([{ pagina: 1, perPagina: 50 }]);
  });

  it('un nome ostile resta testo', async () => {
    const nome = '<img src=x onerror=alert(1)> & "Figli"';
    servizio({ [CERCA]: elenco([riga({ ragioneSociale: nome })]) });
    const { container } = apri('/');
    expect(await screen.findByText(nome)).toBeTruthy();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it('mentre arriva la prima risposta lo dice ai lettori di schermo', async () => {
    servizio();
    const vera = globalThis.fetch;
    vi.stubGlobal('fetch', (u: string, o: RequestInit) =>
      u === '/api/aziende/cerca' ? new Promise(() => undefined) : vera(u, o),
    );
    apri('/');
    await waitFor(() => {
      const elenco = within(screen.getByRole('region', { name: t.elenco }));
      expect(elenco.getByRole('status').textContent).toBe(testi.comune.caricamento);
    });
  });
});

describe('viste, filtri e ordine', () => {
  it('la vista mostra quante sono, va nell’indirizzo e toglie l’ordine scelto', async () => {
    const s = servizio();
    const { router } = apri('/?ordina=nome&direzione=desc&pagina=1');
    await pronto();
    // P-010: il numero è staccato dal nome, altrimenti si legge «Tutte120».
    for (const nome of ['Tutte 120', 'In prova in scadenza 4', 'Da richiamare 7']) {
      expect(screen.getByRole('button', { name: nome })).toBeTruthy();
    }
    premi('In prova in scadenza 4');
    await waitFor(() => {
      expect(corpi(s).at(-1)).toEqual({ vista: 'in_scadenza', pagina: 1, perPagina: 50 });
    });
    expect(router.state.location.search).toEqual({ vista: 'in_scadenza' });
    expect(
      screen.getByRole('button', { name: /^In prova in scadenza/ }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('con i filtri nell’indirizzo il menu dice ancora che si è in Clienti', async () => {
    servizio();
    apri('/?stato=attivo&ordina=nome&direzione=desc');
    await pronto();
    for (const menu of ['barra-laterale', 'barra-inferiore']) {
      const voce = within(screen.getByTestId(menu)).getByRole('link', {
        name: testi.guscio.clienti,
      });
      expect(voce.getAttribute('aria-current'), menu).toBe('page');
    }
  });

  it('nel pannello del telefono un filtro riporta alla prima pagina; il pulsante dice quanti sono', async () => {
    const s = servizio({ [CERCA]: elenco([riga()], { totale: 120 }) });
    const { router } = apri('/?pagina=2');
    await pronto();
    premi(t.filtri);
    scegli(t.filtro.stato, 'prova');
    await waitFor(() => {
      expect(corpi(s).at(-1)).toEqual({ stato: 'prova', pagina: 1, perPagina: 50 });
    });
    expect(router.state.location.search).toEqual({ stato: 'prova' });
    await screen.findByRole('option', { name: ETICHETTA.nome });
    scegli(t.filtro.etichetta, ETICHETTA.id);
    await waitFor(() => {
      expect(corpi(s).at(-1)).toMatchObject({ stato: 'prova', etichetta: ETICHETTA.id });
    });
    const pulsante = screen.getByRole('button', { name: t.filtriAttivi(2) });
    premi(testi.comune.chiudi);
    expect(document.activeElement).toBe(pulsante);
  });

  it('se le etichette non arrivano il filtro non c’è e l’elenco funziona', async () => {
    servizio({ 'GET /api/etichette': { stato: 404, corpo: {} } });
    apri('/');
    await pronto();
    premi(t.filtri);
    expect(screen.getByRole('combobox', { name: t.filtro.stato })).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: t.filtro.etichetta })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('l’intestazione ordina e il secondo clic inverte', async () => {
    schermoLargo();
    const s = servizio();
    apri('/');
    await pronto();
    premi(t.colonne.azienda);
    await waitFor(() => {
      expect(corpi(s).at(-1)).toMatchObject({ ordina: 'nome', direzione: 'asc' });
    });
    premi(t.colonne.azienda);
    await waitFor(() => {
      expect(corpi(s).at(-1)).toMatchObject({ ordina: 'nome', direzione: 'desc' });
    });
    expect(
      screen.getByRole('columnheader', { name: t.colonne.azienda }).getAttribute('aria-sort'),
    ).toBe('descending');
    scegli(t.ordina, 'fine_prova:asc');
    await waitFor(() => {
      expect(corpi(s).at(-1)).toMatchObject({ ordina: 'fine_prova', direzione: 'asc' });
    });
  });
});

describe('ricerca', () => {
  it('parte solo con un gesto e il testo non finisce in indirizzi né archivi', async () => {
    const s = servizio();
    const { router } = apri('/?stato=attivo');
    await pronto();
    fireEvent.change(campoRicerca(), { target: { value: ' Mario Rossi ' } });
    await act(() => new Promise((fatto) => setTimeout(fatto, 600)));
    expect(s.verso(CERCA)).toHaveLength(1);
    fireEvent.submit(screen.getByRole('search'));
    await waitFor(() => {
      expect(corpi(s)).toHaveLength(2);
    });
    expect(corpi(s)[1]).toEqual({
      stato: 'attivo',
      cerca: 'Mario Rossi',
      pagina: 1,
      perPagina: 50,
    });
    const tracce = JSON.stringify([
      router.history.location,
      s.chiamate.map((c) => c.percorso),
      { ...localStorage },
      { ...sessionStorage },
    ]);
    expect(tracce).not.toContain('Mario');
  });

  it('le tabulazioni di un testo incollato diventano spazi: il servizio le rifiuterebbe', async () => {
    const s = servizio();
    apri('/');
    await pronto();
    cerca('\tOsteria\tUno\t');
    await waitFor(() => {
      expect(corpi(s).at(-1)).toMatchObject({ cerca: 'Osteria Uno' });
    });
  });

  it('da pagina 2 la ricerca parte una volta sola, già dalla pagina 1', async () => {
    const s = servizio({ [CERCA]: elenco([riga()], { totale: 120 }) });
    apri('/?pagina=2');
    await pronto();
    cerca('osteria');
    await waitFor(() => {
      expect(corpi(s)).toHaveLength(2);
    });
    await act(() => new Promise((fatto) => setTimeout(fatto, 50)));
    expect(corpi(s).slice(1)).toEqual([{ cerca: 'osteria', pagina: 1, perPagina: 50 }]);
  });

  it('tornando dalla scheda si ritrovano testo e filtri; dopo l’uscita no', async () => {
    const s = servizio({
      'POST /api/uscita': { stato: 204 },
      [`GET /api/aziende/${ID}`]: scheda(),
      [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
    });
    const { router, queryClient } = apri('/?stato=attivo');
    await pronto();
    cerca('osteria');
    await waitFor(() => {
      expect(corpi(s)).toHaveLength(2);
    });
    fireEvent.click(await screen.findByRole('link', { name: 'Trattoria di Prova (esempio)' }));
    await screen.findByRole('heading', { level: 1, name: 'Trattoria di Prova (esempio)' });
    expect(router.state.location.href).toBe('/aziende/00000000-0000-4000-8000-000000000001');
    act(() => {
      router.history.back();
    });
    await pronto();
    expect(campoRicerca().value).toBe('osteria');
    expect(router.state.location.search).toEqual({ stato: 'attivo' });
    fireEvent.click(screen.getAllByRole('button', { name: testi.guscio.esci })[0] as HTMLElement);
    await screen.findByText(testi.accesso.uscito);
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain('osteria');
    expect(queryClient.getQueryData(['testo-cercato'])).toBeUndefined();
    expect(queryClient.getQueryData(['ultimo-elenco'])).toBeUndefined();
  });
});

describe('pagine', () => {
  const conTre = (c: ChiamataVista) => {
    const { pagina } = c.corpo as { pagina: number };
    return elenco(
      pagina <= 3 ? [riga({ ragioneSociale: `Azienda pagina ${String(pagina)}` })] : [],
      {
        totale: 120,
      },
    );
  };

  it('va avanti e porta il focus sul titolo dell’elenco', async () => {
    const s = servizio({ [CERCA]: conTre });
    apri('/');
    await screen.findByText('Azienda pagina 1');
    premi(testi.pagine.vaiSuccessiva);
    await screen.findByText('Azienda pagina 2');
    expect(corpi(s).at(-1)).toEqual({ pagina: 2, perPagina: 50 });
    expect(document.activeElement?.tagName).toBe('H2');
    expect(document.activeElement?.textContent).toBe(t.quantePagina(120, 2, 3));
  });

  it('una pagina oltre l’ultima porta all’ultima che c’è', async () => {
    servizio({ [CERCA]: conTre });
    const { router } = apri('/?pagina=9');
    await screen.findByText('Azienda pagina 3');
    expect(router.state.location.search).toEqual({ pagina: 3 });
  });
});

describe('stati senza righe, vecchi e d’errore', () => {
  it.each([
    ['nessuna azienda', '/', { conteggi: { tutte: 0, inScadenza: 0, daRichiamare: 0 } }, t.vuoto],
    ['vista vuota', '/?vista=da_richiamare', {}, t.vistaVuota.da_richiamare],
    ['nessun risultato', '/?vista=da_richiamare&stato=prova', {}, t.nessunRisultato],
  ])('%s', async (_nome, indirizzo, campi, attesi) => {
    servizio({
      'GET /api/sessione': {
        corpo: { ...SESSIONE, riepilogoCalcolatoIl: '2026-12-21T09:00:30.000Z' },
      },
      [CERCA]: vuota(campi),
    });
    apri(indirizzo);
    expect(await screen.findByRole('heading', { name: attesi.titolo })).toBeTruthy();
    expect(screen.getByText(attesi.testo)).toBeTruthy();
  });

  it('se il calcolo non è mai finito lo dice, senza un’ora inventata', async () => {
    servizio({
      [CERCA]: vuota({
        conteggi: { tutte: 0, inScadenza: 0, daRichiamare: 0 },
        calcolatoIl: null,
        riepilogoVecchio: true,
      }),
    });
    apri('/');
    expect(await screen.findByRole('heading', { name: t.maiCalcolato.titolo })).toBeTruthy();
    expect(screen.queryByText(t.vecchio)).toBeNull();
    expect(screen.queryByText(/calcolati/)).toBeNull();
  });

  it('«Togli i filtri» toglie filtri e testo ma lascia la vista', async () => {
    const s = servizio({
      [CERCA]: (c) => ((c.corpo as { stato?: string }).stato ? vuota() : elenco()),
    });
    const { router } = apri('/?vista=in_scadenza&stato=prova');
    await screen.findByRole('heading', { name: t.nessunRisultato.titolo });
    cerca('zzz');
    await waitFor(() => {
      expect(corpi(s)).toHaveLength(2);
    });
    fireEvent.click(await screen.findByRole('button', { name: t.togliFiltri }));
    await pronto();
    expect(corpi(s).at(-1)).toEqual({ vista: 'in_scadenza', pagina: 1, perPagina: 50 });
    expect(router.state.location.search).toEqual({ vista: 'in_scadenza' });
    expect(campoRicerca().value).toBe('');
  });

  it('numeri vecchi: avviso, elenco utilizzabile', async () => {
    servizio({ [CERCA]: elenco([riga()], { riepilogoVecchio: true }) });
    apri('/');
    await pronto();
    expect(screen.getByText(t.vecchio)).toBeTruthy();
  });

  it('numeri più nuovi: lo dice e si aggiorna solo premendo', async () => {
    const s = servizio({
      'GET /api/sessione': {
        corpo: { ...SESSIONE, riepilogoCalcolatoIl: '2026-12-21T10:00:20.000Z' },
      },
    });
    apri('/');
    await pronto();
    expect(screen.getByText(t.piuNuovi)).toBeTruthy();
    expect(s.verso(CERCA)).toHaveLength(1);
    s.imposta(CERCA, elenco([riga()], { calcolatoIl: '2026-12-21T10:00:00.000Z' }));
    premi(t.aggiorna);
    await waitFor(() => {
      expect(screen.queryByText(t.piuNuovi)).toBeNull();
    });
    expect(s.verso(CERCA)).toHaveLength(2);
  });

  it('errore al primo caricamento: frase, «Riprova», nessun «Caricamento» rimasto', async () => {
    const s = servizio({ [CERCA]: { stato: 503 } });
    apri('/');
    expect((await screen.findByRole('alert')).textContent).toContain(testi.errori.servizio);
    expect(screen.queryByText(testi.comune.caricamento)).toBeNull();
    s.imposta(CERCA, elenco());
    premi(testi.comune.riprova);
    await pronto();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('errore aggiornando: le righe restano', async () => {
    const s = servizio();
    apri('/');
    await pronto();
    s.imposta(CERCA, { stato: 503 });
    premi(t.avviaRicerca);
    await screen.findByRole('alert');
    expect(screen.getByText('Trattoria di Prova (esempio)')).toBeTruthy();
  });

  it('sessione finita: si torna all’accesso', async () => {
    servizio({ [CERCA]: NON_AUTENTICATO });
    apri('/');
    expect(await screen.findByText(testi.accesso.sessioneScaduta)).toBeTruthy();
  });

  it('una risposta fuori dal contratto è un errore, non una pagina rotta', async () => {
    servizio({ [CERCA]: elenco([riga({ stato: 'altro' as RigaAzienda['stato'] })]) });
    apri('/');
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});

describe('esportazione CSV', () => {
  const apriFinestra = async () => {
    await pronto();
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>('button', { name: t.csv.apri }).disabled).toBe(
        false,
      );
    });
    premi(t.csv.apri);
    return screen.findByRole('dialog');
  };
  const invia = (codice: string) => {
    fireEvent.change(screen.getByLabelText(t.csv.codice), { target: { value: codice } });
    premi(t.csv.scarica);
  };

  it('avvisa, chiede il codice, manda i filtri di adesso e scarica il file', async () => {
    const crea = vi.fn(() => 'blob:prova');
    const libera = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crea, revokeObjectURL: libera }));
    const scaricati: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      scaricati.push(this.download);
    });
    const s = servizio({ [ESPORTA]: { corpo: 'Azienda;Stato' } });
    const { queryClient } = apri('/?stato=attivo&pagina=1');
    await pronto();
    cerca('osteria');
    await waitFor(() => {
      expect(corpi(s)).toHaveLength(2);
    });
    const finestra = await apriFinestra();
    expect(within(finestra).getByText(t.csv.avviso)).toBeTruthy();
    invia('12');
    expect(within(finestra).getByText(testi.campi.codiceSeiCifre)).toBeTruthy();
    expect(s.verso(ESPORTA)).toHaveLength(0);
    invia('123456');
    await within(finestra).findByText(t.csv.fatto);
    expect(s.verso(ESPORTA).map((c) => c.corpo)).toEqual([
      { stato: 'attivo', cerca: 'osteria', codice: '123456' },
    ]);
    expect(scaricati).toEqual([t.csv.nomeFile]);
    premi(testi.comune.chiudi);
    expect(libera).toHaveBeenCalledWith('blob:prova');
    // L-18: né il file né il codice restano nella memoria delle modifiche.
    await waitFor(() => {
      expect(queryClient.getMutationCache().getAll()).toEqual([]);
    });
  });

  it('codice sbagliato: errore nella finestra, campo vuoto, sessione riletta', async () => {
    const s = servizio({
      [ESPORTA]: { stato: 403, corpo: { errore: { codice: 'CONFERMA_ERRATA', messaggio: 'x' } } },
    });
    apri('/');
    const finestra = await apriFinestra();
    const prima = s.verso('GET /api/sessione').length;
    invia('123456');
    expect((await within(finestra).findByRole('alert')).textContent).toContain(
      testi.errori.confermaErrata,
    );
    expect(screen.getByLabelText<HTMLInputElement>(t.csv.codice).value).toBe('');
    await waitFor(() => {
      expect(s.verso('GET /api/sessione').length).toBeGreaterThan(prima);
    });
  });

  it('alla quinta conferma sbagliata la sessione è chiusa: si torna all’accesso', async () => {
    const s = servizio({
      [ESPORTA]: { stato: 403, corpo: { errore: { codice: 'CONFERMA_ERRATA', messaggio: 'x' } } },
    });
    apri('/');
    await apriFinestra();
    s.imposta('GET /api/sessione', NON_AUTENTICATO);
    invia('123456');
    expect(await screen.findByText(testi.accesso.sessioneScaduta)).toBeTruthy();
  });

  it('senza aziende non c’è niente da esportare', async () => {
    servizio({ [CERCA]: vuota() });
    apri('/?stato=prova');
    await screen.findByRole('heading', { name: t.nessunRisultato.titolo });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: t.csv.apri }).disabled).toBe(true);
  });
});
