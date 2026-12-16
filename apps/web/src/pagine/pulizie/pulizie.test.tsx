/** Piano pulizie (F-041): voci con punto, compilazione multipla delle pulizie da fare. */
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

const P1 = 'a1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P2 = 'a2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P3 = 'a3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P4 = 'a4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const L1 = 'b1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const voce = (
  n: number,
  puntoId: string,
  superficie: string,
  prodotto: string | null,
  attivita = 'pulizia',
) => ({
  id: `c${String(n)}000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  attivita,
  superficie,
  localeId: L1,
  locale: 'Cucina',
  prodotto,
  prodottoId: null as string | null,
  prodottoAnagrafica: null as unknown,
  metodo: null,
  verifica: null,
  puntoId,
  attivo: true,
  configurato: true,
});
const voci = [
  voce(1, P1, 'Piano di lavoro', 'Sgrassatore'),
  voce(2, P2, 'Affettatrice', null),
  voce(3, P3, 'Cappa', null),
  voce(4, P4, 'Taglieri', 'Sanificante', 'sanificazione'),
];
const controllo = (n: number, puntoId: string, nome: string, inCorso: boolean) => ({
  controlloId: `d${String(n)}000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
  puntoId,
  nome,
  locale: 'Cucina',
  finestraInizio: new Date().toISOString(),
  finestraFine: new Date().toISOString(),
  stato: 'atteso',
  inCorso,
});
const oggi = {
  data: '2026-09-30',
  daFare: [
    controllo(1, P1, 'Piano di lavoro', true),
    controllo(2, P2, 'Affettatrice', true),
    controllo(3, P3, 'Cappa', false),
    controllo(4, P4, 'Taglieri', true),
  ],
  mancati: [],
  fatti: [],
  aEvento: [],
};
let corpi: { k: string; corpo: Record<string, unknown> }[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    permessi: { ...contesto.permessi, config_registri: { livello, approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as Record<string, unknown> });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/oggi`]: () => json(oggi),
      [`GET /sedi/${S}/piano-pulizie`]: () => json({ voci }),
      'GET /prodotti-pulizia': () => json({ prodotti: [] }),
      [`GET /sedi/${S}/locali`]: () =>
        json({ locali: [{ id: L1, sedeId: S, nome: 'Cucina', ordine: 0, archiviato: false }] }),
      [`POST /sedi/${S}/piano-pulizie`]: () => json(voci[0], 201),
      [`PATCH /sedi/${S}/piano-pulizie/${voci[0]?.id ?? ''}`]: () =>
        json({ ...voci[0], ...corpi.at(-1)?.corpo }),
      [`POST /sedi/${S}/registrazioni`]: () =>
        json(
          {
            id: corpi.at(-1)?.corpo.id,
            esito: 'conforme',
            fuoriLimite: [],
            tardiva: false,
            controlloAttesoId: null,
            ncId: null,
          },
          201,
        ),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('pulizie', () => {
  it('da "Oggi": solo le voci da fare ora, segnate insieme (una registrazione per voce)', async () => {
    rispondi();
    await apriPagina(`/t/${T}/oggi`);
    fireEvent.click(
      await screen.findByRole('link', { name: 'Segna insieme le 3 pulizie da fare' }),
    );
    const gruppo = await screen.findByRole('group', { name: 'Scegli le pulizie eseguite' });
    expect(within(gruppo).queryByText('Cappa')).toBeNull();
    fireEvent.click(within(gruppo).getByLabelText('Seleziona tutte'));
    fireEvent.click(screen.getByRole('button', { name: 'Segna 2 pulizie come eseguite' }));
    expect(await screen.findByText('2 pulizie registrate.')).toBeDefined();
    const inviate = corpi
      .filter((c) => c.k === `POST /sedi/${S}/registrazioni`)
      .map((c) => c.corpo);
    expect(inviate).toEqual([
      expect.objectContaining({ puntoId: P1, valori: { eseguita: true, prodotto: 'Sgrassatore' } }),
      expect.objectContaining({ puntoId: P2, valori: { eseguita: true } }),
    ]);
    // F-168: le sanificazioni sono un gruppo a parte, con il proprio tasto.
    expect(screen.getByRole('heading', { name: 'Sanificazioni' })).toBeDefined();
    const san = screen.getByRole('group', { name: 'Scegli le sanificazioni eseguite' });
    fireEvent.click(within(san).getByLabelText(/Taglieri/));
    fireEvent.click(screen.getByRole('button', { name: 'Segna 1 sanificazione come eseguita' }));
    expect(await screen.findByText('1 sanificazione registrata.')).toBeDefined();
    expect(corpi.filter((c) => c.k === `POST /sedi/${S}/registrazioni`).at(-1)?.corpo).toEqual(
      expect.objectContaining({ puntoId: P4, valori: { eseguita: true, prodotto: 'Sanificante' } }),
    );
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('senza accesso ai controlli di oggi (403) la pagina lo dice, non resta vuota', async () => {
    rispondi();
    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      String(url).endsWith(`/sedi/${S}/oggi`)
        ? Promise.resolve(
            json(
              {
                errore: {
                  codice: 'PERMESSO_NEGATO',
                  messaggio: 'Non hai il permesso per questa operazione',
                },
              },
              403,
            ),
          )
        : (base?.(url, init) ?? Promise.reject(new TypeError('non previsto'))),
    );
    await apriPagina(`/t/${T}/pulizie`);
    expect(await screen.findByRole('alert')).toBeDefined();
    expect(
      screen.queryByText('Nessuna pulizia o sanificazione del piano da fare adesso.'),
    ).toBeNull();
  });

  it('piano: nuova voce con locale, prodotto e metodo; senza gestione niente modulo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/piano-pulizie`);
    expect(await screen.findByText('Piano di lavoro · Cucina')).toBeDefined();
    // F-168: voci divise tra pulizie e sanificazioni.
    expect(
      screen.getByRole('list', { name: 'Piano di pulizia e sanificazione' }).textContent,
    ).toMatch(/Pulizie.*Piano di lavoro.*Sanificazioni.*Taglieri/);
    // F-270: il modulo si apre da «Nuova voce del piano».
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova voce del piano' }));
    const nuova = await screen.findByRole('form', { name: 'Nuova voce del piano' });
    fireEvent.click(within(nuova).getByRole('radio', { name: 'Sanificazione' }));
    fireEvent.change(within(nuova).getByLabelText('Superficie o attrezzatura'), {
      target: { value: 'Forno' },
    });
    await within(nuova).findByRole('option', { name: 'Cucina' });
    fireEvent.change(within(nuova).getByLabelText('Locale'), { target: { value: L1 } });
    fireEvent.change(within(nuova).getByLabelText('Prodotto (facoltativo)'), {
      target: { value: 'Sgrassatore' },
    });
    fireEvent.click(within(nuova).getByRole('button', { name: 'Aggiungi la voce' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/piano-pulizie`)?.corpo).toEqual({
        attivita: 'sanificazione',
        superficie: 'Forno',
        localeId: L1,
        prodottoId: null,
        prodotto: 'Sgrassatore',
        metodo: '',
        verifica: '',
      });
    });
    expect(
      await screen.findByText('Forno aggiunta al piano: ora imposta la frequenza.'),
    ).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/piano-pulizie`);
    await screen.findByText('Piano di lavoro · Cucina');
    expect(screen.queryByRole('button', { name: 'Nuova voce del piano' })).toBeNull();
  });

  it('piano: modifica di una voce esistente (F-155)', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/piano-pulizie`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica Piano di lavoro' }));
    const modulo = await screen.findByRole('form', {
      name: 'Modifica della voce Piano di lavoro',
    });
    const superficie = within(modulo).getByLabelText('Superficie o attrezzatura');
    expect((superficie as HTMLInputElement).value).toBe('Piano di lavoro');
    fireEvent.change(superficie, { target: { value: 'Bancone' } });
    fireEvent.change(within(modulo).getByLabelText('Prodotto (facoltativo)'), {
      target: { value: '' },
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva le modifiche' }));
    expect(await screen.findByText('Voce aggiornata.')).toBeDefined();
    expect(corpi.find((c) => c.k.startsWith(`PATCH /sedi/${S}/piano-pulizie/`))?.corpo).toEqual({
      superficie: 'Bancone',
      localeId: L1,
      prodottoId: null,
      prodotto: '',
      metodo: '',
      verifica: '',
    });
    expect(screen.queryByRole('form', { name: /Modifica della voce/ })).toBeNull();
    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/impostazioni/piano-pulizie`);
    await screen.findByText('Piano di lavoro · Cucina');
    expect(screen.queryByRole('button', { name: 'Modifica Piano di lavoro' })).toBeNull();
  });
});
