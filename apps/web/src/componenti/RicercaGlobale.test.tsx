/** F-246: ricerca globale (Ctrl+K): tastiera, focus, permessi delle pagine, risultati del server, axe. */
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../test/apri.js';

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

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const SEDE = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const LOTTO = '6b0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FORNITORE = '7c0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = '8d0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PUNTO = '9e0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const PERSONA = 'af0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), { headers: { 'content-type': 'application/json' } });

const contesto = (senza: Funzionalita[]) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: '*',
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      { livello: senza.includes(f) ? 'nessuno' : 'lettura', approvazione: false },
    ]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
});

const ricerche: string[] = [];

function rispondi(senza: Funzionalita[] = []) {
  ricerche.length = 0;
  fetchFinto.mockImplementation((url) => {
    const u = String(url);
    if (u === '/api/v1/me') {
      return Promise.resolve(
        json({
          utente: {
            id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
            email: 'a@b.it',
            nome: 'Anna',
            cognome: null,
            emailVerificata: true,
          },
          membership: [
            {
              id: '11111111-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              tenantId: A,
              ragioneSociale: 'Trattoria da Esempio',
              statoTenant: 'attivo',
              ruolo: 'responsabile_haccp',
              tutteLeSedi: true,
              validoAl: null,
            },
          ],
        }),
      );
    }
    if (u.endsWith('/contesto')) return Promise.resolve(json(contesto(senza)));
    if (u.endsWith('/file/spazio'))
      return Promise.resolve(json({ usatoByte: 1024, limiteByte: 5 * 1024 ** 3 }));
    if (u.includes('/ricerca?q=')) {
      const q = decodeURIComponent(u.split('q=')[1] ?? '');
      ricerche.push(q);
      // Collaudo M-09: non conformità, punti di controllo e persone.
      if (q.startsWith('gu'))
        return Promise.resolve(
          json({
            risultati: [
              {
                tipo: 'non_conformita',
                id: NC,
                titolo: 'Guarnizione del frigo danneggiata',
                dettaglio: 'NC-2026-0010 · Cucina',
                sedeId: SEDE,
              },
              {
                tipo: 'punto_controllo',
                id: PUNTO,
                titolo: 'Frigo guarnizioni',
                dettaglio: 'Cucina · Sede centrale',
                sedeId: SEDE,
              },
              {
                tipo: 'persona',
                id: PERSONA,
                titolo: 'Guido Rossi',
                dettaglio: 'dipendente',
                sedeId: null,
              },
            ],
          }),
        );
      return Promise.resolve(
        json({
          risultati: [
            {
              tipo: 'fornitore',
              id: FORNITORE,
              titolo: 'Mulino Bianchi',
              dettaglio: null,
              sedeId: null,
            },
            {
              tipo: 'lotto',
              id: LOTTO,
              titolo: 'Farina 00',
              dettaglio: 'L-123 · Cucina',
              sedeId: SEDE,
            },
          ],
        }),
      );
    }
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

const ctrlK = () => fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
const campo = () => screen.getByRole('combobox', { name: /Cerca lotti, prodotti/ });
const scrivi = (testo: string) => fireEvent.change(campo(), { target: { value: testo } });
const tasto = (key: string) => fireEvent.keyDown(campo(), { key });
const opzioneAttiva = () =>
  document.getElementById(campo().getAttribute('aria-activedescendant') ?? '');

async function apriAltro(senza: Funzionalita[] = []) {
  rispondi(senza);
  const r = await apriPagina(`/t/${A}/altro`);
  await screen.findByRole('link', { name: /Piano HACCP/ });
  return r;
}

describe('ricerca globale (F-246)', () => {
  it('Ctrl+K apre la ricerca col focus nel campo; Esc chiude e il focus torna dov’era', async () => {
    await apriAltro();
    // Nel contenuto: la stessa voce è anche nel menu.
    const link = within(screen.getByRole('main')).getByRole('link', { name: /Piano HACCP/ });
    link.focus();
    ctrlK();
    expect(await screen.findByRole('dialog', { name: 'Ricerca globale' })).toBeTruthy();
    expect(document.activeElement).toBe(campo());
    tasto('Escape');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(link));
  });

  it('pagine filtrate senza accenti e navigazione con le frecce', async () => {
    const { router } = await apriAltro();
    fireEvent.click(screen.getByRole('button', { name: 'Cerca in tutta l’app' }));
    scrivi('tracciabilita');
    const elenco = screen.getByRole('listbox');
    const opzione = within(elenco).getByRole('option', { name: 'Tracciabilità e richiamo' });
    expect(opzioneAttiva()).toBe(opzione);
    expect(opzione.getAttribute('aria-selected')).toBe('true');
    scrivi('');
    const tutte = within(elenco).getAllByRole('option');
    expect(tutte.length).toBeGreaterThan(10);
    tasto('ArrowDown');
    expect(opzioneAttiva()).toBe(tutte[1]);
    tasto('ArrowUp');
    tasto('ArrowUp');
    expect(opzioneAttiva()).toBe(tutte.at(-1));
    scrivi('tracciab');
    tasto('Enter');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/t/${A}/tracciabilita`));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('le pagine senza permesso non compaiono', async () => {
    await apriAltro(['registri', 'anagrafica']);
    ctrlK();
    scrivi('lotti');
    expect(screen.queryByRole('option', { name: 'Lotti in giacenza' })).toBeNull();
    scrivi('fornitori');
    expect(screen.queryByRole('option', { name: 'Fornitori' })).toBeNull();
    scrivi('piano haccp');
    expect(screen.getByRole('option', { name: 'Piano HACCP' })).toBeTruthy();
  });

  it('risultati del server dopo la pausa di digitazione, raggruppati; il lotto apre la tracciabilità nella sua sede', async () => {
    const { router } = await apriAltro();
    ctrlK();
    scrivi('f');
    expect(await screen.findByText(/Scrivi almeno 2 caratteri/)).toBeTruthy();
    scrivi('fa');
    scrivi('far');
    const lotto = await screen.findByRole('option', { name: /Farina 00/ });
    expect(ricerche).toEqual(['far']);
    expect(within(lotto).getByText('L-123 · Cucina')).toBeTruthy();
    // Lotti prima dei fornitori (ordine dei gruppi), ognuno col suo titolo.
    const gruppi = within(screen.getByRole('listbox')).getAllByRole('group');
    expect(gruppi.slice(0, 2).map((g) => g.textContent)).toEqual([
      expect.stringContaining('Farina 00'),
      expect.stringContaining('Mulino Bianchi'),
    ]);
    expect(within(screen.getByRole('group', { name: 'Lotti ricevuti' })).getByRole('option')).toBe(
      lotto,
    );
    expect(screen.getByRole('status').textContent).toBe('2 risultati');
    tasto('Enter');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/t/${A}/tracciabilita`));
    expect(router.state.location.search).toEqual({ lotto: LOTTO });
    expect(localStorage.getItem(`haccp.sede.${A}`)).toBe(SEDE);
  });

  it('collaudo M-09: non conformità, punti e persone con il loro gruppo; la NC si apre nella sua sede', async () => {
    const { router } = await apriAltro();
    ctrlK();
    scrivi('guarn');
    const nc = await screen.findByRole('option', { name: /Guarnizione del frigo danneggiata/ });
    expect(within(screen.getByRole('group', { name: 'Non conformità' })).getByRole('option')).toBe(
      nc,
    );
    expect(within(nc).getByText('NC-2026-0010 · Cucina')).toBeTruthy();
    expect(
      within(screen.getByRole('group', { name: 'Punti di controllo' })).getByRole('option', {
        name: /Frigo guarnizioni/,
      }),
    ).toBeTruthy();
    const persona = within(screen.getByRole('group', { name: 'Persone' })).getByRole('option', {
      name: /Guido Rossi/,
    });
    expect(within(persona).getByText('Dipendente')).toBeTruthy();
    tasto('Enter');
    await waitFor(() => expect(router.state.location.pathname).toBe(`/t/${A}/nc/${NC}`));
    expect(localStorage.getItem(`haccp.sede.${A}`)).toBe(SEDE);
  });

  it('collaudo M-09: chi legge soltanto i registri apre lo storico del punto', async () => {
    const { router } = await apriAltro();
    ctrlK();
    scrivi('guarn');
    fireEvent.click(await screen.findByRole('option', { name: /Frigo guarnizioni/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/t/${A}/registri`));
    expect(router.state.location.search).toMatchObject({ punto: PUNTO });
  });

  it('nessuna violazione grave di accessibilità con la ricerca aperta', async () => {
    await apriAltro();
    ctrlK();
    scrivi('far');
    await screen.findByRole('option', { name: /Farina 00/ });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([]);
  });
});
