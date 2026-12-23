/** Import/export CSV delle schede (F-312): link di export, anteprima con errori, conferma. */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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
      ragioneSociale: 'Pasticceria',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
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
  ruolo: 'responsabile_haccp',
  sedi: '*',
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
};
const sede = {
  id: S,
  nome: 'Laboratorio',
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
let corpi: { conferma?: boolean; sovrascrivi?: boolean; csv: string }[] = [];

function rispondi(errori: boolean) {
  corpi = [];
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (k === 'POST /materie-prime/importa' && typeof init?.body === 'string') {
      const c = JSON.parse(init.body) as (typeof corpi)[number];
      corpi.push(c);
      return Promise.resolve(
        json({
          righe: [
            { riga: 2, nome: 'Farina', stato: 'nuova', errori: [] },
            {
              riga: 3,
              nome: 'Burro',
              stato: 'esistente',
              errori: errori ? ['allergeni: codici non riconosciuti (latticini)'] : [],
            },
          ],
          errori: [],
          applicato: c.conferma === true,
          create: c.conferma ? 1 : 0,
          aggiornate: 0,
          saltate: c.conferma ? 1 : 0,
        }),
      );
    }
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /materie-prime/schede': () => json({ schede: [] }),
    };
    const r = mappa[k];
    return Promise.resolve(r ? r() : json({ errore: { codice: 'X', messaggio: k } }, 404));
  });
}

async function scegliFile(testo: string | Uint8Array<ArrayBuffer>, attendi = true) {
  // F-270: importazione in un pannello, aperto dalle azioni della barra strumenti.
  fireEvent.click(await screen.findByRole('button', { name: 'Altre azioni' }));
  fireEvent.click(screen.getByRole('button', { name: 'Importa' }));
  const file = new File([testo], 'schede.csv', { type: 'text/csv' });
  fireEvent.change(await screen.findByLabelText('File CSV'), { target: { files: [file] } });
  if (!attendi) return;
  await waitFor(() => {
    expect(
      (screen.getByRole('button', { name: 'Controlla il file' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
}

describe('import/export CSV delle schede (F-312)', () => {
  it('export, anteprima senza errori e conferma', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/impostazioni/schede-materie`);
    // F-237: il CSV si apre nel visualizzatore (da cui si scarica).
    const altre = await screen.findByRole('button', { name: 'Altre azioni' });
    fireEvent.click(altre);
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    fireEvent.click(altre);
    await scegliFile('nome\nFarina\nBurro\n');
    fireEvent.click(screen.getByRole('button', { name: 'Controlla il file' }));
    expect(await screen.findByText('Nessun errore: 2 righe pronte da importare.')).toBeDefined();
    const modello = screen.getByRole('link', { name: 'Scarica il modello vuoto' });
    expect(modello.getAttribute('download')).toBe('modello-schede.csv');
    expect(decodeURIComponent(modello.getAttribute('href') ?? '')).toContain(
      'nome;allergeni;tracce',
    );
    expect(screen.getByText(/già presente: sarà saltata/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Importa' }));
    expect(
      await screen.findByText(/Import completato: 1 nuove, 0 aggiornate, 1 saltate/),
    ).toBeDefined();
    // Importato, il pannello si chiude e la conferma è in pagina.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi.map((c) => [c.conferma, c.sovrascrivi])).toEqual([
      [false, false],
      [true, false],
    ]);
  });

  it('F-299: file di Excel in Windows-1252 letto con le lettere accentate', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/impostazioni/schede-materie`);
    // «nome\nCaffè\n» in Windows-1252: «è» è il solo byte 0xE8, non UTF-8 valido.
    await scegliFile(
      new Uint8Array([...'nome\nCaff'].map((c) => c.charCodeAt(0)).concat(0xe8, 10)),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Controlla il file' }));
    await waitFor(() => {
      expect(corpi[0]?.csv).toBe('nome\nCaffè\n');
    });
  });

  it('F-299: un file Excel (.xlsx rinominato .csv) ha un messaggio chiaro', async () => {
    rispondi(false);
    await apriPagina(`/t/${T}/impostazioni/schede-materie`);
    await scegliFile(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]), false);
    expect(await screen.findByText(/È un file Excel, non un CSV/)).toBeDefined();
    expect(
      (screen.getByRole('button', { name: 'Controlla il file' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(corpi).toEqual([]);
  });

  it('righe con errori: nessun pulsante di conferma', async () => {
    rispondi(true);
    await apriPagina(`/t/${T}/impostazioni/schede-materie`);
    await scegliFile('nome;allergeni\nFarina;\nBurro;latticini\n');
    fireEvent.click(screen.getByRole('button', { name: 'Controlla il file' }));
    expect(await screen.findByText(/codici non riconosciuti/)).toBeDefined();
    expect(screen.getByText(/non viene importato nulla/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Importa' })).toBeNull();
  });
});
