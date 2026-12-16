/**
 * Manuale di autocontrollo (F-210): bozza per tipologia, capitoli composti con i dati del
 * software e le voci «da completare», modifica di un capitolo, generazione del PDF come nuova
 * versione del manuale HACCP e blocco quando una versione attende l'approvazione.
 */
import {
  componiCapitoli,
  FUNZIONALITA,
  testiDiPartenza,
  type DatiManuale,
  type ManualeAutocontrollo,
  type TipologiaAttivita,
} from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const B = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const E = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const U = '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: { id: U, email: 'a@b.it', nome: 'Anna', cognome: null, emailVerificata: true },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'admin',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'admin',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'gestione', approvazione: true }]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
};
const sede = {
  id: S,
  nome: 'Cucina centrale',
  indirizzo: null,
  comune: null,
  provincia: null,
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  giorniIspezione: null,
  archiviata: false,
};

const dati: DatiManuale = {
  impresa: {
    ragioneSociale: 'Trattoria',
    piva: '01234567890',
    codiceFiscale: null,
    sedeLegale: null,
    numeroRea: null,
    cameraCommercio: null,
    pec: null,
    titolare: null,
    sede: { nome: 'Cucina centrale', indirizzo: null, numeroRegistrazione: null, telefono: null },
    scia: null,
  },
  locali: ['Cucina'],
  attrezzature: [],
  organigramma: { responsabili: [], addetti: [] },
  piano: null,
  pulizie: [],
  strumenti: [],
  fornitori: [],
  analisi: [],
  formazione: { addetti: 0, attestati: 0, scaduti: 0, addettiSenzaAttestato: 0 },
  procedure: [],
  registri: { modelli: [], punti: [] },
  riesame: null,
  prodotti: [
    {
      nome: 'Cornetto',
      campi: {
        origineMaterie: null,
        caratteristiche: null,
        trasformazione: null,
        confezionamento: null,
        distribuzione: null,
        criteri: null,
        usoPrevisto: 'Consumo immediato',
        consumatori: null,
      },
      ingredienti: ['Farina'],
      contiene: ['Cereali contenenti glutine'],
      tracce: [],
      completo: true,
      etichetta: null,
      aggiornatoIl: '2026-12-01T10:00:00.000Z',
    },
  ],
};

let stato: ManualeAutocontrollo;
const conBozza = (
  tipologia: TipologiaAttivita,
  testi: Record<string, string>,
  extra: Partial<ManualeAutocontrollo> = {},
): ManualeAutocontrollo => ({
  ...stato,
  bozza: {
    id: B,
    tipologia,
    modelloVersione: '2026-12-12',
    aggiornatoIl: '2026-12-12T10:00:00.000Z',
    aggiornatoDa: 'Anna',
    generatoIl: null,
    generatoDa: null,
  },
  capitoli: componiCapitoli(tipologia, testi, dati),
  dati,
  ...extra,
});

