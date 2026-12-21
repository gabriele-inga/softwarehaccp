// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { it as testi } from '../../i18n/it.js';
import { apri, controlliBassi, servizioFinto, SESSIONE } from '../../test/aiuti.js';
import { elenco, riga } from '../../test/aziende.js';
import { LAVORO_VUOTO } from '../../test/lavoro.js';
import {
  attivita,
  ID,
  LUNEDI,
  NOME,
  referente,
  riepilogo,
  scheda,
  utilizzo,
} from '../../test/scheda.js';

const t = testi.scheda;
const R = {
  scheda: `GET /api/aziende/${ID}`,
  utilizzo: `GET /api/aziende/${ID}/utilizzo?periodo=30`,
  attivita: `GET /api/aziende/${ID}/attivita`,
};
type Rotte = Parameters<typeof servizioFinto>[0];

const servizio = (rotte: Rotte = {}) =>
  servizioFinto({
    'GET /api/sessione': { corpo: SESSIONE },
    [R.scheda]: scheda(),
    [R.utilizzo]: utilizzo(),
    [R.attivita]: attivita(),
    ...LAVORO_VUOTO,
    ...rotte,
  });

const titolo = (name: string = NOME) => screen.findByRole('heading', { level: 1, name });
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const parte = (nome: string) => within(screen.getByRole('region', { name: nome }));

