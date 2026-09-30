/** Non conformità (F-051): elenco, apertura manuale, dettaglio, cambio di stato, storico. */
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
  dueFattori: { richiesta: false, attiva: false },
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

const N1 = 'e10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const G1 = 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const F1 = 'f20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const gravita = { id: G1, nome: 'Maggiore', ordine: 0, colore: 'rosso' };
const nc = (extra: object = {}) => ({
  id: N1,
  codice: 'NC-2026-0001',
  sedeId: S,
  origine: 'manuale',
  registrazioneId: null,
  punto: null,
  titolo: 'Frigo aperto',
  descrizione: null,
  rilevataIl: '2026-01-15T07:05:00.000Z',
  rilevataDa: { id: me.utente.id, nome: 'Ahmed' },
  gravita,
  responsabile: null as { id: string; nome: string } | null,
  stato: 'aperta',
  azioneImmediata: 'Chiuso lo sportello',
  causa: null,
  azioneCorrettiva: null,
  scadenzaAzione: null,
  chiusaIl: null,
  esitoVerifica: null as string | null,
  verificataDa: null,
  verificataIl: null,
  firmaChiusuraId: null as string | null,
  permessi: {
    modifica: true,
    transizioni: ['in_trattamento', 'annullata'],
    verifica: false,
  },
  ...extra,
});