const ANTEPRIMA =
  '<!doctype html><html lang="it"><body><h1>Manuale di autocontrollo</h1><h3>1. Dati dell’impresa</h3></body></html>';

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const corpo =
      init?.body && typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    if (corpo !== undefined) corpi.push({ k, corpo });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/manuale-autocontrollo`]: () => json(stato),
      [`PUT /sedi/${S}/manuale-autocontrollo`]: () => {
        const b = corpo as { tipologia: TipologiaAttivita; capitoli?: Record<string, string> };
        const prima = stato.bozza ? {} : testiDiPartenza(b.tipologia);
        const testi = Object.fromEntries(stato.capitoli.map((c) => [c.chiave, c.testo]));
        stato = conBozza(b.tipologia, { ...prima, ...testi, ...b.capitoli });
        return json(stato);
      },
      [`GET /sedi/${S}/manuale-autocontrollo/anteprima`]: () =>
        new Response(ANTEPRIMA, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
      [`POST /sedi/${S}/manuale-autocontrollo/genera`]: () => {
        stato = { ...stato, ultimaGenerazione: { exportId: E, stato: 'in_coda' } };
        return json({ exportId: E, documentoId: D }, 202);
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  stato = {
    sedeId: S,
    tipologiaAzienda: 'Ristorante',
    bozza: null,
    capitoli: [],
    dati: null,
    manuale: null,
    ultimaGenerazione: null,
    puoGenerare: true,
  };
});

const accessibile = async () => {
  // Il contenuto dell'iframe dell'anteprima (sandbox, origine opaca) non si ispeziona qui.
  const esito = await axe.run(document.documentElement, {
    iframes: false,
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
};

describe('manuale di autocontrollo', () => {
  it('prepara la bozza, mostra cosa manca, salva un capitolo e genera il PDF', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/manuale/autocontrollo`);
    expect(
      await screen.findByText('Questa sede non ha ancora una bozza del manuale di autocontrollo.'),
    ).toBeDefined();
    // La tipologia dell'anagrafica è proposta; è solo un'indicazione di partenza.
    const tipologia = screen.getByLabelText('Tipologia di attività') as HTMLSelectElement;
    expect(tipologia.value).toBe('ristorante');
    expect(screen.getByText(/Non è un elenco di obblighi/)).toBeDefined();
    fireEvent.change(tipologia, { target: { value: 'bar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Prepara la bozza' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PUT /sedi/${S}/manuale-autocontrollo`)?.corpo).toEqual({
        tipologia: 'bar',
      });
    });

    const capitoli = await screen.findByRole('region', { name: 'Capitoli' });
    expect(screen.getByText(/Voci da completare: \d+ in \d+ capitoli\./)).toBeDefined();
    expect(within(capitoli).getByText('1. Dati dell’impresa')).toBeDefined();
    expect(within(capitoli).getByText('Ragione sociale: Trattoria')).toBeDefined();
    expect(within(capitoli).getAllByText('Titolare o legale rappresentante').length).toBe(1);
    // F-270: la frase sulle lacune resta in pagina, il resto della spiegazione è nell'aiuto.
    expect(screen.getByText(/Ciò che manca non viene inventato/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Aiuto: Manuale di autocontrollo' })).toBeDefined();
    await accessibile();

    // Modifica del capitolo "Descrizione dei prodotti".
    const prodotti = within(capitoli).getByText('5. Descrizione dei prodotti').closest('details');
    if (!prodotti) throw new Error('capitolo mancante');
    fireEvent.click(within(prodotti).getByText('5. Descrizione dei prodotti'));
    expect(
      within(prodotti).getByText('Prodotti finiti attivi: 1 · schede compilate: 1'),
    ).toBeDefined();
    expect(within(prodotti).getByText('Prodotti: Cornetto')).toBeDefined();
    fireEvent.change(within(prodotti).getByLabelText('Testo del capitolo'), {
      target: { value: 'Caffetteria, panini e dolci.' },
    });
    fireEvent.click(within(prodotti).getByRole('button', { name: 'Salva il capitolo' }));
    expect(await within(prodotti).findByText('Capitolo salvato.')).toBeDefined();
    expect(corpi.at(-1)).toEqual({
      k: `PUT /sedi/${S}/manuale-autocontrollo`,
      corpo: { tipologia: 'bar', capitoli: { prodotti: 'Caffetteria, panini e dolci.' } },
    });

    // Generazione del PDF: nuova versione del manuale HACCP, in preparazione.
    fireEvent.click(screen.getByRole('button', { name: 'Genera il PDF' }));
    expect(await screen.findByText('PDF in preparazione…')).toBeDefined();
    expect(corpi.some((c) => c.k === `POST /sedi/${S}/manuale-autocontrollo/genera`)).toBe(true);
  });

  it('F-270: dall’indice si arriva al capitolo già aperto', async () => {
    stato = conBozza('ristorante', testiDiPartenza('ristorante'));
    rispondi();
    await apriPagina(`/t/${T}/documenti/manuale/autocontrollo`);
    const indice = await screen.findByRole('navigation', { name: 'In questa pagina' });
    const voce = within(indice).getByRole('link', { name: /^5\. Descrizione dei prodotti/ });
    const ancora = voce.getAttribute('href') ?? '';
    const capitolo = document.getElementById(ancora.slice(1)) as HTMLDetailsElement;
    expect(capitolo.open).toBe(false);
    window.location.hash = ancora;
    await waitFor(() => {
      expect(capitolo.open).toBe(true);
    });
    window.location.hash = '';
  });

  it('con una versione in attesa di approvazione rimanda al manuale e non genera', async () => {
    stato = conBozza('ristorante', testiDiPartenza('ristorante'), {
      manuale: { documentoId: D, versioneInAttesa: 2 },
    });
    rispondi();
    await apriPagina(`/t/${T}/documenti/manuale/autocontrollo`);
    expect(
      await screen.findByText(/La versione 2 del manuale HACCP è in attesa di approvazione/),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Apri il manuale HACCP' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Genera il PDF' })).toBeNull();
  });

  it('anteprima: dialogo a tutto schermo con iframe senza permessi, genera e chiudi', async () => {
    stato = conBozza('ristorante', testiDiPartenza('ristorante'));
    rispondi();
    await apriPagina(`/t/${T}/documenti/manuale/autocontrollo`);
    fireEvent.click(await screen.findByRole('button', { name: 'Anteprima' }));
    const dialogo = await screen.findByRole('dialog', {
      name: 'Anteprima del manuale di autocontrollo',
    });
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    const iframe = await within(dialogo).findByTitle('Contenuto del manuale di autocontrollo');
    expect(iframe.tagName).toBe('IFRAME');
    expect(iframe.getAttribute('sandbox')).toBe('');
    expect(iframe.getAttribute('srcdoc')).toBe(ANTEPRIMA);
    expect(document.activeElement).toBe(within(dialogo).getByRole('button', { name: 'Chiudi' }));
    await accessibile();

    // Esc (o "Chiudi") chiude il dialogo.
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Una modifica non salvata è segnalata: l'anteprima riporta i testi salvati.
    const capitoli = screen.getByRole('region', { name: 'Capitoli' });
    const prodotti = within(capitoli).getByText('5. Descrizione dei prodotti').closest('details');
    if (!prodotti) throw new Error('capitolo mancante');
    fireEvent.click(within(prodotti).getByText('5. Descrizione dei prodotti'));
    fireEvent.change(within(prodotti).getByLabelText('Testo del capitolo'), {
      target: { value: 'Non ancora salvato' },
    });
    expect(await screen.findByText(/hanno modifiche non salvate/)).toBeDefined();

    // "Genera il PDF" dal dialogo: stessa richiesta di prima, poi il dialogo si chiude.
    fireEvent.click(screen.getByRole('button', { name: 'Anteprima' }));
    const d2 = await screen.findByRole('dialog');
    expect(within(d2).getByText(/hanno modifiche non salvate/)).toBeDefined();
    fireEvent.click(within(d2).getByRole('button', { name: 'Genera il PDF' }));
    expect(await screen.findByText('PDF in preparazione…')).toBeDefined();
    expect(corpi.some((c) => c.k === `POST /sedi/${S}/manuale-autocontrollo/genera`)).toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('anteprima con una versione in attesa: "Genera il PDF" disattivato', async () => {
    stato = conBozza('ristorante', testiDiPartenza('ristorante'), {
      manuale: { documentoId: D, versioneInAttesa: 2 },
    });
    rispondi();
    await apriPagina(`/t/${T}/documenti/manuale/autocontrollo`);
    fireEvent.click(await screen.findByRole('button', { name: 'Anteprima' }));
    const dialogo = await screen.findByRole('dialog');
    const genera = within(dialogo).getByRole('button', { name: 'Genera il PDF' });
    expect((genera as HTMLButtonElement).disabled).toBe(true);
    expect(within(dialogo).getByText(/La versione 2 del manuale HACCP/)).toBeDefined();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Chiudi' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