describe('scheda: prima di chiamare', () => {
  it('dice stato, piano, come sta con il motivo, ultimo accesso e chi chiamare', async () => {
    servizio();
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText('Piano Pro')).toBeTruthy();
    const comeSta = parte(t.prima.comeSta);
    expect(comeSta.getByText('Buono')).toBeTruthy();
    expect(comeSta.getByText('Ultimo accesso ieri, 42 operazioni in 7 giorni')).toBeTruthy();
    expect(comeSta.getByText('ieri')).toBeTruthy();
    expect(comeSta.getByText('3 in 7 giorni, 5 in 30 giorni, su 8')).toBeTruthy();
    const chi = parte(t.prima.chiChiamare);
    expect(chi.getByText('Referente Uno')).toBeTruthy();
    expect(chi.getByRole('link', { name: t.prima.chiama }).getAttribute('href')).toBe(
      'tel:+390550000000',
    );
    expect(chi.getByRole('link', { name: t.prima.scrivi }).getAttribute('href')).toBe(
      'mailto:uno@esempio.invalid',
    );
    expect(screen.getByText(/Numeri calcolati oggi alle 10:00/)).toBeTruthy();
  });

  it('ogni elenco di dati è valido: al massimo un div fra l’elenco e le sue voci', async () => {
    servizio();
    apri(`/aziende/${ID}`);
    await titolo();
    const voci = [...document.querySelectorAll('dt, dd')];
    expect(voci.length).toBeGreaterThan(0);
    const fuori = voci.filter((v) => !v.matches('dl > *, dl > div > *'));
    expect(fuori.map((v) => v.textContent)).toEqual([]);
  });

  it('gli stessi numeri dell’elenco danno le stesse frasi', async () => {
    const a = riga({
      stato: 'prova',
      fineProva: '2026-12-23',
      ultimoAccesso: '2026-12-01',
      indicatore: 'a_rischio',
      indicatoreRegola: 2,
      indicatoreNumeri: { giorniAccesso: 20 },
    });
    const frasi = ['Nessun accesso da 20 giorni', 'Scade tra 2 giorni (23/12/2026)', 'A rischio'];
    servizio({
      'GET /api/etichette': { corpo: { etichette: [] } },
      'POST /api/aziende/cerca': elenco([a]),
      [R.scheda]: scheda({
        azienda: { stato: 'prova' },
        commerciale: { fineProva: a.fineProva },
        riepilogo: riepilogo({
          ultimoAccesso: a.ultimoAccesso,
          indicatore: a.indicatore,
          indicatoreRegola: a.indicatoreRegola,
          indicatoreNumeri: a.indicatoreNumeri,
        }),
      }),
    });
    apri('/');
    const nome = await screen.findByRole('link', { name: NOME });
    const nellaRiga = within(nome.closest('li') as HTMLElement);
    for (const f of frasi) expect(nellaRiga.getByText(f)).toBeTruthy();
    fireEvent.click(nome);
    await titolo();
    for (const f of frasi) expect(screen.getByText(f)).toBeTruthy();
  });

  it('senza telefono valido niente «Chiama»; un’email che aggiunge destinatari resta testo', async () => {
    servizio({
      [R.scheda]: scheda({
        referenti: [
          referente({ telefono: 'in cucina', email: 'a@example.test?bcc=b@example.test' }),
        ],
      }),
    });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText('in cucina')).toBeTruthy();
    expect(screen.getByText('a@example.test?bcc=b@example.test')).toBeTruthy();
    expect(screen.queryByRole('link', { name: t.prima.chiama })).toBeNull();
    expect(screen.queryByRole('link', { name: t.prima.scrivi })).toBeNull();
  });

  it('il nome di chi la segue si vede anche se non è più attivo', async () => {
    servizio({
      [R.scheda]: scheda({
        commerciale: { assegnatario: { id: 'x', nome: 'Operatore Due', attivo: false } },
      }),
    });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText('Operatore Due (non attivo)')).toBeTruthy();
  });

  it('azienda senza niente: frasi chiare, mai «null» o «NaN»', async () => {
    servizio({
      [R.scheda]: scheda({
        azienda: { piva: null, tipologiaAttivita: null, sedi: [] },
        riepilogo: riepilogo({
          ultimoAccesso: null,
          ultimaOperazione: null,
          utentiAttivi7: 0,
          utentiAttivi30: 0,
          utentiTotali: 0,
          spazioByte: 0,
          indicatore: 'a_rischio',
          indicatoreRegola: 1,
          indicatoreNumeri: { giorniIscrizione: 9 },
          passi: { sede: null, invito: null, giro: null, registrazione: null },
        }),
        referenti: [],
      }),
      [R.utilizzo]: utilizzo({
        perModulo: [],
        totale: 0,
        settimane: LUNEDI.map((dal) => ({ dal, operazioni: 0, utentiAttivi: 0 })),
      }),
      [R.attivita]: attivita({ giorni: [] }),
    });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.attivita.mostra);
    for (const frase of [
      t.prima.senzaReferente,
      t.utilizzo.nessunaSettimana,
      t.utilizzo.nessunModulo,
      t.attivita.vuota,
      t.dati.nessunaSede,
      '0 di 4 fatti',
      'Nessun accesso dall’iscrizione, 9 giorni fa',
    ]) {
      expect(await screen.findByText(frase)).toBeTruthy();
    }
    expect(screen.getAllByText('mai')).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/null|NaN|undefined|Infinity/);
  });

  it('azienda nata dopo l’ultimo calcolo: lo dice, e il resto si legge', async () => {
    servizio({ [R.scheda]: scheda({ riepilogo: null }) });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText(t.prima.senzaNumeri)).toBeTruthy();
    expect(parte(t.prima.chiChiamare).getByText('Referente Uno')).toBeTruthy();
    expect(screen.queryByText(t.avvio.titolo)).toBeNull();
  });

  it('disdetta: si legge lo storico e il livello non è valutato', async () => {
    servizio({
      [R.scheda]: scheda({
        azienda: { stato: 'disdetto' },
        riepilogo: riepilogo({ indicatore: null, indicatoreRegola: 0, indicatoreNumeri: {} }),
      }),
    });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText(t.disdetta)).toBeTruthy();
    expect(screen.getByText('Non valutato')).toBeTruthy();
    expect(await screen.findByText('1.234 operazioni in tutto')).toBeTruthy();
  });

  it('dati: sedi archiviate, funzioni diverse dal piano, spazio, altri referenti', async () => {
    servizio({
      [R.scheda]: scheda({
        azienda: {
          eccezioni: { sso: true, report_avanzati: false, funzione_nuova: true },
          sedi: [
            { nome: 'Uno', comune: 'Paese Inventato', provincia: 'XX', archiviata: false },
            { nome: 'Due', comune: null, provincia: null, archiviata: true },
          ],
        },
        referenti: [referente(), referente({ id: 'r2', nome: 'Referente Due', principale: false })],
      }),
    });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText(t.dati.sedi(2))).toBeTruthy();
    expect(screen.getAllByText(t.dati.archiviata)).toHaveLength(1);
    expect(screen.getByText('Comune non indicato')).toBeTruthy();
    // Il programma lo scrive solo alla fine del giro o quando si salta, mai all'inizio.
    expect(screen.getByText('Giro guidato finito o saltato')).toBeTruthy();
    expect(screen.getByText('Accesso unico aziendale (SSO): attivata')).toBeTruthy();
    expect(screen.getByText('Report avanzati: tolta')).toBeTruthy();
    expect(screen.getByText('Altra funzione: attivata')).toBeTruthy();
    // Testing Library legge lo spazio unificatore come uno spazio.
    expect(screen.getByText('1,5 MB')).toBeTruthy();
    expect(screen.getByText('Referente Due')).toBeTruthy();
  });

  it('i nomi con codice dentro restano testo e il titolo del documento non dice il nome', async () => {
    const nome = '<img src=x onerror=alert(1)> & "Figli" d’Òrte';
    servizio({ [R.scheda]: scheda({ azienda: { ragioneSociale: nome } }) });
    apri(`/aziende/${ID}`);
    await titolo(nome);
    expect(document.querySelector('main img')).toBeNull();
    expect(document.title).toBe(`${t.titoloDocumento} · ${testi.nomeCrm}`);
  });

  it('sul telefono pulsanti e collegamenti delle azioni sono alti abbastanza', async () => {
    servizio();
    apri(`/aziende/${ID}`);
    await titolo();
    // I segmenti hanno l'altezza loro, provata in packages/ui.
    const periodi: string[] = Object.values(t.utilizzo.periodi);
    expect(controlliBassi().filter((b) => !periodi.includes(b))).toEqual([]);
    for (const nome of [t.prima.chiama, t.prima.scrivi, t.tornaAiClienti, t.chiHaGuardato]) {
      expect(screen.getByRole('link', { name: nome }).className).toContain('min-h-tocco');
    }
  });
});

