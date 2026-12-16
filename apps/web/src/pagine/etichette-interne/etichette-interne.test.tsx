/**
 * Etichette interne (F-103): proposta con la durata della ricetta, stampa registrata dal browser,
 * registro della sede, durata per ricetta, accessibilità.
 */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();
const stampa = vi.fn();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  vi.spyOn(window, 'print').mockImplementation(stampa);
  localStorage.clear();
  corpi = [];
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  stampa.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R = '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Giulia',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'dipendente',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
};
const contesto = (livello: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'dipendente',
  sedi: '*',
  permessi: Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione: false }])),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
const sede = {
  id: S,
  nome: 'Cucina',
  indirizzo: null,
  comune: null,
  provincia: null,
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  archiviata: false,
};
const preparazione = {
  id: P,
  sedeId: S,
  nome: 'Ragù',
  ricetta: 'Ragù',
  lottoInterno: '20261211-1',
  preparataIl: '2026-12-11T09:00:00.000Z',
  quantita: null,
  unita: null,
  note: null,
  operatore: 'Giulia',
  numeroIngredienti: 2,
};
const proposta = {
  preparazioneId: P,
  nome: 'Ragù',
  lottoInterno: '20261211-1',
  preparataIl: '2026-12-11T09:00:00.000Z',
  scadenza: '2026-12-14',
  conservazione: 'Da 0 a 4 °C',
  giorni: 3,
  contiene: ['sedano'],
  tracce: [],
  completo: true,
  preparataDa: 'Giulia',
  lottiOrigine: ['CA-12', '20261210-3'],
  abbattimento: null,
  campi: ['conservazione', 'allergeni', 'operatore', 'lottiOrigine', 'abbattimento'],
  abbattimenti: [
    {
      registrazioneId: '9a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
      prodotto: 'Ragù',
      lotto: null,
      inizio: '2026-12-11T10:00',
      fine: '2026-12-11T11:30',
      temperaturaFinale: 3.5,
      esito: 'Completato',
    },
  ],
};
const stampata = {
  ...proposta,
  giorni: undefined,
  abbattimenti: undefined,
  abbattimento: proposta.abbattimenti[0],
  id: '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  sedeId: S,
  copie: 3,
  operatore: 'Giulia',
  stampataIl: '2026-12-11T10:00:00.000Z',
  formato: null,
  ristampaDi: null,
};
// F-145: foglio 2 × 2 su una pagina di 100 × 60 mm.
const formato = {
  id: 'aa0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  nome: 'Foglio prova',
  tipo: 'foglio',
  paginaLarghezzaMm: 100,
  paginaAltezzaMm: 60,
  etichettaLarghezzaMm: 50,
  etichettaAltezzaMm: 30,
  colonne: 2,
  righe: 2,
  margineAltoMm: 0,
  margineSinistroMm: 0,
  spazioColonneMm: 0,
  spazioRigheMm: 0,
  attivo: true,
};
const RISTAMPA = 'ba0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let corpi: unknown[] = [];

