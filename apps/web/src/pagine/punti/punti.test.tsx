/** Pagine di configurazione dei punti di controllo (F-137). */
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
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
const M = '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P2 = '9a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const punto = (id: string, nome: string, extra: object = {}) => ({
  id,
  sedeId: S,
  localeId: null,
  modelloId: M,
  nome,
  limiti: {},
  frequenza: null,
  apreNcAuto: false,
  gravitaNcId: null,
  azioniCorrettive: [],
  puntoCriticoCodice: null,
  qrToken: 'a'.repeat(64),
  attivo: true,
  configurato: false,
  valoriEsempio: false,
  ...extra,
});
const modello = {
  id: M,
  tipo: 'temperatura',
  nome: 'Temperatura',
  template: 'temperatura',
  versione: 1,
  campi: [
    {
      chiave: 'temperatura',
      etichetta: 'Temperatura',
      tipo: 'numero',
      unita: '°C',
      decimali: 1,
      obbligatorio: true,
    },
    { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
  ],
  attivo: true,
};
const contesto = (livelli: Partial<Record<Funzionalita, string>> = {}) => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'consulente',
  sedi: '*',
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: livelli[f] ?? 'gestione', approvazione: false }]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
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
      ruolo: 'consulente',
      tutteLeSedi: true,
      validoAl: null,
    },
  ],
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

type Gestore = (init: RequestInit | undefined) => Response;
function rispondi(
  mappa: Record<string, Gestore>,
  livelli: Partial<Record<Funzionalita, string>> = {},
) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const base: Record<string, Gestore> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(livelli)),
      'GET /sedi': () => json({ sedi: [sede] }),
      [`GET /sedi/${S}/locali`]: () => json({ locali: [] }),
      'GET /template-registro': () =>
        json({
          template: [
            {
              codice: 'temperatura',
              tipo: 'temperatura',
              nome: 'Temperatura',
              campi: modello.campi,
            },
          ],
        }),
      [`GET /modelli-registro/${M}`]: () => json(modello),
      'GET /modelli-registro': () => json({ modelli: [modello] }),
    };
    const g = mappa[k] ?? base[k];
    return g ? Promise.resolve(g(init)) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
const corpi = (metodo: string, fine: string) =>
  fetchFinto.mock.calls
    .filter(([u, i]) => String(u).endsWith(fine) && i?.method === metodo)
    .map(([, i]) => JSON.parse(String(i?.body)) as Record<string, unknown>);