let corpi: { k: string; corpo: unknown }[] = [];
let corrente: ReturnType<typeof nc>;
let eventi: object[] = [];
function rispondi(livello = 'gestione') {
  const ctx = {
    ...contesto,
    ruolo: 'responsabile_haccp',
    permessi: { ...contesto.permessi, nc: { livello, approvazione: true } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const percorso = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
    const k = `${init?.method ?? 'GET'} ${percorso}`;
    const corpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
    if (corpo) corpi.push({ k, corpo });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /gravita-nc': () => json({ gravita: [gravita] }),
      [`GET /sedi/${S}/nc?stato=attive`]: () => json({ nc: [corrente] }),
      [`POST /sedi/${S}/nc`]: () => json(corrente, 201),
      [`GET /nc/${N1}`]: () => json({ nc: corrente, eventi }),
      [`PATCH /nc/${N1}`]: () => {
        corrente = {
          ...corrente,
          ...(corpo as object),
          responsabile: corpo?.responsabileId
            ? { id: me.utente.id, nome: 'Ahmed' }
            : corrente.responsabile,
        };
        return json(corrente);
      },
      [`POST /nc/${N1}/verifica`]: () => {
        corrente = { ...corrente, esitoVerifica: String(corpo?.esito) };
        return json(corrente);
      },
      'POST /firme': () =>
        json(
          {
            id: F1,
            entitaTipo: 'non_conformita',
            entitaId: N1,
            azione: 'chiude',
            utente: { id: me.utente.id, nome: 'Giulia' },
            firmataIl: '2026-01-15T10:00:00.000Z',
            metodo: 'conferma_autenticata',
            hashContenuto: 'a'.repeat(64),
            immagineFileId: null,
          },
          201,
        ),
      [`GET /firme/${F1}/verifica`]: () =>
        json({ valida: true, hashFirmato: 'a'.repeat(64), hashAttuale: 'a'.repeat(64) }),
      [`POST /nc/${N1}/commenti`]: () => {
        eventi = [
          ...eventi,
          {
            id: 3,
            tipo: 'commento',
            dati: { testo: corpo?.testo },
            utente: { id: me.utente.id, nome: 'Giulia' },
            il: '2026-01-15T09:00:00.000Z',
          },
        ];
        return json({ nc: corrente, eventi });
      },
      [`GET /sedi/${S}/nc?stato=attive&gravita=${G1}&dal=2026-01-01`]: () => json({ nc: [] }),
      [`POST /nc/${N1}/transizioni`]: () => {
        eventi = [
          ...eventi,
          {
            id: 2,
            tipo: 'stato',
            dati: { da: 'aperta', a: corpo?.a, nota: corpo?.nota },
            utente: { id: me.utente.id, nome: 'Giulia' },
            il: '2026-01-15T08:00:00.000Z',
          },
        ];
        corrente = {
          ...corrente,
          stato: String(corpo?.a),
          permessi: { modifica: true, transizioni: ['in_verifica', 'annullata'], verifica: false },
        };
        return json(corrente);
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  corrente = nc();
  eventi = [
    {
      id: 1,
      tipo: 'creata',
      dati: { codice: 'NC-2026-0001', origine: 'manuale' },
      utente: { id: me.utente.id, nome: 'Ahmed' },
      il: '2026-01-15T07:05:00.000Z',
    },
  ];
});

describe('non conformità', () => {
  it('elenco della sede e apertura manuale che porta al dettaglio', async () => {
    rispondi('scrittura');
    await apriPagina(`/t/${T}/nc`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Non conformità' })).toBeDefined();
    const voce = await screen.findByRole('link', { name: 'Apri NC-2026-0001 Frigo aperto' });
    expect(within(voce).getByText('Aperta')).toBeDefined();
    expect(within(voce).getByText('Maggiore')).toBeDefined();

    fireEvent.click(screen.getByRole('link', { name: 'Nuova non conformità' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apri la non conformità' }));
    expect(await screen.findByText('Campo obbligatorio')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Titolo'), { target: { value: 'Frigo aperto' } });
    fireEvent.change(screen.getByLabelText('Azione immediata'), {
      target: { value: 'Chiuso lo sportello' },
    });
    fireEvent.change(await screen.findByLabelText('Gravità'), { target: { value: G1 } });
    fireEvent.click(screen.getByRole('button', { name: 'Apri la non conformità' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'NC-2026-0001' })).toBeDefined();
    expect(corpi[0]).toEqual({
      k: `POST /sedi/${S}/nc`,
      corpo: {
        titolo: 'Frigo aperto',
        descrizione: null,
        azioneImmediata: 'Chiuso lo sportello',
        gravitaId: G1,
      },
    });
  });

  it('dettaglio: cambio di stato con nota, assegnazione, storico; sola lettura se chiusa', async () => {
    rispondi();
    await apriPagina(`/t/${T}/nc/${N1}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'NC-2026-0001' })).toBeDefined();
    expect(screen.getByText(/Rilevata il 15\/01\/2026,? 08:05 da Ahmed \(manuale\)/)).toBeDefined();
    const storico = screen.getByRole('region', { name: 'Storico' });
    expect(within(storico).getByText('Aperta (manuale)')).toBeDefined();

    fireEvent.change(screen.getByLabelText('Nota (facoltativa)'), {
      target: { value: 'Tecnico chiamato' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Prendi in trattamento' }));
    expect(await within(storico).findByText('Da “Aperta” a “In trattamento”')).toBeDefined();
    expect(within(storico).getByText('Tecnico chiamato')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Manda in verifica' })).toBeDefined();
    expect(corpi.at(-1)).toEqual({
      k: `POST /nc/${N1}/transizioni`,
      corpo: { a: 'in_trattamento', nota: 'Tecnico chiamato' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Assegna a me' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PATCH /nc/${N1}`,
        corpo: { responsabileId: me.utente.id },
      });
    });
    fireEvent.change(screen.getByLabelText('Causa'), { target: { value: 'Guarnizione usurata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText('Modifiche salvate.')).toBeDefined();
    expect(corpi.at(-1)?.corpo).toMatchObject({ causa: 'Guarnizione usurata', gravitaId: G1 });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('NC chiusa: nessun pulsante di stato, dati in sola lettura', async () => {
    corrente = nc({
      stato: 'chiusa',
      causa: 'Usura',
      permessi: { modifica: false, transizioni: [], verifica: false },
    });
    rispondi();
    await apriPagina(`/t/${T}/nc/${N1}`);
    expect(await screen.findByText('Chiusa')).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Cambia stato' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Salva' })).toBeNull();
    expect(screen.getByText('Usura')).toBeDefined();
  });

  it('F-054: commento nello storico e filtri dell’elenco', async () => {
    rispondi();
    await apriPagina(`/t/${T}/nc/${N1}`);
    const sezione = await screen.findByRole('region', { name: 'Commenti e allegati' });
    fireEvent.change(within(sezione).getByLabelText('Commento'), {
      target: { value: 'Chiamato il tecnico' },
    });
    fireEvent.click(within(sezione).getByRole('button', { name: 'Aggiungi il commento' }));
    const storico = screen.getByRole('region', { name: 'Storico' });
    expect(await within(storico).findByText('Chiamato il tecnico')).toBeDefined();
    cleanup();

    await apriPagina(`/t/${T}/nc`);
    await screen.findByRole('link', { name: 'Apri NC-2026-0001 Frigo aperto' });
    fireEvent.change(await screen.findByLabelText('Gravità'), { target: { value: G1 } });
    fireEvent.change(screen.getByLabelText('Rilevate dal'), { target: { value: '2026-01-01' } });
    expect(
      await screen.findByText('Nessuna non conformità da gestire in questa sede.'),
    ).toBeDefined();
  });

  it('F-053: verifica efficace, poi chiusura con firma (password) e firma verificata', async () => {
    corrente = nc({
      stato: 'in_verifica',
      azioneCorrettiva: 'Guarnizione sostituita',
      permessi: {
        modifica: true,
        transizioni: ['chiusa', 'in_trattamento', 'annullata'],
        verifica: true,
      },
    });
    rispondi();
    await apriPagina(`/t/${T}/nc/${N1}`);
    await screen.findByRole('heading', { level: 1, name: 'NC-2026-0001' });
    // Prima della verifica efficace non si offre la chiusura.
    expect(screen.queryByRole('button', { name: 'Chiudi la non conformità' })).toBeNull();
    const verifica = screen.getByRole('region', { name: 'Verifica di efficacia' });
    fireEvent.click(within(verifica).getByLabelText('Efficace'));
    fireEvent.click(within(verifica).getByRole('button', { name: 'Registra la verifica' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Chiudi la non conformità' }));
    expect(screen.getByText(/Azione correttiva: Guarnizione sostituita/)).toBeDefined();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    corrente = {
      ...corrente,
      stato: 'chiusa',
      firmaChiusuraId: F1,
      permessi: { modifica: false, transizioni: [], verifica: false },
    };
    fireEvent.click(screen.getByRole('button', { name: 'Firma' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /nc/${N1}/transizioni`,
        corpo: { a: 'chiusa', nota: null, firmaId: F1 },
      });
    });
    expect(corpi.find((c) => c.k === `POST /nc/${N1}/verifica`)?.corpo).toEqual({
      esito: 'efficace',
      nota: null,
    });
    expect(await screen.findByText(/contenuto invariato dalla firma/)).toBeDefined();
  });
});
