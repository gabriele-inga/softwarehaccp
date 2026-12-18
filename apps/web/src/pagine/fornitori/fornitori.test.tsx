/** Fornitori (F-038): elenco con ricerca, nuovo fornitore con P.IVA, solo lettura. */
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

const F1 = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const fornitore = {
  id: F1,
  ragioneSociale: 'Latteria Rossi',
  partitaIva: '12345678903',
  categorie: ['Latticini'],
  contatti: { referente: 'Paolo', telefono: null, email: null },
  note: null,
  attivo: true,
  // F-232: anagrafica ampliata (qualifica non usata).
  tipo: null,
  indirizzo: null,
  stabilimento: null,
  numeroRegistrazione: null,
  numeroRiconoscimento: null,
  numeroVerificatoIl: null,
  numeroVerificatoDove: null,
  origineAnimale: false,
  trasporto: null,
  temperaturaControllata: null,
  acquistoOccasionale: false,
  statoQualifica: null,
  prossimaRivalutazioneIl: null,
};
let corpi: { k: string; corpo: unknown }[] = [];
let richieste: string[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    ruolo: 'admin',
    permessi: { ...contesto.permessi, anagrafica: { livello, approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    richieste.push(k);
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const percorso = k.split('?')[0] ?? '';
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /fornitori': () => json({ fornitori: [fornitore] }),
      'POST /fornitori': () => json({ ...fornitore, ragioneSociale: 'Ortofrutta' }, 201),
    };
    const g = mappa[k] ?? mappa[percorso];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  richieste = [];
});

describe('fornitori', () => {
  it('elenco, ricerca, nuovo fornitore con P.IVA controllata', async () => {
    rispondi();
    await apriPagina(`/t/${T}/altro`);
    fireEvent.click(await screen.findByRole('link', { name: 'Fornitori' }));
    expect(await screen.findByText('Latteria Rossi')).toBeDefined();
    expect(screen.getByText('P.IVA 12345678903')).toBeDefined();
    // F-280: «Importa» ed «Esporta» nel menu della barra (sul telefono), con il pannello.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Importa' }));
    const importa = await screen.findByRole('dialog', { name: 'Importa i fornitori' });
    expect(
      decodeURIComponent(
        within(importa)
          .getByRole('link', { name: 'Scarica il modello vuoto' })
          .getAttribute('href') ?? '',
      ),
    ).toContain('Ragione sociale;Partita IVA;Categorie;Referente;Telefono;Email;');
    fireEvent.click(within(importa).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    fireEvent.change(screen.getByLabelText('Cerca per nome'), { target: { value: 'orto' } });
    await waitFor(() => {
      expect(richieste).toContain('GET /fornitori?q=orto');
    });
    // F-270: il modulo si apre nel pannello.
    fireEvent.click(screen.getByRole('button', { name: 'Nuovo fornitore' }));
    const nuovo = await screen.findByRole('form', { name: 'Nuovo fornitore' });
    fireEvent.change(within(nuovo).getByLabelText('Ragione sociale'), {
      target: { value: 'Ortofrutta' },
    });
    fireEvent.change(within(nuovo).getByLabelText('Partita IVA (facoltativa)'), {
      target: { value: '12345678901' },
    });
    fireEvent.change(within(nuovo).getByLabelText('Categorie (facoltative)'), {
      target: { value: 'Frutta, Verdura' },
    });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Salva il fornitore' }));
    expect(await within(nuovo).findByText('Partita IVA non valida')).toBeDefined();
    fireEvent.change(within(nuovo).getByLabelText('Partita IVA (facoltativa)'), {
      target: { value: '12345678903' },
    });
    fireEvent.click(within(nuovo).getByRole('button', { name: 'Salva il fornitore' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /fornitori')?.corpo).toEqual({
        ragioneSociale: 'Ortofrutta',
        partitaIva: '12345678903',
        categorie: ['Frutta', 'Verdura'],
        contatti: { referente: '', telefono: '', email: '' },
        note: '',
        attivo: true,
      });
    });
    expect(await screen.findByText('Ortofrutta salvato.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Scheda di Latteria Rossi' }).getAttribute('href'),
    ).toContain('/fornitori/');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('solo lettura: niente nuovo fornitore né modifica', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/fornitori`);
    await screen.findByText('Latteria Rossi');
    expect(screen.queryByRole('button', { name: 'Nuovo fornitore' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica Latteria Rossi' })).toBeNull();
    // F-280: chi legge soltanto esporta ma non importa.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Esporta' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Importa' })).toBeNull();
  });
});
