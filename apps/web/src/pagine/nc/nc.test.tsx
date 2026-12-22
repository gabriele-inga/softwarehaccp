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
  aggiornataIl: '2026-01-15T07:05:00.000Z',
  permessi: {
    modifica: true,
    transizioni: ['in_trattamento', 'annullata'],
    verifica: false,
  },
  ...extra,
});

let corpi: { k: string; corpo: unknown }[] = [];
let corrente: Omit<ReturnType<typeof nc>, 'causa'> & { causa: string | null };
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
      // Vista «Tutte» (nessun filtro di stato): qui la sede non ha ancora non conformità.
      [`GET /sedi/${S}/nc`]: () => json({ nc: [] }),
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
    // F-266: tabella (da 1280 px) e righe (sotto) sono entrambe nel DOM: il CSS ne mostra una.
    const tabella = await screen.findByRole('table');
    expect(
      within(tabella)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Codice', 'Titolo', 'Gravità', 'Stato', 'Responsabile']);
    const riga = within(tabella).getByRole('row', { name: /NC-2026-0001/ });
    expect(within(riga).getByRole('rowheader').textContent).toMatch(
      /^NC-2026-000115\/01\/2026,? 08:05$/,
    );
    expect(within(riga).getByText('Frigo aperto')).toBeDefined();
    expect(within(riga).getByText('Aperta')).toBeDefined();
    expect(within(riga).getByText('Maggiore')).toBeDefined();
    // Senza responsabile: una lineetta per l'occhio, la parola per i lettori di schermo.
    expect(within(riga).getByText('non assegnato')).toBeDefined();
    const voci = screen.getAllByRole('link', { name: 'Apri NC-2026-0001 Frigo aperto' });
    expect(voci).toHaveLength(2);
    const voce = voci.find((v) => !tabella.contains(v));
    if (!voce) throw new Error('riga del telefono non trovata');
    expect(within(voce).getByText('Aperta')).toBeDefined();
    expect(within(voce).getByText('Maggiore')).toBeDefined();
    // Quante sono, in tutto e per stato; la vista di partenza è «Da gestire».
    expect(screen.getByText('1 non conformità')).toBeDefined();
    expect(
      within(screen.getByRole('list', { name: 'Per stato' })).getByText('1 aperta'),
    ).toBeDefined();
    const viste = screen.getByRole('group', { name: 'Quali mostrare' });
    expect(
      within(viste).getByRole('button', { name: 'Da gestire' }).getAttribute('aria-pressed'),
    ).toBe('true');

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
        id: expect.any(String) as string,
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
    // F-266: il riepilogo porta stato, gravità, i passi e il responsabile.
    const riepilogo = screen.getByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getByText('Maggiore')).toBeDefined();
    expect(within(riepilogo).getByText('non assegnato')).toBeDefined();
    const passi = within(riepilogo).getByRole('list', { name: 'A che punto è' });
    // Nessun elemento dell'indicatore ha per testo il solo nome di uno stato: «Chiusa» da solo è
    // dell'etichetta di stato, e gli E2E lo aspettano per sapere che la chiusura è avvenuta.
    const testi = [...passi.querySelectorAll('*')].map((e) => (e.textContent ?? '').trim());
    for (const nome of ['Aperta', 'In trattamento', 'In verifica', 'Chiusa']) {
      expect(testi).not.toContain(nome);
    }
    expect(within(passi).getAllByRole('listitem')).toHaveLength(4);
    const passoAttuale = () =>
      within(passi)
        .getAllByRole('listitem')
        .filter((p) => p.getAttribute('aria-current') === 'step')
        .map((p) => p.textContent);
    expect(passoAttuale()).toEqual(['Aperta stato attuale']);
    // Le azioni dello stato attuale: una sola in evidenza, l'annullamento è secondario.
    const azioni = screen.getByRole('region', { name: 'Cambia stato' });
    expect(
      within(azioni)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Prendi in trattamento', 'Annulla la non conformità']);

    fireEvent.change(within(azioni).getByLabelText('Nota (facoltativa)'), {
      target: { value: 'Tecnico chiamato' },
    });
    fireEvent.click(within(azioni).getByRole('button', { name: 'Prendi in trattamento' }));
    expect(await within(storico).findByText('Da “Aperta” a “In trattamento”')).toBeDefined();
    expect(within(storico).getByText('Tecnico chiamato')).toBeDefined();
    expect(within(azioni).getByRole('button', { name: 'Manda in verifica' })).toBeDefined();
    expect(within(azioni).queryByRole('button', { name: 'Prendi in trattamento' })).toBeNull();
    expect(passoAttuale()).toEqual(['In trattamento stato attuale']);
    expect(within(passi).getByText('fatto')).toBeDefined();
    expect(corpi.at(-1)).toEqual({
      k: `POST /nc/${N1}/transizioni`,
      corpo: { a: 'in_trattamento', nota: 'Tecnico chiamato' },
    });

    fireEvent.click(within(riepilogo).getByRole('button', { name: 'Assegna a me' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PATCH /nc/${N1}`,
        corpo: { responsabileId: me.utente.id },
      });
    });
    // Assegnata: il nome compare nel riepilogo e il pulsante non serve più.
    expect(await within(riepilogo).findByText('Ahmed')).toBeDefined();
    expect(within(riepilogo).queryByRole('button', { name: 'Assegna a me' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Causa'), { target: { value: 'Guarnizione usurata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText('Modifiche salvate.')).toBeDefined();
    // F-401: solo il campo cambiato, con il valore letto (per riconoscere le modifiche altrui).
    expect(corpi.at(-1)?.corpo).toEqual({ causa: 'Guarnizione usurata', prima: { causa: null } });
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
    // Lo stato compare nel riepilogo due volte: l'etichetta e l'ultimo dei passi, tutti fatti.
    const riepilogo = await screen.findByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getAllByText('Chiusa')).toHaveLength(2);
    const passi = within(riepilogo).getByRole('list', { name: 'A che punto è' });
    expect(within(passi).getAllByText('fatto')).toHaveLength(4);
    expect(screen.queryByRole('region', { name: 'Cambia stato' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Assegna a me' })).toBeNull();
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

    const { router } = await apriPagina(`/t/${T}/nc`);
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: 'Togli i filtri' })).toBeNull();
    // F-270: in questa larghezza i filtri stanno nel pannellino «Filtri» della barra.
    fireEvent.click(screen.getByRole('button', { name: /^Filtri/ }));
    fireEvent.change(await screen.findByLabelText('Gravità'), { target: { value: G1 } });
    fireEvent.change(screen.getByLabelText('Rilevate dal'), { target: { value: '2026-01-01' } });
    // F-266: nessun risultato con i filtri, detto in modo diverso dall'elenco vuoto.
    expect(await screen.findByText('Nessuna non conformità con questi filtri.')).toBeDefined();
    expect(screen.queryByText('Nessuna non conformità da gestire in questa sede.')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ gravita: G1, dal: '2026-01-01' });
    });
    // «Togli i filtri» svuota gravità e periodo, lascia la vista e riporta l'elenco.
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    expect(await screen.findByRole('table')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    expect((screen.getByLabelText('Gravità') as HTMLSelectElement).value).toBe('');
    expect((screen.getByLabelText('Rilevate dal') as HTMLInputElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Togli i filtri' })).toBeNull();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  it('F-266: la vista parte dall’URL; elenco vuoto con testo utile e invito a chi può', async () => {
    rispondi('scrittura');
    const { router } = await apriPagina(`/t/${T}/nc?vista=tutte&altro=x`);
    const viste = await screen.findByRole('group', { name: 'Quali mostrare' });
    expect(within(viste).getByRole('button', { name: 'Tutte' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(await screen.findByText('Nessuna non conformità in questa sede.')).toBeDefined();
    expect(screen.getByText(/Per aprirne una usa «Nuova non conformità»\.$/)).toBeDefined();
    expect(screen.getByText('0 non conformità')).toBeDefined();
    expect(screen.queryByRole('list', { name: 'Per stato' })).toBeNull();

    // Passando a «Da gestire» l'URL torna senza parametri e l'elenco è quello delle attive.
    fireEvent.click(within(viste).getByRole('button', { name: 'Da gestire' }));
    expect(await screen.findByRole('table')).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
    cleanup();

    // Chi non può aprirne non vede né il pulsante né l'invito.
    corrente = nc({ stato: 'chiusa' });
    rispondi('lettura');
    await apriPagina(`/t/${T}/nc?vista=tutte`);
    expect(await screen.findByText('Nessuna non conformità in questa sede.')).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Nuova non conformità' })).toBeNull();
    expect(screen.queryByText(/Per aprirne una usa/)).toBeNull();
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

describe('invii ripetuti, bozze e due schede (F-401)', () => {
  it('tre tocchi rapidi aprono una sola NC con l’id deciso qui; la bozza torna dopo la ricarica', async () => {
    rispondi('scrittura');
    await apriPagina(`/t/${T}/nc/nuova`);
    fireEvent.change(await screen.findByLabelText('Titolo'), {
      target: { value: 'Frigo aperto' },
    });
    fireEvent.change(screen.getByLabelText('Descrizione'), { target: { value: 'Di notte' } });
    // Ricarica a metà: il modulo riparte con quello che era scritto (stesso id).
    cleanup();
    await apriPagina(`/t/${T}/nc/nuova`);
    expect(await screen.findByText(/Abbiamo ripreso quello che avevi scritto/)).toBeDefined();
    expect((screen.getByLabelText('Titolo') as HTMLInputElement).value).toBe('Frigo aperto');
    expect((screen.getByLabelText('Descrizione') as HTMLTextAreaElement).value).toBe('Di notte');

    const apri = screen.getByRole('button', { name: 'Apri la non conformità' });
    fireEvent.click(apri);
    fireEvent.click(apri);
    fireEvent.click(apri);
    expect(await screen.findByRole('heading', { level: 1, name: 'NC-2026-0001' })).toBeDefined();
    const aperture = corpi.filter((c) => c.k === `POST /sedi/${S}/nc`);
    expect(aperture).toHaveLength(1);
    expect(aperture[0]?.corpo).toMatchObject({ id: expect.any(String) as string });
    // Salvata: la bozza non c'è più.
    cleanup();
    await apriPagina(`/t/${T}/nc/nuova`);
    expect((await screen.findByLabelText<HTMLInputElement>('Titolo')).value).toBe('');
    expect(screen.queryByText(/Abbiamo ripreso/)).toBeNull();
  });

  it('commento con doppio clic: un solo invio, con la chiave', async () => {
    rispondi();
    await apriPagina(`/t/${T}/nc/${N1}`);
    const sezione = await screen.findByRole('region', { name: 'Commenti e allegati' });
    fireEvent.change(within(sezione).getByLabelText('Commento'), { target: { value: 'Visto' } });
    const aggiungi = within(sezione).getByRole('button', { name: 'Aggiungi il commento' });
    fireEvent.click(aggiungi);
    fireEvent.click(aggiungi);
    await waitFor(() => {
      expect(corpi.filter((c) => c.k === `POST /nc/${N1}/commenti`)).toEqual([
        {
          k: `POST /nc/${N1}/commenti`,
          corpo: { testo: 'Visto', chiave: expect.any(String) as string },
        },
      ]);
    });
  });

  it('modificata in un’altra scheda: avviso chiaro, niente «Modifiche salvate», si ricarica a richiesta', async () => {
    rispondi();
    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      init?.method === 'PATCH'
        ? Promise.resolve(
            json(
              {
                errore: {
                  codice: 'MODIFICATA_NEL_FRATTEMPO',
                  messaggio: 'La non conformità è stata modificata nel frattempo',
                },
              },
              409,
            ),
          )
        : (base?.(url, init) ?? Promise.reject(new Error('mock'))),
    );
    await apriPagina(`/t/${T}/nc/${N1}`);
    fireEvent.change(await screen.findByLabelText('Causa'), { target: { value: 'Usura' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva' }));
    expect(await screen.findByText(/sono stati modificati nel frattempo/)).toBeDefined();
    expect(screen.queryByText('Modifiche salvate.')).toBeNull();
    // I dati dell'altra scheda arrivano solo quando lo si chiede.
    corrente = { ...corrente, causa: 'Guarnizione', aggiornataIl: '2026-01-15T09:00:00.000Z' };
    fireEvent.click(screen.getByRole('button', { name: 'Carica i dati aggiornati' }));
    await waitFor(() => {
      expect((screen.getByLabelText('Causa') as HTMLTextAreaElement).value).toBe('Guarnizione');
    });
    expect(screen.queryByText(/sono stati modificati nel frattempo/)).toBeNull();
  });
});
