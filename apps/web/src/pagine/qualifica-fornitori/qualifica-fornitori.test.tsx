/** Qualifica fornitori (F-232): impostazioni senza default, scheda, valutazione motivata. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';
import { motiviFornitoreMancanti, valoriDaStato } from '../compila/modulo-compila.js';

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
const F = 'f1f00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C1 = 'c1c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C2 = 'c2c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const CAT = 'cacacaca-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const D1 = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const N1 = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
  dueFattori: { richiesta: false, attiva: false },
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
const vuota = {
  attiva: false,
  tipiFornitore: [],
  conRiserva: true,
  azioneRicevimento: 'avviso',
  sogliaNcRiesame: null,
  rivalutazioneIntervallo: null,
  preavvisoRivalutazioneGiorni: null,
};
const criterio = (id: string, nome: string, extra: object = {}) => ({
  id,
  nome,
  descrizione: null,
  tipoRisposta: 'si_no',
  punteggioMax: null,
  categoriaDocumento: null,
  obbligatorio: false,
  tipiFornitore: [],
  fonte: null,
  esempio: false,
  attivo: true,
  ordine: 0,
  ...extra,
});
const fornitore = {
  id: F,
  ragioneSociale: 'Latteria Alpi',
  partitaIva: null,
  categorie: [],
  contatti: { referente: null, telefono: '0461 000000', email: null },
  note: null,
  attivo: true,
  tipo: 'Produttore',
  indirizzo: 'Via dei Prati 3',
  stabilimento: null,
  numeroRegistrazione: null,
  numeroRiconoscimento: 'IT 01 CE',
  numeroVerificatoIl: '2026-12-01',
  numeroVerificatoDove: 'Ministero',
  origineAnimale: true,
  trasporto: 'vettore',
  temperaturaControllata: true,
  acquistoOccasionale: false,
  statoQualifica: 'qualificato_con_riserva',
  prossimaRivalutazioneIl: null,
};
const scheda = {
  fornitoreId: F,
  configurazione: { ...vuota, attiva: true, tipiFornitore: ['Produttore'] },
  stato: 'qualificato_con_riserva',
  statoIl: '2026-12-01T10:00:00.000Z',
  prossimaRivalutazioneIl: '2027-06-01',
  criteri: [
    criterio(C1, 'Numero verificato', { obbligatorio: true }),
    criterio(C2, 'Scheda tecnica', {
      tipoRisposta: 'documento',
      categoriaDocumento: { id: CAT, nome: 'Schede tecniche' },
    }),
  ],
  documentiRichiesti: [
    {
      criterioId: C2,
      nome: 'Scheda tecnica',
      obbligatorio: false,
      categoria: { id: CAT, nome: 'Schede tecniche' },
      stato: 'scaduto',
    },
  ],
  documenti: [
    {
      id: D1,
      titolo: 'Scheda mozzarella',
      categoria: { id: CAT, nome: 'Schede tecniche' },
      scadenza: '2026-01-01',
      statoScadenza: 'scaduto',
    },
  ],
  valutazioni: [
    {
      id: V1,
      statoPrecedente: 'da_valutare',
      stato: 'qualificato_con_riserva',
      motivazione: 'Manca la scheda aggiornata',
      esiti: [
        {
          criterioId: C1,
          nome: 'Numero verificato',
          tipoRisposta: 'si_no',
          punteggioMax: null,
          obbligatorio: true,
          valore: 'si',
          nota: null,
        },
      ],
      ncPeriodo: 0,
      prossimaRivalutazioneIl: '2027-06-01',
      valutatoDa: 'Anna',
      valutatoIl: '2026-12-01T10:00:00.000Z',
    },
  ],
  nc: [
    {
      id: N1,
      codice: 'NC-2026-001',
      titolo: 'Imballo danneggiato',
      stato: 'aperta',
      sedeId: S,
      rilevataIl: '2026-12-05T10:00:00.000Z',
    },
  ],
  ncDallUltimaValutazione: 1,
  riesameConsigliato: true,
  modificabile: true,
};

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /categorie-documento': () =>
        json({
          categorie: [
            {
              id: CAT,
              nome: 'Schede tecniche',
              richiedeApprovazione: false,
              preavvisoScadenzaGiorni: null,
              visibileDipendenti: false,
              attiva: true,
            },
          ],
        }),
      'GET /qualifica-fornitori': () => json({ configurazione: vuota, criteri: [] }),
      'PATCH /qualifica-fornitori': () =>
        json({ configurazione: { ...vuota, attiva: true }, criteri: [] }),
      'POST /qualifica-fornitori/criteri/esempio': () => json({ creati: 9 }),
      [`GET /fornitori/${F}`]: () => json(fornitore),
      [`GET /fornitori/${F}/qualifica`]: () => json(scheda),
      [`POST /fornitori/${F}/valutazioni`]: () => json(scheda.valutazioni[0], 201),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

const accessibile = async () => {
  const esito = await axe.run(document.documentElement, {
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
};

describe('qualifica fornitori', () => {
  it('impostazioni: tutto vuoto di default, si salva senza valori proposti', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/qualifica-fornitori`);
    const attiva = (await screen.findByLabelText(
      'Usa la qualifica dei fornitori',
    )) as HTMLInputElement;
    expect(attiva.checked).toBe(false);
    expect(
      (
        screen.getByLabelText(
          'Proponi un riesame dopo quante non conformità (NC, facoltativo)',
        ) as HTMLInputElement
      ).value,
    ).toBe('');
    expect(
      (screen.getByLabelText('Rivalutazione ogni (facoltativo)') as HTMLInputElement).value,
    ).toBe('');
    expect(screen.getByText(/Nessun criterio/)).toBeDefined();
    await accessibile();
    fireEvent.click(attiva);
    fireEvent.click(screen.getByRole('button', { name: 'Salva le impostazioni' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'PATCH /qualifica-fornitori')?.corpo).toEqual({
        attiva: true,
        tipiFornitore: [],
        conRiserva: true,
        azioneRicevimento: 'avviso',
        sogliaNcRiesame: null,
        rivalutazioneIntervallo: null,
        preavvisoRivalutazioneGiorni: null,
      });
    });
    // F-270: sul telefono le azioni della barra stanno nel menu «⋯».
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    fireEvent.click(screen.getByRole('button', { name: 'Carica il modello di esempio' }));
    expect(await screen.findByText(/9 criteri di esempio aggiunti/)).toBeDefined();
    // Il modulo di un criterio si apre nel pannello.
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo criterio' }));
    expect(await screen.findByRole('form', { name: 'Nuovo criterio' })).toBeDefined();
  });

  it('scheda: stato, documenti richiesti, storico, NC e valutazione con motivazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/fornitori/${F}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Latteria Alpi' })).toBeDefined();
    expect(await screen.findByText(/Non è un’attestazione/)).toBeDefined();
    expect(screen.getAllByText('Con riserva').length).toBeGreaterThan(0);
    expect(screen.getByText('Prossima rivalutazione entro il 01/06/2027')).toBeDefined();
    expect(screen.getByText(/1 NC dall’ultima valutazione/)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Apri Scheda mozzarella' })).toBeDefined();
    expect(screen.getByText('Scaduto')).toBeDefined();
    expect(screen.getByText('Manca la scheda aggiornata')).toBeDefined();
    expect(screen.getByRole('link', { name: 'NC-2026-001' })).toBeDefined();
    expect(screen.getByText('IT 01 CE')).toBeDefined();
    await accessibile();

    fireEvent.click(screen.getByRole('button', { name: 'Nuova valutazione' }));
    fireEvent.change(screen.getByLabelText('Nuovo stato'), { target: { value: 'sospeso' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la valutazione' }));
    expect(await screen.findByText('Campo obbligatorio')).toBeDefined();
    expect(corpi.some((c) => c.k.endsWith('/valutazioni'))).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'No' }));
    fireEvent.change(screen.getByLabelText('Motivazione'), {
      target: { value: 'NC ripetute al ricevimento' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la valutazione' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /fornitori/${F}/valutazioni`)?.corpo).toEqual({
        stato: 'sospeso',
        motivazione: 'NC ripetute al ricevimento',
        esiti: [{ criterioId: C1, valore: 'no', nota: '' }],
      });
    });
  });

  it('ricevimento: motivazione richiesta solo se l’azienda blocca il fornitore scelto', () => {
    const campi = [
      { chiave: 'fornitore', etichetta: 'Fornitore', tipo: 'fornitore', obbligatorio: true },
    ] as const;
    const fornitori = [
      { id: F, azioneQualifica: 'blocco' },
      { id: C1, azioneQualifica: 'avviso' },
    ];
    expect(motiviFornitoreMancanti(campi, { fornitore: F }, fornitori)).toEqual(['fornitore']);
    expect(motiviFornitoreMancanti(campi, { fornitore: C1 }, fornitori)).toEqual([]);
    const stato = { fornitore: F, 'fornitore:motivoQualifica': ' Unico disponibile ' };
    expect(motiviFornitoreMancanti(campi, stato, fornitori)).toEqual([]);
    expect(valoriDaStato(campi, stato)).toEqual({
      fornitore: { id: F, nome: '', motivoQualifica: 'Unico disponibile' },
    });
  });
});
