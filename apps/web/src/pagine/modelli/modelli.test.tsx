/** Editor dei modelli di registro (F-027). */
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
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Ahmed',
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
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'dipendente',
  sedi: [S],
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

const M1 = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R1 = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R2 = 'f2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const modello = {
  id: M1,
  tipo: 'pulizia',
  nome: 'Pulizia e sanificazione',
  template: 'pulizia',
  versione: 1,
  campi: [{ chiave: 'eseguita', etichetta: 'Pulizia eseguita', tipo: 'si_no', obbligatorio: true }],
  attivo: true,
};
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, config_registri: { livello, approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /modelli-registro': () => json({ modelli: [modello] }),
      'POST /modelli-registro': () =>
        json({ ...modello, id: 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f', template: null }, 201),
      [`PATCH /modelli-registro/${M1}`]: () => json({ ...modello, versione: 2 }),
      'GET /riferimenti': () =>
        json({
          riferimenti: [
            {
              id: R1,
              titolo: 'Riferimento A',
              estremi: null,
              articolo: null,
              url: null,
              note: null,
              verificatoIl: null,
              codiceCatalogo: null,
            },
            {
              id: R2,
              titolo: 'Riferimento B',
              estremi: null,
              articolo: null,
              url: null,
              note: null,
              verificatoIl: null,
              codiceCatalogo: null,
            },
          ],
        }),
      [`GET /riferimenti/collegamenti?entitaTipo=modello_registro&entitaId=${M1}`]: () =>
        json({
          riferimenti: [
            {
              id: R1,
              titolo: 'Riferimento A',
              estremi: null,
              articolo: null,
              url: null,
              note: null,
              verificatoIl: null,
              codiceCatalogo: null,
            },
          ],
        }),
      'PUT /riferimenti/collegamenti': () => json({ riferimenti: [] }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('editor dei modelli', () => {
  it('nuovo modello con campi, anteprima del form, salvataggio', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/modelli`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo modello' }));
    const editor = await screen.findByRole('form', { name: 'Nuovo modello' });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(within(editor).getByLabelText('Nome del modello'), {
      target: { value: 'Controllo vetri' },
    });
    fireEvent.change(within(editor).getByLabelText('Nome del campo 1'), {
      target: { value: 'Vetri integri' },
    });
    fireEvent.click(within(editor).getByRole('button', { name: 'Aggiungi un campo' }));
    fireEvent.change(within(editor).getByLabelText('Nome del campo 2'), {
      target: { value: 'Esito' },
    });
    fireEvent.change(within(editor).getByLabelText('Tipo del campo 2'), {
      target: { value: 'scelta_singola' },
    });
    fireEvent.change(within(editor).getByLabelText('Opzioni'), {
      target: { value: 'Buono\nDa sostituire' },
    });
    fireEvent.click(within(editor).getByLabelText('Mostra l’anteprima del form'));
    const anteprima = within(editor).getByRole('region', { name: 'Anteprima' });
    expect(within(anteprima).getByText('Vetri integri')).toBeDefined();
    expect(within(anteprima).getByText('Da sostituire')).toBeDefined();
    fireEvent.click(within(editor).getByRole('button', { name: 'Sposta su il campo 2' }));
    fireEvent.click(within(editor).getByRole('button', { name: 'Salva il modello' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /modelli-registro')?.corpo).toEqual({
        nome: 'Controllo vetri',
        tipo: 'personalizzato',
        campi: [
          {
            chiave: 'esito',
            etichetta: 'Esito',
            tipo: 'scelta_singola',
            obbligatorio: true,
            opzioni: ['Buono', 'Da sostituire'],
          },
          {
            chiave: 'vetri_integri',
            etichetta: 'Vetri integri',
            tipo: 'si_no',
            obbligatorio: true,
          },
        ],
      });
    });
    expect(await screen.findByText('Modello salvato.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('modifica: chiavi esistenti stabili (nuova versione); sola lettura senza editor', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/modelli`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Modifica Pulizia e sanificazione' }),
    );
    const editor = await screen.findByRole('form', { name: 'Modifica Pulizia e sanificazione' });
    fireEvent.change(within(editor).getByLabelText('Nome del campo 1'), {
      target: { value: 'Pulizia fatta' },
    });
    fireEvent.click(within(editor).getByRole('button', { name: 'Salva il modello' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /modelli-registro/${M1}`)?.corpo).toEqual({
        nome: 'Pulizia e sanificazione',
        campi: [
          { chiave: 'eseguita', etichetta: 'Pulizia fatta', tipo: 'si_no', obbligatorio: true },
        ],
      });
    });
    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/modelli`);
    await screen.findByText('Pulizia e sanificazione');
    expect(screen.queryByRole('button', { name: 'Nuovo modello' })).toBeNull();
  });

  it('riferimenti normativi del modello (F-159): spuntati quelli collegati, salvati dopo il modello', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/modelli`);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Modifica Pulizia e sanificazione' }),
    );
    const a = (await screen.findByLabelText('Riferimento A')) as HTMLInputElement;
    await waitFor(() => {
      expect(a.checked).toBe(true);
    });
    fireEvent.click(screen.getByLabelText('Riferimento B'));
    fireEvent.click(screen.getByLabelText('Riferimento A'));
    fireEvent.click(screen.getByRole('button', { name: 'Salva il modello' }));
    await waitFor(() => {
      expect(corpi.map((c) => c.k)).toEqual([
        `PATCH /modelli-registro/${M1}`,
        'PUT /riferimenti/collegamenti',
      ]);
    });
    expect(corpi[1]?.corpo).toEqual({
      entitaTipo: 'modello_registro',
      entitaId: M1,
      riferimenti: [R2],
    });
  });
});