describe('scheda: indirizzi sbagliati ed errori', () => {
  it.each(['non-un-id', `${ID}x`, `${ID}${ID}`, '%2E%2E%2Fregistro', '1'])(
    '%s: «non trovata» senza chiedere niente al servizio',
    async (id) => {
      const s = servizio();
      apri(`/aziende/${id}`);
      await titolo(t.nonTrovata.titolo);
      expect(s.chiamate.filter((c) => c.percorso !== '/api/sessione')).toEqual([]);
    },
  );

  it.each([400, 404])('il servizio risponde %i: la stessa pagina', async (stato) => {
    servizio({ [R.scheda]: { stato, corpo: { errore: { codice: 'NON_TROVATO' } } } });
    apri(`/aziende/${ID}`);
    await titolo(t.nonTrovata.titolo);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('errore del servizio: «Riprova» e poi la scheda', async () => {
    const s = servizio({ [R.scheda]: { stato: 503 } });
    apri(`/aziende/${ID}`);
    await screen.findByText(testi.errori.servizio);
    s.imposta(R.scheda, scheda());
    premi(testi.comune.riprova);
    await titolo();
    expect(s.verso(R.scheda)).toHaveLength(2);
  });

  it('se fallisce solo l’utilizzo il resto si legge', async () => {
    servizio({ [R.utilizzo]: { stato: 500 } });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(await screen.findByText(testi.errori.servizio)).toBeTruthy();
    expect(parte(t.prima.chiChiamare).getByText('Referente Uno')).toBeTruthy();
  });
});

describe('scheda: utilizzo', () => {
  it('le 12 settimane in tabella, quella in corso segnata; toccando una barra si legge', async () => {
    servizio();
    apri(`/aziende/${ID}`);
    // La tabella è dentro un riquadro chiuso.
    const tabella = within(await screen.findByRole('table', { hidden: true }));
    const righe = tabella.getAllByRole('row', { hidden: true }).slice(1);
    expect(righe).toHaveLength(12);
    expect(righe[11]?.textContent).toBe('21/12 – 27/12 (in corso)1102');
    const grafico = within(screen.getByTestId('barre-nel-tempo'));
    expect(grafico.getByText('110 operazioni')).toBeTruthy();
    const barre = screen.getByTestId('barre-nel-tempo').querySelectorAll('svg');
    expect(barre).toHaveLength(12);
    fireEvent.pointerEnter(barre[1]?.parentElement as HTMLElement);
    expect(grafico.getByText('10 operazioni')).toBeTruthy();
    // La prima settimana è a zero: nessuna barra finta.
    expect(barre[0]?.querySelector('rect')).toBeNull();
    // CSP: nessuno stile in linea.
    expect(document.querySelectorAll('main [style]')).toHaveLength(0);
  });

  it('il periodo si chiede al servizio; un modulo nuovo è «Altro»', async () => {
    const chiave = `GET /api/aziende/${ID}/utilizzo?periodo=90`;
    const s = servizio({
      [chiave]: utilizzo({ perModulo: [{ modulo: 'modulo_futuro', operazioni: 7 }], totale: 7 }),
    });
    apri(`/aziende/${ID}`);
    await screen.findByText('1.234 operazioni in tutto');
    premi(t.utilizzo.periodi['90']);
    await screen.findByText('7 operazioni in tutto');
    const moduli = within(screen.getByRole('list', { name: t.utilizzo.moduli }));
    expect(moduli.getByText(testi.azienda.moduli.altro)).toBeTruthy();
    expect(s.verso(chiave)).toHaveLength(1);
  });
});

describe('scheda: attività', () => {
  const finestra = (dal: string, al: string) => `${R.attivita}?dal=${dal}&al=${al}`;
  const giorni = () =>
    within(screen.getByRole('list', { name: t.attivita.elenco }))
      .getAllByText(/^\d\d\/\d\d\/\d{4}$/)
      .map((g) => g.textContent);

  it('non si carica finché non la si chiede', async () => {
    const s = servizio();
    apri(`/aziende/${ID}`);
    await screen.findByText('1.234 operazioni in tutto');
    expect(s.verso(R.attivita)).toHaveLength(0);
    premi(t.attivita.mostra);
    await screen.findByText('18/12/2026');
    expect(s.verso(R.attivita)).toHaveLength(1);
  });

  it('va indietro a finestre di 7 giorni senza saltarne né ripeterne, fino alla fine', async () => {
    const uno = (giorno: string) => [
      { giorno, operazioni: 1, voci: [{ modulo: 'pulizie', operazioni: 1 }] },
    ];
    const s = servizio({
      [R.attivita]: attivita({ precedente: '2026-12-14' }),
      [finestra('2026-12-08', '2026-12-14')]: attivita({
        giorni: uno('2026-12-14'),
        precedente: '2026-10-02',
      }),
      [finestra('2026-09-26', '2026-10-02')]: attivita({ giorni: uno('2026-10-02') }),
    });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.attivita.mostra);
    await screen.findByText('18/12/2026');
    premi(t.attivita.precedenti);
    await screen.findByText('14/12/2026');
    premi(t.attivita.precedenti);
    await screen.findByText('02/10/2026');
    expect(giorni()).toEqual(['18/12/2026', '14/12/2026', '02/10/2026']);
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(testi.mostraAltre.fine);
    });
    expect(screen.queryByRole('button', { name: t.attivita.precedenti })).toBeNull();
    expect(s.chiamate.filter((c) => c.percorso.includes('/attivita'))).toHaveLength(3);
  });

  it('ultima settimana vuota ma attività prima: lo dice e si può andare indietro', async () => {
    servizio({ [R.attivita]: attivita({ giorni: [], precedente: '2026-12-01' }) });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.attivita.mostra);
    await screen.findByText('Nessuna operazione dal 15/12/2026 al 21/12/2026.');
    expect(screen.getByRole('button', { name: t.attivita.precedenti })).toBeTruthy();
  });

  it('un pezzo che non arriva non fa perdere i giorni letti, e «Riprova» chiede quello', async () => {
    const chiave = finestra('2026-12-08', '2026-12-14');
    const s = servizio({
      [R.attivita]: attivita({ precedente: '2026-12-14' }),
      [chiave]: { stato: 503 },
    });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.attivita.mostra);
    await screen.findByText('18/12/2026');
    premi(t.attivita.precedenti);
    await screen.findByText(testi.errori.servizio);
    expect(giorni()).toEqual(['18/12/2026']);
    s.imposta(chiave, attivita({ giorni: [], precedente: null }));
    premi(testi.comune.riprova);
    await waitFor(() => {
      expect(screen.queryByText(testi.errori.servizio)).toBeNull();
    });
    expect(s.verso(chiave)).toHaveLength(2);
    expect(s.verso(R.attivita)).toHaveLength(1);
  });

  it('il filtro per modulo riparte dagli ultimi giorni', async () => {
    const s = servizio({ [`${R.attivita}?modulo=pulizie`]: attivita({ giorni: [] }) });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.attivita.mostra);
    await screen.findByText('18/12/2026');
    fireEvent.change(screen.getByRole('combobox', { name: t.attivita.modulo }), {
      target: { value: 'pulizie' },
    });
    await screen.findByText(t.attivita.vuota);
    expect(s.verso(`${R.attivita}?modulo=pulizie`)).toHaveLength(1);
  });
});

