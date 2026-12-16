/**
 * Analisi di laboratorio (F-222): elenco con lo stato, nuova voce collegata a un pericolo (senza
 * frequenze predefinite, esempi solo su richiesta), scheda con NC, esito valutato sul criterio,
 * valutazione degli esiti "da valutare", sola lettura.
 */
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
const P1 = 'a1a00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V2 = 'f2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PA = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PB = 'b2b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const E1 = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const E2 = 'd2d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
// ESEMPIO – valore dimostrativo: criteri e intervallo solo per la prova.
const carne = {
  id: V1,
  sedeId: S,
  nome: 'Carne macinata',
  matrice: 'alimento',
  oggetto: 'Macinato',
  pericoloId: P1,
  pericoloTesto: 'Escherichia coli · Preparazione',
  pericoloAttuale: true,
  motivazione: null,
  parametri: [
    {
      id: PA,
      nome: 'E. coli',
      metodo: null,
      criterio: { tipo: 'limite', limite: 50, limiteMassimo: 500, unita: 'ufc/g' },
      fonte: null,
    },
    {
      id: PB,
      nome: 'Salmonella',
      metodo: null,
      criterio: { tipo: 'assenza', quantita: 'in 25 g' },
      fonte: null,
    },
  ],
  laboratorio: 'Lab Esempio',
  intervallo: { ogni: 6, unita: 'mesi' },
  prossimoIl: '2027-04-10',
  preavvisoGiorni: null,
  ultimoCampionamentoIl: '2026-10-10',
  ultimoEsito: 'non_soddisfacente',
  stato: 'non_soddisfacente',
  attiva: true,
};
const acqua = {
  ...carne,
  id: V2,
  nome: 'Acqua di rete',
  matrice: 'acqua',
  oggetto: 'Rubinetto',
  parametri: [],
  intervallo: null,
  prossimoIl: null,
  ultimoCampionamentoIl: null,
  ultimoEsito: null,
  stato: 'non_programmato',
};
const risultato = {
  parametroId: PA,
  nome: 'E. coli',
  criterio: carne.parametri[0]?.criterio,
  valore: 800,
  minoreDi: false,
  rilevato: null,
  testo: null,
  esito: 'non_soddisfacente',
  manuale: false,
};
const esitoFuori = {
  id: E1,
  voceId: V1,
  campionatoIl: '2026-10-10',
  laboratorio: 'Lab Esempio',
  numeroReferto: 'R-1',
  refertoIl: null,
  referti: [],
  risultati: [risultato],
  esito: 'non_soddisfacente',
  note: null,
  ncId: null,
  valutatoIl: null,
};
const esitoDaValutare = {
  ...esitoFuori,
  id: E2,
  campionatoIl: '2026-09-01',
  numeroReferto: null,
  risultati: [
    {
      ...risultato,
      parametroId: PB,
      nome: 'Salmonella',
      criterio: null,
      valore: null,
      esito: 'da_valutare',
    },
  ],
  esito: 'da_valutare',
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
      [`GET /sedi/${S}/analisi`]: () => json({ voci: [carne, acqua] }),
      [`GET /sedi/${S}/analisi/pericoli`]: () =>
        json({
          pericoli: [
            {
              id: P1,
              descrizione: 'Escherichia coli',
              categoria: 'biologico',
              fase: 'Preparazione',
              piano: 'Piano HACCP',
              aziendale: false,
            },
          ],
        }),
      [`POST /sedi/${S}/analisi`]: () => json(acqua, 201),
      [`GET /sedi/${S}/analisi/${V1}`]: () =>
        json({ ...carne, esiti: [esitoFuori, esitoDaValutare] }),
      [`POST /sedi/${S}/analisi/${V1}/esiti/${E1}/nc`]: () => json({ ncId: NC }, 201),
      [`POST /sedi/${S}/analisi/${V1}/esiti/${E2}/valutazione`]: () =>
        json({ ...esitoDaValutare, esito: 'soddisfacente' }),
      [`POST /sedi/${S}/analisi/${V1}/esiti`]: () => json(esitoFuori, 201),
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

describe('analisi di laboratorio', () => {
  it('elenco con lo stato e nuova voce collegata a un pericolo, senza valori predefiniti', async () => {
    rispondi();
    await apriPagina(`/t/${T}/analisi`);
    expect(await screen.findByText('Carne macinata')).toBeDefined();
    expect(screen.getByText('Ultimo esito non soddisfacente')).toBeDefined();
    expect(screen.getByText('Nessun campionamento programmato')).toBeDefined();
    expect(screen.queryByRole('form', { name: 'Nuova voce del piano' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Nuova voce del piano' }));
    const modulo = screen.getByRole('form', { name: 'Nuova voce del piano' });
    await within(modulo).findByRole('option', { name: /Escherichia coli · Preparazione/ });
    await accessibile();
    expect(
      (within(modulo).getByLabelText('Campionamento ogni (facoltativo)') as HTMLInputElement).value,
    ).toBe('');
    // Il pericolo è obbligatorio: senza, nessun invio.
    fireEvent.change(within(modulo).getByLabelText('Nome (es. tampone banco gastronomia)'), {
      target: { value: 'Tampone banco' },
    });
    fireEvent.change(within(modulo).getByLabelText('Cosa si campiona'), {
      target: { value: 'superficie' },
    });
    fireEvent.change(within(modulo).getByLabelText('Prodotto, punto o area'), {
      target: { value: 'Banco' },
    });
    fireEvent.click(within(modulo).getByText('Esempi dal Reg. (CE) 2073/2005'));
    fireEvent.click(within(modulo).getByRole('button', { name: /Aggiungi “Salmonella”/ }));
    expect(
      (within(modulo).getByLabelText('Microrganismo o analita') as HTMLInputElement).value,
    ).toBe('Salmonella');
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi la voce' }));
    expect(await within(modulo).findByText('Compila tutti i campi obbligatori.')).toBeDefined();
    expect(corpi.find((c) => c.k === `POST /sedi/${S}/analisi`)).toBeUndefined();
    fireEvent.change(
      within(modulo).getByLabelText('Pericolo del piano HACCP che motiva il campionamento'),
      { target: { value: P1 } },
    );
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi la voce' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/analisi`)?.corpo).toEqual({
        nome: 'Tampone banco',
        matrice: 'superficie',
        oggetto: 'Banco',
        pericoloId: P1,
        motivazione: '',
        laboratorio: '',
        parametri: [
          {
            nome: 'Salmonella',
            metodo: 'EN/ISO 6579',
            fonte: expect.stringMatching(/^ESEMPIO – Reg\. \(CE\) 2073\/2005/) as unknown,
            criterio: { tipo: 'assenza', quantita: 'in 25 g' },
          },
        ],
        intervallo: null,
        prossimoIl: null,
        preavvisoGiorni: null,
      });
    });
    expect(await screen.findByText('Voce aggiunta al piano.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('scheda: NC per l’esito non soddisfacente, esito calcolato, valutazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/analisi/${S}/${V1}`);
    expect(await screen.findByText(/L’ultimo esito non è soddisfacente/)).toBeDefined();
    expect(screen.getByText('E. coli: 800 ufc/g · Non soddisfacente')).toBeDefined();
    fireEvent.click(
      screen.getByRole('button', { name: 'Apri una non conformità per questo esito' }),
    );
    expect(await screen.findByRole('link', { name: 'Vedi la non conformità' })).toBeDefined();

    // Valutazione dell'esito "da valutare".
    fireEvent.click(screen.getByRole('button', { name: 'Completa la valutazione' }));
    const valutazione = screen.getByRole('form', { name: 'Valutazione dei parametri da valutare' });
    fireEvent.change(within(valutazione).getByLabelText('Salmonella'), {
      target: { value: 'soddisfacente' },
    });
    fireEvent.click(within(valutazione).getByRole('button', { name: 'Salva la valutazione' }));
    expect(await screen.findByText('Valutazione salvata.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/valutazione'))?.corpo).toEqual({
        risultati: [{ parametroId: PB, esito: 'soddisfacente' }],
        apriNc: false,
      });
    });

    // Nuovo esito: E. coli tra m e M ⇒ accettabile; Salmonella rilevata ⇒ non soddisfacente.
    fireEvent.click(screen.getByRole('button', { name: 'Registra un esito' }));
    const modulo = screen.getByRole('form', { name: 'Registra un esito' });
    fireEvent.change(within(modulo).getByLabelText('Data del campionamento'), {
      target: { value: '2026-11-02' },
    });
    fireEvent.change(within(modulo).getByLabelText('Valore (ufc/g)'), {
      target: { value: '120' },
    });
    expect(within(modulo).getByText('Esito sul criterio: Accettabile')).toBeDefined();
    fireEvent.change(within(modulo).getByLabelText('Esito della ricerca'), {
      target: { value: 'si' },
    });
    expect(within(modulo).getByText('Esito del campionamento: Non soddisfacente')).toBeDefined();
    expect(
      (within(modulo).getByLabelText('Apri una non conformità') as HTMLInputElement).checked,
    ).toBe(true);
    await accessibile();
    fireEvent.click(within(modulo).getByRole('button', { name: 'Registra l’esito' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith(`${V1}/esiti`))?.corpo).toEqual({
        campionatoIl: '2026-11-02',
        laboratorio: 'Lab Esempio',
        numeroReferto: '',
        refertoIl: null,
        referti: [],
        risultati: [
          { parametroId: PA, valore: 120, minoreDi: false, rilevato: null, testo: '' },
          { parametroId: PB, valore: null, minoreDi: false, rilevato: true, testo: '' },
        ],
        note: '',
        apriNc: true,
      });
    });
    expect(await screen.findByText('Esito registrato.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('in sola lettura niente moduli, NC né valutazione', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/analisi/${S}/${V1}`);
    expect(await screen.findByText(/L’ultimo esito non è soddisfacente/)).toBeDefined();
    expect(
      screen.queryByRole('button', { name: 'Apri una non conformità per questo esito' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'Completa la valutazione' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Registra un esito' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica la voce' })).toBeNull();
  });
});
