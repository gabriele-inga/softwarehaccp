/** Registro delle attività (F-081): voci, dettaglio prima/dopo, filtri, CSV, verifica. */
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

const voce = (n: number, azione = 'modifica') => ({
  progressivo: n,
  il: '2026-10-02T08:00:00.000Z',
  attore: 'utente',
  utente: { id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f', nome: 'Ahmed' },
  azione,
  entitaTipo: 'sede',
  entitaId: S,
  sedeId: S,
  prima: { telefono: null },
  dopo: { telefono: '0123' },
  motivo: null,
});
/** F-352: un cambio fatto da noi, dal CRM interno. */
const nostra = {
  ...voce(4, 'cambia_stato'),
  attore: 'piattaforma',
  utente: null,
  entitaTipo: 'azienda',
  sedeId: null,
  prima: { stato: 'attivo' },
  dopo: { stato: 'sospeso' },
  motivo: "Sospensione dell'account",
};
let richieste: string[] = [];
function rispondi(livello = 'lettura') {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, audit: { livello, approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /audit': () => json({ voci: [voce(3), voce(2)], cursore: 2 }),
      'GET /audit?cursore=2': () => json({ voci: [voce(1, 'crea')], cursore: null }),
      'GET /audit?azione=crea': () => json({ voci: [voce(1, 'crea')], cursore: null }),
      'GET /audit?azione=cambia_stato': () => json({ voci: [nostra], cursore: null }),
      'GET /audit/verifica': () =>
        json({ valida: true, righe: 3, primoAnelloRotto: null, motivo: null }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
});

describe('registro delle attività', () => {
  it('voci con prima/dopo, altre pagine, filtro, CSV e verifica', async () => {
    rispondi();
    await apriPagina(`/t/${T}/audit`);
    expect(await screen.findByText(/n\. 3/)).toBeDefined();
    // F-270: prima e dopo stanno nel pannello della voce, non nell'elenco.
    expect(screen.queryByText(/"telefono": "0123"/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Apri la voce n. 3: modifica · sede' }));
    const dettaglio = screen.getByRole('dialog', { name: 'Voce n. 3' });
    expect(within(dettaglio).getByText(/"telefono": "0123"/)).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(dettaglio).getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Carica altre' }));
    expect(await screen.findByText(/n\. 1/)).toBeDefined();

    // Nei test vale il telefono: filtri e azioni della barra sono dietro un pulsante.
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    const azione = screen.getByLabelText('Azione');
    fireEvent.change(azione, { target: { value: 'crea' } });
    fireEvent.blur(azione);
    await waitFor(() => {
      expect(richieste).toContain('GET /audit?azione=crea');
    });
    // F-237: il CSV si apre nel visualizzatore con i filtri correnti.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Scarica in CSV' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Verifica l’integrità del registro' }));
    expect(await screen.findByText('Registro integro: 3 voci verificate.')).toBeDefined();
  });

  it('F-352: un cambio nostro porta il nome del servizio, non «sistema»', async () => {
    rispondi();
    await apriPagina(`/t/${T}/audit`);
    await screen.findByText(/n\. 3/);
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    const azione = screen.getByLabelText('Azione');
    fireEvent.change(azione, { target: { value: 'cambia_stato' } });
    fireEvent.blur(azione);
    expect((await screen.findAllByText(/veloCCP/)).length).toBeGreaterThan(0);
    fireEvent.click(
      screen.getByRole('button', { name: 'Apri la voce n. 4: cambia_stato · azienda' }),
    );
    const dettaglio = screen.getByRole('dialog', { name: 'Voce n. 4' });
    expect(within(dettaglio).getByText(/· veloCCP$/)).toBeDefined();
    expect(within(dettaglio).getByText("Sospensione dell'account")).toBeDefined();
    expect(within(dettaglio).queryByText(/sistema/)).toBeNull();
  });
});
