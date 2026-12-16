/** Giacenze etichettate (F-146): elenco per data, conferma per chiudere, anticipo, blocco in «Oggi». */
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
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const G1 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const G2 = '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const G3 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = (ruolo: string) => ({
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
      ruolo,
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
  dueFattori: { richiesta: false, attiva: false },
});
const contesto = (ruolo: string, configura: boolean) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo,
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      {
        livello: f === 'config_registri' && !configura ? 'nessuno' : 'scrittura',
        approvazione: false,
      },
    ]),
  ),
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
const giacenza = (id: string, nome: string, scadenza: string | null, statoScadenza: string) => ({
  id,
  preparazioneId: id.replace(/^./, 'c'),
  nome,
  lottoInterno: `L-${nome}`,
  preparataIl: '2026-12-10T09:00:00.000Z',
  scadenza,
  conservazione: null,
  stato: 'in_giacenza',
  statoScadenza,
  nota: null,
  chiusaIl: null,
  chiusaDa: null,
});
const aperte = () => ({
  oggi: '2026-12-11',
  preavvisoGiorni: 1,
  giacenze: [
    giacenza(G1, 'Brodo', '2026-12-10', 'scaduto'),
    giacenza(G2, 'Ragù', '2026-12-12', 'in_scadenza'),
    giacenza(G3, 'Pesto', null, 'nessuna'),
  ],
});

function rispondi(ruolo: string, configura: boolean, corpi: { metodo: string; corpo: unknown }[]) {
  fetchFinto.mockImplementation((url, init) => {
    const metodo = init?.method ?? 'GET';
    const k = `${metodo} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (metodo !== 'GET') corpi.push({ metodo: k, corpo: JSON.parse(String(init?.body)) });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me(ruolo)),
      'GET /contesto': () => json(contesto(ruolo, configura)),
      'GET /sedi': () => json({ sedi: [sede] }),
      [`GET /sedi/${S}/giacenze?stato=aperte`]: () => json(aperte()),
      [`GET /sedi/${S}/giacenze?stato=chiuse`]: () =>
        json({
          oggi: '2026-12-11',
          preavvisoGiorni: 1,
          giacenze: [
            {
              ...giacenza(G1, 'Brodo', '2026-12-10', 'nessuna'),
              stato: 'eliminata',
              chiusaIl: '2026-12-11T08:00:00.000Z',
              chiusaDa: 'Ahmed',
            },
          ],
        }),
      [`POST /sedi/${S}/giacenze/${G1}/esito`]: () =>
        json({ ...giacenza(G1, 'Brodo', '2026-12-10', 'nessuna'), stato: 'eliminata' }),
      'GET /giacenze/impostazioni': () => json({ preavvisoGiorni: 1 }),
      'PUT /giacenze/impostazioni': () => json({ preavvisoGiorni: 2 }),
      [`GET /sedi/${S}/oggi`]: () =>
        json({ data: '2026-12-11', daFare: [], mancati: [], fatti: [], aEvento: [] }),
      [`GET /sedi/${S}/piano-pulizie`]: () => json({ voci: [] }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

describe('giacenze etichettate (F-146)', () => {
  it('il Dipendente vede le date e chiude dopo la conferma; niente anticipo da configurare', async () => {
    const corpi: { metodo: string; corpo: unknown }[] = [];
    rispondi('dipendente', false, corpi);
    await apriPagina(`/t/${T}/giacenze`);
    const elenco = await screen.findByRole('region', { name: 'In giacenza' });
    const voci = await within(elenco).findAllByRole('listitem');
    expect(voci.map((v) => v.textContent)).toEqual([
      expect.stringContaining('Scaduto'),
      expect.stringContaining('In scadenza'),
      expect.stringContaining('Data scritta a mano'),
    ]);
    expect(voci[0]?.textContent).toContain('Da consumare entro il 10/12/2026');
    expect(screen.getByText(/1 giorno prima della data/)).toBeTruthy();
    expect(screen.queryByText('Anticipo dell’avviso')).toBeNull();

    // Issue #193, B-07: annullando la conferma non parte nessuna richiesta.
    fireEvent.click(screen.getByRole('button', { name: 'Segna «Ragù» come consumato' }));
    const prima = screen.getByRole('dialog', { name: 'Segnare l’alimento come consumato?' });
    expect(within(prima).getByText(/«Ragù», lotto L-Ragù, esce dalle giacenze/)).toBeTruthy();
    expect(within(prima).getByText('L’operazione non si può annullare.')).toBeTruthy();
    fireEvent.click(within(prima).getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Segna «Brodo» come eliminato' }));
    const seconda = screen.getByRole('dialog', { name: 'Segnare l’alimento come eliminato?' });
    expect(within(seconda).getByText(/«Brodo», lotto L-Brodo/)).toBeTruthy();
    expect(corpi).toEqual([]);
    fireEvent.click(within(seconda).getByRole('button', { name: 'Segna come eliminato' }));
    expect(await screen.findByText('«Brodo» segnato come eliminato.')).toBeTruthy();
    expect(corpi).toEqual([
      { metodo: `POST /sedi/${S}/giacenze/${G1}/esito`, corpo: { esito: 'eliminata' } },
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Consumate o eliminate' }));
    expect(await screen.findByText(/Eliminato il .* da Ahmed/)).toBeTruthy();
  });

  it('chi configura i registri sceglie l’anticipo (vuoto = nessuno)', async () => {
    const corpi: { metodo: string; corpo: unknown }[] = [];
    rispondi('admin', true, corpi);
    await apriPagina(`/t/${T}/giacenze`);
    // F-270: l'anticipo è nel pannello aperto dalla barra strumenti.
    const apri = async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Altre azioni' }));
      fireEvent.click(screen.getByRole('button', { name: 'Anticipo dell’avviso' }));
      return screen.getByLabelText<HTMLInputElement>('Giorni di anticipo');
    };
    let campo = await apri();
    expect(campo.value).toBe('1');
    fireEvent.change(campo, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva l’anticipo' }));
    expect(await screen.findByText('Anticipo salvato.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    campo = await apri();
    expect(campo.value).toBe('2');
    fireEvent.change(campo, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva l’anticipo' }));
    await waitFor(() => {
      expect(corpi).toEqual([
        { metodo: 'PUT /giacenze/impostazioni', corpo: { preavvisoGiorni: 2 } },
        { metodo: 'PUT /giacenze/impostazioni', corpo: { preavvisoGiorni: null } },
      ]);
    });
  });

  it('«Oggi» mette in evidenza solo gli scaduti e quelli in scadenza', async () => {
    rispondi('dipendente', false, []);
    await apriPagina(`/t/${T}/oggi`);
    const blocco = await screen.findByRole('region', {
      name: 'Alimenti etichettati da controllare',
    });
    const voci = within(blocco).getAllByRole('listitem');
    expect(voci.map((v) => v.textContent)).toEqual([
      expect.stringContaining('Brodo'),
      expect.stringContaining('Ragù'),
    ]);
    expect(within(blocco).getByRole('link', { name: 'Apri le giacenze' })).toBeTruthy();
  });
});
