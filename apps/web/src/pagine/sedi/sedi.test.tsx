/** Sedi e locali nella web app (F-018): elenco, nuova sede, limite del piano, locali, selettore. */
import { FUNZIONALITA } from '@haccp/shared';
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
const S1 = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S2 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const sede = (id: string, nome: string) => ({
  id,
  nome,
  indirizzo: null,
  comune: 'Milano',
  provincia: 'MI',
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  archiviata: false,
});
const locale = (id: string, nome: string, ordine: number) => ({
  id,
  sedeId: S1,
  nome,
  ordine,
  archiviato: false,
});
const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'A',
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
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'admin',
  sedi: '*',
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'gestione', approvazione: true }]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
};

type Gestore = (init: RequestInit | undefined) => Response;
function rispondi(mappa: Record<string, Gestore>) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (k === 'GET /me') return Promise.resolve(json(me));
    if (k === 'GET /contesto') return Promise.resolve(json(contesto));
    const g = mappa[k];
    return g ? Promise.resolve(g(init)) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
const corpo = (init: RequestInit | undefined) =>
  JSON.parse(String(init?.body)) as Record<string, unknown>;

describe('sedi', () => {
  it('nuova sede; oltre il limite del piano messaggio chiaro', async () => {
    let sedi = [sede(S1, 'Via Roma')];
    let risposta: Gestore = (init) => {
      const nuova = { ...sede(S2, String(corpo(init)['nome'])) };
      sedi = [...sedi, nuova];
      return json(nuova, 201);
    };
    rispondi({
      'GET /sedi?archiviate=true': () => json({ sedi }),
      'GET /sedi': () => json({ sedi }),
      'POST /sedi': (init) => risposta(init),
    });
    await apriPagina(`/t/${T}/impostazioni/sedi`);
    expect(await screen.findByRole('link', { name: /Via Roma/ })).toBeDefined();

    // F-270: il modulo si apre da «Nuova sede»; salvato, si chiude e lo dice la pagina.
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova sede' }));
    await screen.findByRole('form', { name: 'Nuova sede' });
    fireEvent.change(screen.getByLabelText('Nome della sede'), { target: { value: 'Via Milano' } });
    fireEvent.change(screen.getByLabelText('CAP (facoltativo)'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la sede' }));
    expect(await screen.findByText('CAP di 5 cifre')).toBeDefined();
    fireEvent.change(screen.getByLabelText('CAP (facoltativo)'), { target: { value: '20100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la sede' }));
    expect(await screen.findByRole('link', { name: /Via Milano/ })).toBeDefined();
    expect(await screen.findByText('Sede Via Milano aggiunta.')).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();

    risposta = () => json({ errore: { codice: 'LIMITE_PIANO', messaggio: 'x' } }, 422);
    fireEvent.click(screen.getByRole('button', { name: 'Nuova sede' }));
    fireEvent.change(await screen.findByLabelText('Nome della sede'), {
      target: { value: 'Terza' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la sede' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Il piano dell’azienda non consente/,
    );
  });

  it('locali: aggiunta e spostamento', async () => {
    let locali = [
      locale('a1111111-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'Cucina', 0),
      locale('b1111111-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'Sala', 1),
    ];
    rispondi({
      'GET /sedi': () => json({ sedi: [sede(S1, 'Via Roma')] }),
      [`GET /sedi/${S1}`]: () => json(sede(S1, 'Via Roma')),
      [`GET /sedi/${S1}/locali`]: () => json({ locali }),
      [`POST /sedi/${S1}/locali`]: (init) => {
        const l = locale('c1111111-4b5a-4c6d-8e7f-9a0b1c2d3e4f', String(corpo(init)['nome']), 2);
        locali = [...locali, l];
        return json(l, 201);
      },
      [`PUT /sedi/${S1}/locali/ordine`]: (init) => {
        const ids = corpo(init)['ids'] as string[];
        locali = ids.map((id, i) => ({
          ...(locali.find((l) => l.id === id) ?? locale(id, '?', i)),
          ordine: i,
        }));
        return json({ locali });
      },
    });
    await apriPagina(`/t/${T}/impostazioni/sedi/${S1}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Via Roma' })).toBeDefined();
    await screen.findByText('Cucina');

    fireEvent.click(screen.getByRole('button', { name: 'Nuovo locale' }));
    fireEvent.change(await screen.findByLabelText('Nome del nuovo locale'), {
      target: { value: 'Magazzino' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    expect(await screen.findByText('Magazzino')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Sposta su Magazzino' }));
    await waitFor(() => {
      const voci = within(
        screen.getByRole('region', { name: 'Locali e aree' }).querySelector('ol') ?? document.body,
      )
        .getAllByRole('listitem')
        .map((li) => li.textContent);
      expect(voci).toEqual(['Cucina', 'Magazzino', 'Sala']);
    });
  });

  it('selettore della sede nell’intestazione, ricordato per l’azienda', async () => {
    rispondi({ 'GET /sedi': () => json({ sedi: [sede(S1, 'Via Roma'), sede(S2, 'Via Milano')] }) });
    await apriPagina(`/t/${T}`);
    const selettore = (await screen.findByRole('combobox', { name: 'Sede' })) as HTMLSelectElement;
    expect(selettore.value).toBe(S1);
    fireEvent.change(selettore, { target: { value: S2 } });
    await waitFor(() => {
      expect(selettore.value).toBe(S2);
    });
    expect(localStorage.getItem(`haccp.sede.${T}`)).toBe(S2);
  });
});