describe('scheda: ricalcolo e numeri nuovi', () => {
  it('avvia il calcolo; quando finisce avvisa, e i numeri cambiano solo con «Aggiorna»', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const s = servizio({
      'GET /api/sessione': {
        corpo: { ...SESSIONE, riepilogoCalcolatoIl: '2026-12-21T09:01:00.000Z' },
      },
      'POST /api/riepiloghi/ricalcola': { stato: 202 },
    });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.prima.ricalcola);
    await screen.findByText(t.prima.ricalcoloChiesto);
    expect(s.verso('POST /api/riepiloghi/ricalcola')[0]?.corpo).toEqual({});
    expect(screen.queryByText(t.piuNuovi)).toBeNull();
    // Finisce tre minuti dopo quello di prima: è comunque un calcolo nuovo.
    s.imposta('GET /api/sessione', {
      corpo: { ...SESSIONE, riepilogoCalcolatoIl: '2026-12-21T09:04:00.000Z' },
    });
    s.imposta(
      R.scheda,
      scheda({
        calcolatoIl: '2026-12-21T09:03:00.000Z',
        riepilogo: riepilogo({ utentiTotali: 9 }),
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(61_000));
    await screen.findByText(t.piuNuovi);
    expect(s.verso(R.scheda)).toHaveLength(1);
    premi(t.aggiorna);
    await screen.findByText('3 in 7 giorni, 5 in 30 giorni, su 9');
    expect(screen.queryByText(t.piuNuovi)).toBeNull();
    expect(s.verso(R.utilizzo)).toHaveLength(2);
    const ricalcola = screen.getByRole<HTMLButtonElement>('button', { name: t.prima.ricalcola });
    expect(ricalcola.disabled).toBe(false);
  });

  it('già chiesto da poco: dice quando si può richiedere', async () => {
    servizio({
      'POST /api/riepiloghi/ricalcola': { stato: 429, intestazioni: { 'retry-after': '240' } },
    });
    apri(`/aziende/${ID}`);
    await titolo();
    premi(t.prima.ricalcola);
    await screen.findByText(/^Un calcolo è già stato chiesto da poco.*alle \d\d:\d\d\.$/);
    expect(screen.queryByText(/Troppi tentativi/)).toBeNull();
  });

  it('numeri fermi da ore: avviso', async () => {
    servizio({ [R.scheda]: scheda({ riepilogoVecchio: true }) });
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByText(t.vecchio)).toBeTruthy();
  });
});

describe('scheda: collegamenti', () => {
  it('«Torna ai clienti» ritrova filtri e testo cercato', async () => {
    servizio({
      'GET /api/etichette': { corpo: { etichette: [] } },
      'POST /api/aziende/cerca': elenco(),
    });
    const { router } = apri('/?stato=attivo');
    await screen.findByRole('link', { name: NOME });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'osteria' } });
    premi(testi.clienti.avviaRicerca);
    fireEvent.click(await screen.findByRole('link', { name: NOME }));
    await titolo();
    fireEvent.click(screen.getByRole('link', { name: t.tornaAiClienti }));
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(router.state.location.search).toEqual({ stato: 'attivo' });
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('osteria');
  });

  it('«Chi ha guardato» porta al registro con solo l’id', async () => {
    servizio();
    apri(`/aziende/${ID}`);
    await titolo();
    expect(screen.getByRole('link', { name: t.chiHaGuardato }).getAttribute('href')).toBe(
      `/registro?azienda=${ID}`,
    );
  });
});
