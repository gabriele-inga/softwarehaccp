/** Riesame periodico del piano (F-228): scadenza senza default, registro, bozza e firma. */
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
const P = 'b1b00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'c1c00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R1 = 'd1d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R2 = 'd2d00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PR = 'e1e00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F1 = 'f1f00000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
const firmato = {
  id: R1,
  pianoId: P,
  stato: 'firmato',
  eseguitoIl: '2025-12-20',
  esito: 'nessuna_modifica',
  eseguitoDaTesto: 'Responsabile HACCP',
  modifiche: null,
  note: null,
  pianoVersione: { id: V1, numero: 1 },
  manualeVersione: null,
  proposte: [],
  propostaId: null,
  allegati: [],
  registratoDa: 'Anna',
  firma: {
    id: F1,
    utente: 'Anna',
    firmataIl: '2025-12-20T10:00:00.000Z',
    metodo: 'conferma_autenticata',
  },
};
const bozza = {
  ...firmato,
  id: R2,
  stato: 'bozza',
  eseguitoIl: '2026-12-01',
  esito: 'modifiche_necessarie',
  modifiche: 'Aggiornare il diagramma',
  firma: null,
};
const proposta = {
  id: PR,
  evento: 'fornitore',
  entitaId: S,
  descrizione: 'Nuovo fornitore: Latteria',
  sezioni: ['prerequisiti'],
  creataIl: '2026-11-01T10:00:00.000Z',
};
// ESEMPIO – valore dimostrativo: intervallo, data e preavviso solo per la prova.
const registro = (opzioni: { configurato: boolean; bozza: boolean }) => ({
  piano: { id: P, titolo: 'Piano HACCP', sedeId: S },
  configurazione: opzioni.configurato
    ? { intervallo: { ogni: 12, unita: 'mesi' }, prossimoIl: '2026-12-20', preavvisoGiorni: 30 }
    : { intervallo: null, prossimoIl: null, preavvisoGiorni: null },
  stato: opzioni.configurato ? 'in_scadenza' : 'non_programmato',
  puoScrivere: true,
  puoConfigurare: true,
  puoFirmare: true,
  riesami: opzioni.bozza ? [bozza, firmato] : [firmato],
  proposteAperte: [proposta],
  versioniPiano: [{ id: V1, numero: 1, stato: 'approvata' }],
  manuali: [],
});

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(opzioni = { configurato: true, bozza: false }) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /piani/${P}/riesame`]: () => json(registro(opzioni)),
      [`PATCH /piani/${P}/riesame/configurazione`]: () =>
        json({ intervallo: { ogni: 6, unita: 'mesi' }, prossimoIl: null, preavvisoGiorni: null }),
      [`POST /piani/${P}/riesami`]: () => json(bozza, 201),
      'POST /firme': () =>
        json(
          {
            id: F1,
            entitaTipo: 'riesame_piano',
            entitaId: R2,
            azione: 'conferma',
            utente: { id: U, nome: 'Anna' },
            firmataIl: '2026-12-11T10:00:00.000Z',
            metodo: 'conferma_autenticata',
            hashContenuto: 'a'.repeat(64),
            immagineFileId: null,
          },
          201,
        ),
      [`POST /riesami/${R2}/conferma`]: () => json({ ...bozza, stato: 'firmato' }),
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

describe('riesame periodico del piano', () => {
  it('scadenza, registro e nuovo riesame in bozza con le proposte collegate', async () => {
    rispondi();
    await apriPagina(`/t/${T}/piano/${P}/riesame`);
    expect(await screen.findByText('Prossimo riesame entro il 20/12/2026')).toBeDefined();
    expect(screen.getByText('Riesame in scadenza')).toBeDefined();
    expect(screen.getByText('Ogni 12 mesi · Avviso 30 giorni prima')).toBeDefined();
    expect(screen.getByText('Riesame del 20/12/2025')).toBeDefined();
    expect(screen.getByText(/Firmato da Anna/)).toBeDefined();
    await accessibile();

    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Registra un riesame' }));
    const modulo = screen.getByRole('form', { name: 'Registra un riesame' });
    // La proposta aperta è proposta come valutata; la versione in vigore è preselezionata.
    expect(
      (within(modulo).getByLabelText('Nuovo fornitore: Latteria') as HTMLInputElement).checked,
    ).toBe(true);
    fireEvent.change(within(modulo).getByLabelText('Data del riesame'), {
      target: { value: '2026-12-01' },
    });
    fireEvent.change(within(modulo).getByLabelText('Chi ha partecipato'), {
      target: { value: 'Responsabile e consulente' },
    });
    fireEvent.click(within(modulo).getByLabelText('Modifiche necessarie'));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva in bozza' }));
    expect(await within(modulo).findByText(/Compila data, partecipanti ed esito/)).toBeDefined();
    fireEvent.change(within(modulo).getByLabelText('Modifiche decise'), {
      target: { value: 'Aggiornare il diagramma' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva in bozza' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /piani/${P}/riesami`)?.corpo).toEqual({
        eseguitoIl: '2026-12-01',
        esito: 'modifiche_necessarie',
        eseguitoDaTesto: 'Responsabile e consulente',
        modifiche: 'Aggiornare il diagramma',
        note: '',
        pianoVersioneId: V1,
        manualeVersioneId: null,
        proposte: [PR],
        allegati: [],
      });
    });
    expect(await screen.findByText('Riesame salvato in bozza.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('senza configurazione nulla scade; la scadenza si imposta senza valori proposti', async () => {
    rispondi({ configurato: false, bozza: false });
    await apriPagina(`/t/${T}/piano/${P}/riesame`);
    expect(await screen.findByText(/Nessuna scadenza configurata/)).toBeDefined();
    expect(screen.getByText('Non programmato')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Imposta la scadenza' }));
    const modulo = screen.getByRole('form', { name: 'Scadenza del riesame' });
    const ogni = within(modulo).getByLabelText('Riesame ogni (facoltativo)') as HTMLInputElement;
    expect(ogni.value).toBe('');
    expect(
      (
        within(modulo).getByLabelText(
          'Avviso “in scadenza” (giorni prima, facoltativo)',
        ) as HTMLInputElement
      ).value,
    ).toBe('');
    fireEvent.change(ogni, { target: { value: '6' } });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva la scadenza' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k.endsWith('/riesame/configurazione'))?.corpo).toEqual({
        intervallo: { ogni: 6, unita: 'mesi' },
        prossimoIl: null,
        preavvisoGiorni: null,
      });
    });
  });

  it('la bozza si conferma con la firma', async () => {
    rispondi({ configurato: true, bozza: true });
    await apriPagina(`/t/${T}/piano/${P}/riesame`);
    expect(await screen.findByText('In bozza: da firmare')).toBeDefined();
    // Con una bozza aperta non si registra un secondo riesame.
    expect(screen.queryByRole('button', { name: 'Registra un riesame' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Conferma con la firma' }));
    expect(await screen.findByText('Firma elettronica semplice')).toBeDefined();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    fireEvent.click(screen.getByRole('button', { name: 'Firma' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /riesami/${R2}/conferma`)?.corpo).toEqual({
        firmaId: F1,
      });
    });
    expect(corpi.find((c) => c.k === 'POST /firme')?.corpo).toMatchObject({
      entitaTipo: 'riesame_piano',
      entitaId: R2,
      azione: 'conferma',
    });
  });
});
