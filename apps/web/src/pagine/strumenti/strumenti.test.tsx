/** Strumenti di misura (F-221): elenco, nuovo strumento, scheda con avviso, NC e verifica. */
import { FUNZIONALITA } from '@haccp/shared';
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
const A1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const ST1 = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const ST2 = 'f2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Anna',
    cognome: null,
    emailVerificata: true,
  },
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
const contesto = (livello: string) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'admin',
  sedi: [S],
  permessi: Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione: false }])),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});
const sede = {
  id: S,
  nome: 'Via Roma 1',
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
// ESEMPIO – valore dimostrativo: tolleranza e intervallo solo per la prova.
const sonda = {
  id: ST1,
  sedeId: S,
  attrezzaturaId: A1,
  attrezzatura: 'Frigo carni',
  nome: 'Sonda 1',
  tipo: 'sonda',
  codice: 'SN-1',
  marcaModello: null,
  unitaMisura: '°C',
  tolleranza: 0.5,
  intervallo: { ogni: 12, unita: 'mesi' },
  prossimaVerificaIl: '2026-01-10',
  preavvisoGiorni: null,
  ultimaVerificaIl: '2025-01-10',
  ultimoEsito: 'entro_tolleranza',
  stato: 'scaduto',
  attivo: true,
};
const bilancia = {
  ...sonda,
  id: ST2,
  attrezzaturaId: null,
  attrezzatura: null,
  nome: 'Bilancia',
  tipo: 'bilancia',
  codice: null,
  unitaMisura: 'g',
  tolleranza: null,
  intervallo: null,
  prossimaVerificaIl: null,
  ultimaVerificaIl: null,
  ultimoEsito: null,
  stato: 'non_programmato',
};
const verifica = {
  id: V1,
  strumentoId: ST1,
  tipo: 'taratura',
  eseguitaIl: '2025-01-10',
  eseguitaDaTesto: 'Laboratorio Metro',
  valoreRiferimento: 0,
  valoreLetto: 0.2,
  scostamento: 0.2,
  tolleranza: 0.5,
  esito: 'entro_tolleranza',
  note: null,
  certificati: [],
  ncId: null,
};

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(livello = 'gestione') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(livello)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/attrezzature`]: () =>
        json({
          attrezzature: [
            {
              id: A1,
              sedeId: S,
              localeId: null,
              nome: 'Frigo carni',
              tipo: null,
              marcaModello: null,
              matricola: null,
              attiva: true,
            },
          ],
        }),
      [`GET /sedi/${S}/strumenti`]: () => json({ strumenti: [sonda, bilancia] }),
      [`POST /sedi/${S}/strumenti`]: () => json(bilancia, 201),
      [`GET /sedi/${S}/strumenti/${ST1}`]: () => json({ ...sonda, verifiche: [verifica] }),
      [`POST /sedi/${S}/strumenti/${ST1}/nc`]: () => json({ ncId: NC }, 201),
      [`POST /sedi/${S}/strumenti/${ST1}/verifiche`]: () =>
        json({ ...verifica, esito: 'fuori_tolleranza', ncId: NC }, 201),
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

describe('strumenti di misura', () => {
  it('elenco con lo stato e nuovo strumento senza valori predefiniti', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/strumenti`);
    expect(await screen.findByText('Sonda 1')).toBeDefined();
    expect(screen.getByText('Verifica scaduta')).toBeDefined();
    expect(screen.getByText('Nessuna verifica programmata')).toBeDefined();
    await accessibile();
    expect(screen.queryByRole('form', { name: 'Nuovo strumento' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo strumento' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo strumento' });
    // Nessun valore proposto per tolleranza, intervallo e preavviso.
    expect(
      (within(modulo).getByLabelText('Tolleranza ammessa (±, facoltativa)') as HTMLInputElement)
        .value,
    ).toBe('');
    expect(
      (within(modulo).getByLabelText('Verifica ogni (facoltativo)') as HTMLInputElement).value,
    ).toBe('');
    fireEvent.change(within(modulo).getByLabelText('Nome (es. sonda a infissione 1)'), {
      target: { value: 'Sonda 2' },
    });
    fireEvent.change(within(modulo).getByLabelText('Tipo'), { target: { value: 'sonda' } });
    await within(modulo).findByRole('option', { name: 'Frigo carni' });
    fireEvent.change(within(modulo).getByLabelText('Attrezzatura collegata'), {
      target: { value: A1 },
    });
    fireEvent.change(within(modulo).getByLabelText('Tolleranza ammessa (±, facoltativa)'), {
      target: { value: '0,5' },
    });
    fireEvent.change(within(modulo).getByLabelText('Verifica ogni (facoltativo)'), {
      target: { value: '6' },
    });
    fireEvent.change(within(modulo).getByLabelText('Prossima verifica entro'), {
      target: { value: '2027-03-01' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi lo strumento' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/strumenti`)?.corpo).toEqual({
        nome: 'Sonda 2',
        tipo: 'sonda',
        attrezzaturaId: A1,
        codice: '',
        marcaModello: '',
        unitaMisura: '',
        tolleranza: 0.5,
        intervallo: { ogni: 6, unita: 'mesi' },
        prossimaVerificaIl: '2027-03-01',
        preavvisoGiorni: null,
      });
    });
    expect(await screen.findByText('Strumento aggiunto.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();

    // Filtro per stato: nei test vale il telefono, quindi dietro «Filtri».
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Stato'), { target: { value: 'scaduto' } });
    expect(screen.getByText('1 strumento')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    expect(screen.queryByText('1 strumento')).toBeNull();
  });

  it('scheda: avviso di scadenza con NC, verifica con esito calcolato sulla tolleranza', async () => {
    rispondi();
    await apriPagina(`/t/${T}/strumenti/${S}/${ST1}`);
    expect(await screen.findByText(/La verifica di questo strumento è scaduta/)).toBeDefined();
    expect(screen.getByText('± 0,5 °C')).toBeDefined();
    expect(screen.getByText('ogni 12 mesi')).toBeDefined();
    expect(screen.getByText('Entro tolleranza · scostamento 0,2 °C')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Apri una non conformità' }));
    expect(await screen.findByRole('link', { name: 'Vedi la non conformità' })).toBeDefined();

    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova verifica' }));
    const modulo = screen.getByRole('form', { name: 'Registra una taratura o verifica' });
    fireEvent.change(within(modulo).getByLabelText('Eseguita il'), {
      target: { value: '2026-11-02' },
    });
    fireEvent.change(within(modulo).getByLabelText('Eseguita da (laboratorio, ditta o persona)'), {
      target: { value: 'Giulia' },
    });
    fireEvent.change(within(modulo).getByLabelText('Valore di riferimento (facoltativo)'), {
      target: { value: '0' },
    });
    fireEvent.change(within(modulo).getByLabelText('Valore letto dallo strumento (facoltativo)'), {
      target: { value: '-0,8' },
    });
    expect(
      within(modulo).getByText(
        'Scostamento -0,8 °C: Fuori tolleranza (calcolato sulla tolleranza).',
      ),
    ).toBeDefined();
    // Con l'esito calcolato non si sceglie a mano; la NC è proposta.
    expect(within(modulo).queryByRole('radio')).toBeNull();
    expect(
      (within(modulo).getByLabelText('Apri una non conformità') as HTMLInputElement).checked,
    ).toBe(true);
    await accessibile();
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra la verifica' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/verifiche'))?.corpo).toEqual({
        tipo: 'verifica',
        eseguitaIl: '2026-11-02',
        eseguitaDaTesto: 'Giulia',
        valoreRiferimento: 0,
        valoreLetto: -0.8,
        note: '',
        certificati: [],
        apriNc: true,
      });
    });
    expect(await screen.findByText('Verifica registrata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('modifica i dati nel pannello, con i valori già salvati', async () => {
    rispondi();
    await apriPagina(`/t/${T}/strumenti/${S}/${ST1}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica i dati' }));
    const modulo = screen.getByRole('form', { name: 'Modifica i dati' });
    expect(
      (within(modulo).getByLabelText('Tolleranza ammessa (±, facoltativa)') as HTMLInputElement)
        .value,
    ).toBe('0,5');
    fireEvent.click(within(modulo).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('in sola lettura niente moduli né NC', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/strumenti/${S}/${ST1}`);
    expect(await screen.findByText(/La verifica di questo strumento è scaduta/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Apri una non conformità' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Nuova verifica' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica i dati' })).toBeNull();
  });
});