describe('punti di controllo', () => {
  it('elenco con stato della configurazione e valori di esempio; aggiunta guidata', async () => {
    let punti = [
      punto(P1, 'Frigo carni', { configurato: true, valoriEsempio: true }),
      punto(P2, 'Congelatore'),
    ];
    rispondi({
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti }),
      [`POST /sedi/${S}/punti-controllo/guidata`]: () => {
        punti = [...punti, punto('aa0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', 'Frigo bibite')];
        return json({ punti: punti.slice(-1) }, 201);
      },
    });
    await apriPagina(`/t/${T}/impostazioni/punti-controllo`);
    expect(await screen.findByText('Frigo carni')).toBeDefined();
    expect(screen.getByText(/li decide il consulente HACCP/)).toBeDefined();
    expect(screen.getAllByText('Configurazione incompleta')).toHaveLength(1);
    expect(screen.getByText('Valori di ESEMPIO – da definire dal consulente HACCP')).toBeDefined();

    expect(screen.getByText('2 punti')).toBeDefined();
    // F-270: il modulo si apre da «Nuovo punto di controllo».
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo punto di controllo' }));
    const modulo = await screen.findByRole('form', { name: 'Nuovo punto di controllo' });
    const crea = within(modulo).getByRole('button', { name: 'Crea i punti' }) as HTMLButtonElement;
    await waitFor(() => {
      expect(crea.disabled).toBe(false);
    });
    fireEvent.click(crea);
    expect(within(modulo).getByText('Scrivi almeno un punto.')).toBeDefined();
    fireEvent.change(screen.getByLabelText(/Un punto per riga/), {
      target: { value: 'Frigo bibite\n' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crea i punti' }));
    expect(await screen.findByText('Frigo bibite')).toBeDefined();
    expect(
      await screen.findByText('Punto aggiunto: aprilo per indicare limiti e frequenza.'),
    ).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
    expect(corpi('POST', '/guidata')).toEqual([
      { template: 'temperatura', apparecchi: [{ nome: 'Frigo bibite', localeId: null }] },
    ]);
  });

  it('F-270: ricerca, filtro «Solo da completare» e nessun «Nuovo» in sola lettura', async () => {
    const punti = [
      punto(P1, 'Frigo carni', {
        configurato: true,
        limiti: { temperatura: { max: 4 } },
        frequenza: { tipo: 'a_evento' },
      }),
      punto(P2, 'Congelatore'),
    ];
    rispondi(
      { [`GET /sedi/${S}/punti-controllo`]: () => json({ punti }) },
      { config_registri: 'lettura' },
    );
    await apriPagina(`/t/${T}/impostazioni/punti-controllo`);
    expect(await screen.findByText(/Temperatura: max 4 °C · A evento/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nuovo punto di controllo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.click(screen.getByLabelText('Solo da completare'));
    expect(screen.queryByText('Frigo carni')).toBeNull();
    expect(screen.getByText('Congelatore')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca punto o locale' }), {
      target: { value: 'niente' },
    });
    expect(screen.getByText('Nessun punto con questi filtri.')).toBeDefined();
  });

  it('configurazione: campi vuoti all’inizio, invio di limiti e frequenza con la virgola', async () => {
    let attuale = punto(P2, 'Congelatore');
    rispondi({
      [`GET /sedi/${S}/punti-controllo/${P2}`]: () => json(attuale),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [attuale] }),
      [`PATCH /sedi/${S}/punti-controllo/${P2}`]: (init) => {
        attuale = { ...attuale, ...(JSON.parse(String(init?.body)) as object), configurato: true };
        return json(attuale);
      },
    });
    await apriPagina(`/t/${T}/impostazioni/punti-controllo/${S}/${P2}`);
    const max = (await screen.findByLabelText('Temperatura: massimo (°C)')) as HTMLInputElement;
    expect(max.value).toBe('');
    expect((screen.getByLabelText('Quando si esegue') as HTMLSelectElement).value).toBe('');

    fireEvent.change(max, { target: { value: '-18,5' } });
    fireEvent.change(screen.getByLabelText('Quando si esegue'), {
      target: { value: 'ricorrente' },
    });
    fireEvent.change(screen.getByLabelText(/Orari di inizio/), {
      target: { value: '08:00, 16:00' },
    });
    fireEvent.change(screen.getByLabelText(/Tempo per eseguirlo/), { target: { value: '120' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText('Punto di controllo salvato.')).toBeDefined();
    expect(corpi('PATCH', P2)[0]).toMatchObject({
      limiti: { temperatura: { max: -18.5 } },
      frequenza: {
        tipo: 'ricorrente',
        periodo: 'giornaliera',
        orari: ['08:00', '16:00'],
        finestraMinuti: 120,
      },
    });
    await waitFor(() => {
      expect(screen.getByText('Configurato')).toBeDefined();
    });
  });

  it('senza modifiche a limiti e frequenza non li reinvia (restano valori di esempio)', async () => {
    const attuale = punto(P1, 'Frigo', {
      limiti: { temperatura: { max: 4 } },
      frequenza: { tipo: 'a_evento' },
      configurato: true,
      valoriEsempio: true,
    });
    rispondi({
      [`GET /sedi/${S}/punti-controllo/${P1}`]: () => json(attuale),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [attuale] }),
      [`PATCH /sedi/${S}/punti-controllo/${P1}`]: () => json(attuale),
    });
    await apriPagina(`/t/${T}/impostazioni/punti-controllo/${S}/${P1}`);
    fireEvent.change(await screen.findByLabelText('Nome'), { target: { value: 'Frigo 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    await screen.findByText('Punto di controllo salvato.');
    const [inviato] = corpi('PATCH', P1);
    expect(inviato).toMatchObject({ nome: 'Frigo 1' });
    expect(inviato).not.toHaveProperty('limiti');
    expect(inviato).not.toHaveProperty('frequenza');
    expect(inviato).not.toHaveProperty('valoriEsempio');
    // F-403 (B-09): con valori di esempio niente «Configurato».
    expect(screen.queryByText('Configurato')).toBeNull();
  });

  it('F-403: «Confermo questi valori» toglie il segno di esempio senza cambiarli', async () => {
    let attuale = punto(P1, 'Frigo', {
      limiti: { temperatura: { max: 4 } },
      frequenza: { tipo: 'a_evento' },
      configurato: true,
      valoriEsempio: true,
    });
    rispondi({
      [`GET /sedi/${S}/punti-controllo/${P1}`]: () => json(attuale),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [attuale] }),
      [`PATCH /sedi/${S}/punti-controllo/${P1}`]: (init) => {
        attuale = { ...attuale, ...(JSON.parse(String(init?.body)) as object) };
        return json(attuale);
      },
    });
    await apriPagina(`/t/${T}/impostazioni/punti-controllo/${S}/${P1}`);
    expect(await screen.findByText('Questi sono valori di ESEMPIO')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Confermo questi valori' }));
    expect(
      await screen.findByText('Valori confermati: non sono più segnati come esempio.'),
    ).toBeDefined();
    const [inviato] = corpi('PATCH', P1);
    expect(inviato).toMatchObject({ valoriEsempio: false });
    expect(inviato).not.toHaveProperty('limiti');
    await waitFor(() => {
      expect(screen.getByText('Configurato')).toBeDefined();
    });
    expect(screen.queryByRole('button', { name: 'Confermo questi valori' })).toBeNull();
  });

  it('F-403: un punto senza nessun limite non risulta «Configurato»', async () => {
    const attuale = punto(P1, 'Abbattitore', {
      frequenza: { tipo: 'a_evento' },
      configurato: true,
    });
    rispondi({
      [`GET /sedi/${S}/punti-controllo/${P1}`]: () => json(attuale),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [attuale] }),
    });
    await apriPagina(`/t/${T}/impostazioni/punti-controllo/${S}/${P1}`);
    expect(await screen.findByText('Nessun limite impostato')).toBeDefined();
    expect(screen.queryByText('Configurato')).toBeNull();
  });

  it('Dipendente: nessuna voce “Punti di controllo” in Altro', async () => {
    rispondi({}, { config_registri: 'nessuno', anagrafica: 'nessuno' });
    await apriPagina(`/t/${T}/altro`);
    await screen.findByRole('heading', { level: 1, name: 'Menu' });
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Punti di controllo' })).toBeNull();
    });
  });
});
