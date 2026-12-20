/** F-276: la guida dal menu del profilo: argomenti, ricerca, collegamenti e ruoli. */
import { FUNZIONALITA } from '@haccp/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pezzi } from '../../componenti/nomi-interfaccia.js';
import { dimenticaGuidaAccanto } from '../../guida/accanto.js';
import { GUIDA } from '../../i18n/it/guida/indice.js';
import { apriPagina } from '../../test/apri.js';
import { ultimaRicerca } from '../../ultima-ricerca.js';
import { cercaNellaGuida, indiceRicerca } from './testo.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
  localStorage.setItem('haccp.cookie.visto', '1');
  sessionStorage.clear();
  dimenticaGuidaAccanto();
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

function rispondi({ livello = 'gestione', aziende = true } = {}) {
  fetchFinto.mockImplementation((url) => {
    const u = String(url);
    if (u === '/api/v1/me') {
      return Promise.resolve(
        json({
          utente: {
            id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
            email: 'anna@esempio.it',
            nome: 'Anna',
            cognome: 'Rossi',
            emailVerificata: true,
          },
          membership: aziende
            ? [
                {
                  id: A,
                  tenantId: A,
                  ragioneSociale: 'Trattoria',
                  statoTenant: 'attivo',
                  ruolo: 'dipendente',
                  tutteLeSedi: true,
                  validoAl: null,
                },
              ]
            : [],
        }),
      );
    }
    if (u.endsWith('/contesto')) {
      return Promise.resolve(
        json({
          membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
          statoTenant: 'attivo',
          soloLettura: false,
          ruolo: 'dipendente',
          sedi: '*',
          permessi: Object.fromEntries(
            FUNZIONALITA.map((f) => [f, { livello, approvazione: false }]),
          ),
          capacita: [],
          piano: 'base',
          funzioni: [],
          limiti: { sedi: 1, storageGb: 5 },
        }),
      );
    }
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

async function apriDalMenu() {
  fireEvent.click(await screen.findByRole('button', { name: /Menu del profilo/ }));
  fireEvent.click(await screen.findByRole('link', { name: 'Guida' }));
  const finestra = await screen.findByRole('dialog', { name: 'Guida' });
  await within(finestra).findByRole('heading', { name: 'Da dove vuoi cominciare?' });
  return finestra;
}

describe('guida', () => {
  it('si apre dal menu del profilo, si sfoglia e chiudendola si torna alla pagina', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${A}/nc?stato=tutte`);
    const prima = router.state.location.href;
    const guida = await apriDalMenu();
    for (const area of GUIDA) {
      expect(
        within(guida).getAllByRole('link', { name: new RegExp(`^${area.titolo}`) }),
      ).not.toEqual([]);
    }
    const esito = await axe.run(guida, { rules: { 'color-contrast': { enabled: false } } });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    // Le aree stanno sia nell'indice sia nelle card: basta la prima.
    const primo = (nome: RegExp) => {
      const [link] = within(guida).getAllByRole('link', { name: nome });
      if (!link) throw new Error(`manca ${String(nome)}`);
      return link;
    };
    fireEvent.click(primo(/^Il tuo account/));
    await within(guida).findAllByRole('link', { name: /^Aspetto chiaro o scuro/ });
    fireEvent.click(primo(/^Aspetto chiaro o scuro/));
    const titolo = await within(guida).findByRole('heading', { name: 'Aspetto chiaro o scuro' });
    await waitFor(() => {
      expect(document.activeElement).toBe(titolo);
    });
    expect(router.state.location.search).toMatchObject({
      finestra: 'guida',
      argomento: 'account-aspetto',
    });
    // I nomi dei pulsanti vengono dall'interfaccia, in grassetto.
    expect(within(guida).getAllByText('Profilo e sicurezza')[0]?.tagName).toBe('STRONG');

    // Chiudere dopo aver letto più argomenti riporta alla pagina, non all'argomento prima.
    fireEvent.keyDown(guida, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByTestId('finestra')).toBeNull();
    });
    expect(router.state.location.href).toBe(prima);
  });

  it('cerca negli argomenti e apre il risultato', async () => {
    rispondi();
    await apriPagina(`/t/${A}/nc`);
    const guida = await apriDalMenu();
    const campo = within(guida).getByLabelText('Cerca nella guida');
    fireEvent.change(campo, { target: { value: 'password dimenticata' } });
    const trovato = await within(guida).findByRole('link', {
      name: /Cambiare il nome o la password/,
    });
    fireEvent.click(trovato);
    expect(
      await within(guida).findByRole('heading', { name: 'Cambiare il nome o la password' }),
    ).toBeDefined();
    expect((campo as HTMLInputElement).value).toBe('');
    fireEvent.change(campo, { target: { value: 'xyzzy' } });
    expect(await within(guida).findByText('Nessun argomento con queste parole.')).toBeDefined();
  });

  it('«Apri» porta alla pagina e chiude la guida', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${A}/nc?finestra=guida&argomento=oggi-registri`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    fireEvent.click(await within(guida).findByRole('link', { name: 'Apri Registri' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${A}/registri`);
    });
    expect(screen.queryByTestId('finestra')).toBeNull();
    // L'argomento letto non è un filtro dell'elenco lasciato.
    expect(ultimaRicerca(router, `/t/${A}/nc`)).toBeUndefined();
  });

  it('dove il ruolo non arriva lo dice, senza collegamenti che non si aprono', async () => {
    rispondi({ livello: 'nessuno' });
    await apriPagina(`/t/${A}/altro?finestra=guida&argomento=oggi-registri`);
    const guida = await screen.findByRole('dialog', { name: 'Guida' });
    expect(await within(guida).findByText(/questa parte non si apre/)).toBeDefined();
    expect(within(guida).queryByRole('link', { name: /^Apri / })).toBeNull();
  });

  it('un argomento sconosciuto mostra l’inizio; senza azienda la guida è una pagina', async () => {
    rispondi();
    await apriPagina(`/t/${A}/altro?finestra=guida&argomento=non-esiste`);
    expect(await screen.findByRole('heading', { name: 'Da dove vuoi cominciare?' })).toBeDefined();
    cleanup();
    localStorage.removeItem('haccp.ultimaAzienda');
    fetchFinto.mockImplementation(() => Promise.resolve(new Response('{}', { status: 401 })));
    await apriPagina('/guida');
    expect(await screen.findByRole('heading', { name: 'Da dove vuoi cominciare?' })).toBeDefined();
    expect(screen.queryByTestId('finestra')).toBeNull();
    const [area] = screen.getAllByRole('link', { name: /^Primi passi/ });
    if (area) fireEvent.click(area);
    expect(await screen.findByRole('heading', { name: 'Primi passi' })).toBeDefined();
  });
});

describe('testi e ricerca', () => {
  const t = (chiave: string, p: Record<string, string>) =>
    chiave === 'a:saluto' ? `Ciao ${p['nome'] ?? ''}` : chiave === 'a:lotti' ? 'Lotti' : chiave;

  it('sostituisce i nomi dell’interfaccia, anche con un segnaposto', () => {
    expect(pezzi('Premi [[a:lotti]] e [[a:saluto|nome=Anna]].', t)).toEqual([
      { testo: 'Premi ', nome: false },
      { testo: 'Lotti', nome: true, chiave: 'a:lotti' },
      { testo: ' e ', nome: false },
      { testo: 'Ciao Anna', nome: true, chiave: 'a:saluto' },
      { testo: '.', nome: false },
    ]);
  });

  it('prima il titolo, poi il riassunto, poi il resto; servono tutte le parole', () => {
    const articolo = (id: string, titolo: string, intro: string, passo: string) => ({
      id,
      titolo,
      pagine: [],
      intro,
      procedure: [{ titolo: 'Fare', passi: [passo] }],
      daSapere: [],
      parole: '',
    });
    const indice = indiceRicerca(
      [
        {
          id: 'oggi',
          titolo: 'Oggi',
          intro: '',
          articoli: [
            articolo('nel-passo', 'Uno', 'x', 'Apri [[a:lotti]]'),
            articolo('nel-riassunto', 'Due', 'I lotti e le quantità', 'x'),
            articolo('nel-titolo', '[[a:lotti]]', 'x', 'x'),
          ],
        },
      ],
      t,
    );
    const id = (q: string) => cercaNellaGuida(indice, q).map((r) => r.articolo.id);
    expect(id('LOTTI')).toEqual(['nel-titolo', 'nel-riassunto', 'nel-passo']);
    expect(id('lotti quantita')).toEqual(['nel-riassunto']);
    expect(id('  ')).toEqual([]);
  });
});