function rispondi(livello = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body) corpi.push(JSON.parse(String(init.body)));
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(livello)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/preparazioni`]: () => json({ preparazioni: [preparazione] }),
      [`GET /sedi/${S}/preparazioni/${P}/etichetta-interna`]: () => json(proposta),
      [`POST /sedi/${S}/preparazioni/${P}/etichette-interne`]: () => {
        const c = corpi.at(-1) as { formatoId?: string | null; copie: number };
        return json({ ...stampata, copie: c.copie, formato: c.formatoId ? formato : null }, 201);
      },
      [`POST /sedi/${S}/etichette-interne/${stampata.id}/ristampa`]: () => {
        const c = corpi.at(-1) as { formatoId?: string | null; copie: number };
        return json(
          {
            ...stampata,
            id: RISTAMPA,
            copie: c.copie,
            formato: c.formatoId ? formato : null,
            ristampaDi: stampata.id,
          },
          201,
        );
      },
      'GET /etichette/formati': () => json({ formati: [formato] }),
      'GET /etichette/formati?tutti=true': () => json({ formati: [formato] }),
      'POST /etichette/formati': () =>
        json({ ...formato, id: RISTAMPA, ...(corpi.at(-1) as object), attivo: true }, 201),
      [`GET /sedi/${S}/etichette-interne`]: () =>
        json({
          etichette:
            corpi.length > 0
              ? [
                  {
                    ...stampata,
                    formato: undefined,
                    formatoId: null,
                    registrazioneId: proposta.abbattimenti[0]?.registrazioneId,
                  },
                ]
              : [],
        }),
      'GET /etichette-interne/impostazioni': () => json({ campi: proposta.campi }),
      'PUT /etichette-interne/impostazioni': () => json({ campi: ['allergeni'] }),
      [`GET /ricette/${R}`]: () =>
        json({
          id: R,
          nome: 'Ragù',
          ingredienti: [],
          note: null,
          attiva: true,
          tipo: 'semilavorato',
          resaPercentuale: null,
          pesoPorzioneG: null,
          porzioniPerRicetta: null,
          composizione: [],
          usataIn: [],
        }),
      [`GET /ricette/${R}/durata-interna`]: () =>
        json({ ricettaId: R, giorni: null, conservazione: null }),
      [`PUT /ricette/${R}/durata-interna`]: () =>
        json({ ricettaId: R, giorni: 2, conservazione: 'In frigorifero' }),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

/** F-270: campi e formati stanno nel pannello «Impostazioni dell'etichetta» della barra. */
async function apriImpostazioni() {
  fireEvent.click(await screen.findByRole('button', { name: 'Altre azioni' }));
  fireEvent.click(screen.getByRole('button', { name: 'Impostazioni dell’etichetta' }));
}

describe('etichette interne (F-103)', () => {
  it('propone scadenza e conservazione, registra e stampa le copie', async () => {
    rispondi();
    await apriPagina(`/t/${T}/etichette-interne?preparazione=${P}`);
    expect(await screen.findByText('Nessuna etichetta stampata in questa sede.')).toBeDefined();
    const scadenza = await screen.findByLabelText<HTMLInputElement>('Da consumare entro');
    expect(scadenza.value).toBe('2026-12-14');
    expect(screen.getByLabelText<HTMLInputElement>('Conservazione').value).toBe('Da 0 a 4 °C');
    const anteprima = screen.getByRole('region', { name: 'Anteprima dell’etichetta' });
    expect(anteprima.textContent).toContain('Da consumare entro: 14/12/2026');
    expect(anteprima.textContent).toContain('Sedano');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    expect(anteprima.textContent).toContain('Preparato da: Giulia');
    expect(anteprima.textContent).toContain('Lotti di origine: CA-12, 20261210-3');
    expect(anteprima.textContent).not.toContain('Abbattimento');
    // Riferimento di legge dal file di dati (Reg. 853/2004).
    expect(screen.getByText(/−20 °C|-20 °C/)).toBeDefined();
    fireEvent.change(screen.getByLabelText('Abbattimento o bonifica'), {
      target: { value: proposta.abbattimenti[0]?.registrazioneId },
    });
    expect(anteprima.textContent).toContain(
      'Abbattimento/bonifica: fine 11/12/2026 11:30 · 3,5 °C al cuore · Completato',
    );
    fireEvent.change(screen.getByLabelText('Numero di etichette'), { target: { value: '3' } });
    fireEvent.change(scadenza, { target: { value: '' } });
    expect(anteprima.textContent).toContain('Da consumare entro: ____________');
    fireEvent.click(screen.getByRole('button', { name: 'Registra e stampa' }));
    await waitFor(() => {
      expect(corpi).toEqual([
        {
          copie: 3,
          scadenza: null,
          conservazione: 'Da 0 a 4 °C',
          registrazioneId: proposta.abbattimenti[0]?.registrazioneId,
          formatoId: null,
        },
      ]);
    });
    await screen.findByText(/Registrate 3 etichette/);
    // window.print parte nell’effetto dopo il messaggio: si aspetta la chiamata.
    await waitFor(() => {
      expect(stampa).toHaveBeenCalledTimes(1);
    });
    expect(document.querySelectorAll('[data-foglio-etichette] > div')).toHaveLength(3);
    expect(document.body.classList.contains('print:invisible')).toBe(true);
    // F-145: «Stampa di nuovo» registra una ristampa con le stesse copie e lo stesso formato.
    fireEvent.click(screen.getByRole('button', { name: 'Stampa di nuovo' }));
    await screen.findByText('Ristampa registrata (etichette: 3).');
    expect(corpi.at(-1)).toEqual({ copie: 3, formatoId: null });
    // window.print parte nell’effetto dopo il messaggio: si aspetta la chiamata.
    await waitFor(() => {
      expect(stampa).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText('Lotto interno: 20261211-1 · 3 etichette')).toBeDefined();
  });

  it('F-145: stampa nel formato scelto, saltando i posti già usati', async () => {
    rispondi();
    await apriPagina(`/t/${T}/etichette-interne?preparazione=${P}`);
    const scelta = await screen.findByLabelText<HTMLSelectElement>('Formato di stampa');
    await screen.findByRole('option', { name: 'Foglio prova' });
    fireEvent.change(scelta, { target: { value: formato.id } });
    expect(localStorage.getItem(`haccp:formato-etichette:${T}`)).toBe(formato.id);
    fireEvent.change(screen.getByLabelText('Numero di etichette'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Posti già usati sul primo foglio'), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registra e stampa' }));
    await screen.findByText(/Registrate 4 etichette/);
    expect(corpi.at(-1)).toMatchObject({ copie: 4, formatoId: formato.id });
    // 1 posto libero sul primo foglio, 3 sul secondo.
    const pagine = document.querySelectorAll('[data-formato] > section');
    expect(pagine).toHaveLength(2);
    expect(pagine[0]?.querySelectorAll('[data-etichetta]')).toHaveLength(1);
    expect(pagine[1]?.querySelectorAll('[data-etichetta]')).toHaveLength(3);
    expect(document.querySelector('[data-formato] style')?.textContent).toContain(
      'size: 100mm 60mm',
    );
  });

  it('F-145: ristampa dal registro con copie e formato', async () => {
    rispondi();
    corpi.push({ copie: 3 }); // il registro ha già una stampa
    await apriPagina(`/t/${T}/etichette-interne`);
    fireEvent.click(await screen.findByRole('button', { name: /^Ristampa le etichette di Ragù/ }));
    fireEvent.change(screen.getByLabelText('Etichette da ristampare'), { target: { value: '2' } });
    await screen.findByRole('option', { name: 'Foglio prova' });
    fireEvent.change(screen.getByLabelText('Formato di stampa'), {
      target: { value: formato.id },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Registra la ristampa e stampa' }));
    await screen.findByText('Ristampa registrata (etichette: 2).');
    expect(corpi.at(-1)).toEqual({ copie: 2, formatoId: formato.id });
    // window.print parte nell’effetto dopo il messaggio: si aspetta la chiamata.
    await waitFor(() => {
      expect(stampa).toHaveBeenCalledTimes(1);
    });
    expect(document.querySelectorAll('[data-formato] [data-etichetta]')).toHaveLength(2);
  });

  it('F-145: nuovo formato da un modello, con il controllo delle misure', async () => {
    rispondi();
    await apriPagina(`/t/${T}/etichette-interne`);
    await apriImpostazioni();
    await screen.findByRole('heading', { name: 'Formati di stampa delle etichette' });
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo formato' }));
    fireEvent.change(screen.getByLabelText('Parti da un modello (da adattare)'), {
      target: { value: 'a4_3x8' },
    });
    fireEvent.change(screen.getByLabelText('Colonne'), { target: { value: '5' } });
    expect(
      await screen.findByText('Le colonne non stanno nella larghezza della pagina.'),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Salva il formato' }));
    expect(corpi).toEqual([]);
    fireEvent.change(screen.getByLabelText('Colonne'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Fogli cucina' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva il formato' }));
    await screen.findByText('Formato salvato.');
    expect(corpi.at(-1)).toMatchObject({
      nome: 'Fogli cucina',
      tipo: 'foglio',
      colonne: 3,
      righe: 8,
    });
  });

  it('in sola lettura non si stampa', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/etichette-interne?preparazione=${P}`);
    await screen.findByLabelText('Da consumare entro');
    expect(screen.queryByRole('button', { name: 'Registra e stampa' })).toBeNull();
  });

  it('durata interna per ricetta: vuota di default, salvata', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/ricette/${R}/etichetta-interna`);
    await screen.findByRole('heading', { name: 'Etichetta interna: Ragù' });
    const giorni = await screen.findByLabelText<HTMLInputElement>(
      'Durata interna (giorni dalla preparazione)',
    );
    expect(giorni.value).toBe('');
    fireEvent.change(giorni, { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(
      await screen.findByText('Inserisci un numero intero di giorni da 0 a 3650.'),
    ).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(giorni, { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Conservazione'), {
      target: { value: ' In frigorifero ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi).toEqual([{ giorni: 2, conservazione: 'In frigorifero' }]);
    });
    expect(await screen.findByText('Salvata.')).toBeDefined();
  });

  it('F-144: campi dell’etichetta scelti dall’azienda', async () => {
    rispondi();
    await apriPagina(`/t/${T}/etichette-interne`);
    await apriImpostazioni();
    const gruppo = await screen.findByRole('group', { name: 'Campi dell’etichetta' });
    expect(gruppo).toBeDefined();
    for (const nome of [
      'Modalità di conservazione',
      'Chi ha fatto la preparazione',
      'Lotti di origine',
      'Dati dell’abbattimento o della bonifica',
    ])
      fireEvent.click(screen.getByRole('checkbox', { name: nome }));
    fireEvent.click(screen.getByRole('button', { name: 'Salva i campi' }));
    await waitFor(() => {
      expect(corpi).toEqual([{ campi: ['allergeni'] }]);
    });
    expect(await screen.findByText('Campi salvati.')).toBeDefined();
  });
});
