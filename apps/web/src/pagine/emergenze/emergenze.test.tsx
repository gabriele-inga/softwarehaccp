/** Pulsante di emergenza (F-209). */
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
const TIPO = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const EM = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const EV = 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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
      ragioneSociale: 'Laboratorio',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
const contesto = (registri = 'scrittura', approvazione = false, configura = 'scrittura') => ({
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: {
    ...Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
    ),
    registri: { livello: registri, approvazione },
    config_registri: { livello: configura, approvazione: false },
  },
  capacita: [],
  piano: 'pro',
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
const tipo = {
  id: TIPO,
  nome: 'Guasto del freddo',
  descrizione: null,
  passi: [
    { testo: 'Sposta gli alimenti', responsabile: 'Cuoco' },
    { testo: 'Chiama il tecnico', responsabile: null },
  ],
  contatti: 'Tecnico 000 (demo)',
  gravitaId: null,
  ruoliAvviso: ['responsabile_haccp'],
  tracciabilita: false,
  attivo: true,
};
const dettaglio = (passiFatti: number[] = []) => ({
  id: EM,
  sedeId: S,
  tipoId: TIPO,
  nomeTipo: 'Guasto del freddo',
  motivo: 'Cella a 12 °C',
  tracciabilita: false,
  ncId: NC,
  ncCodice: 'NC-2026-0001',
  attivataDa: 'Ahmed',
  attivataIl: '2026-12-12T08:00:00.000Z',
  chiusaDa: null,
  chiusaIl: null,
  esito: null,
  passiFatti,
  numeroPassi: 2,
  passi: tipo.passi,
  contatti: tipo.contatti,
  eventi: [
    {
      id: EV,
      il: '2026-12-12T08:00:00.000Z',
      utente: 'Ahmed',
      tipo: 'attivazione',
      passo: null,
      testo: 'Cella a 12 °C',
      fileId: null,
    },
  ],
});

let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(registri = 'scrittura', approvazione = false, configura = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto(registri, approvazione, configura)),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /emergenze/tipi': () => json({ tipi: [tipo] }),
      'GET /gravita-nc': () => json({ gravita: [] }),
      [`GET /sedi/${S}/emergenze`]: () => json({ emergenze: [] }),
      [`POST /sedi/${S}/emergenze`]: () => json(dettaglio(), 201),
      [`GET /sedi/${S}/emergenze/${EM}`]: () => json(dettaglio()),
      [`POST /sedi/${S}/emergenze/${EM}/eventi`]: () => json(dettaglio([0]), 201),
      [`POST /sedi/${S}/emergenze/${EM}/chiusura`]: () => json(dettaglio()),
      'POST /emergenze/tipi': () => json({ ...tipo, nome: 'Blackout' }, 201),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
});

describe('emergenze', () => {
  it('attivazione in due passaggi, poi passi della procedura', async () => {
    rispondi();
    await apriPagina(`/t/${T}/emergenze`);
    expect(await screen.findByRole('link', { name: 'Emergenza' })).toBeDefined();
    await screen.findByRole('option', { name: 'Guasto del freddo' });
    fireEvent.change(screen.getByLabelText('Tipo di emergenza'), { target: { value: TIPO } });
    fireEvent.change(screen.getByLabelText('Cosa sta succedendo'), {
      target: { value: 'Cella a 12 °C' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    // Primo passaggio fatto: niente è stato inviato.
    expect(corpi).toEqual([]);
    const conferma = screen.getByRole('alertdialog');
    expect(conferma.textContent).toContain('«Guasto del freddo»');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(conferma).getByRole('button', { name: 'Sì, attiva l’emergenza' }));
    await waitFor(() => {
      expect(corpi).toEqual([
        {
          k: `POST /sedi/${S}/emergenze`,
          corpo: { tipoId: TIPO, motivo: 'Cella a 12 °C', conferma: true },
        },
      ]);
    });
    // Dettaglio: passi, contatti, NC, cronologia.
    expect(await screen.findByText('1. Sposta gli alimenti')).toBeDefined();
    expect(screen.getByText('Responsabile: Cuoco')).toBeDefined();
    expect(screen.getByText('Tecnico 000 (demo)')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Non conformità NC-2026-0001' })).toBeDefined();
    expect(within(screen.getByTestId('timeline')).getByText('Emergenza attivata')).toBeDefined();
    // Senza approvazione niente chiusura.
    expect(screen.queryByRole('button', { name: 'Chiudi l’emergenza' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Segna come fatto: Sposta gli alimenti' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `POST /sedi/${S}/emergenze/${EM}/eventi`,
        corpo: { tipo: 'passo', passo: 0, testo: null },
      });
    });
  });

  it('annulla al secondo passaggio; in sola lettura niente attivazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/emergenze`);
    await screen.findByRole('option', { name: 'Guasto del freddo' });
    fireEvent.change(screen.getByLabelText('Tipo di emergenza'), { target: { value: TIPO } });
    fireEvent.change(screen.getByLabelText('Cosa sta succedendo'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.getByRole('button', { name: 'Avanti' })).toBeDefined();
    expect(corpi).toEqual([]);
    cleanup();
    rispondi('lettura');
    await apriPagina(`/t/${T}/emergenze`);
    expect(await screen.findByText('Nessuna emergenza registrata.')).toBeDefined();
    expect(screen.queryByLabelText('Tipo di emergenza')).toBeNull();
  });

  it('F-270: i tipi di emergenza si aprono dalle azioni dell’intestazione', async () => {
    rispondi('scrittura', true);
    await apriPagina(`/t/${T}/emergenze`);
    fireEvent.click(await screen.findByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('link', { name: 'Tipi di emergenza' }).getAttribute('href')).toBe(
      `/t/${T}/emergenze/tipi`,
    );
    // L'attivazione resta aperta in pagina: è un'emergenza.
    expect(screen.getByLabelText('Tipo di emergenza')).toBeDefined();
  });

  it('F-270: con l’approvazione si chiude dal pannello, con un esito', async () => {
    rispondi('scrittura', true);
    const { router } = await apriPagina(`/t/${T}/emergenze/${EM}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Guasto del freddo' }),
    ).toBeDefined();
    // Stato e contatti stanno nel riepilogo, prima dei passi nel documento.
    const riepilogo = screen.getByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getByText('In corso')).toBeDefined();
    expect(within(riepilogo).getByText('Tecnico 000 (demo)')).toBeDefined();
    const passi = screen.getByRole('region', { name: 'Passi' });
    expect(
      riepilogo.compareDocumentPosition(passi) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(passi).getByText('0 di 2 passi fatti')).toBeDefined();

    fireEvent.click(within(riepilogo).getByRole('button', { name: 'Chiudi l’emergenza' }));
    const modulo = screen.getByRole('form', { name: 'Chiudi l’emergenza' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Chiudi l’emergenza' }));
    expect(within(modulo).getByText('Scrivi com’è andata a finire')).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(within(modulo).getByLabelText('Esito'), {
      target: { value: 'Cella riparata' },
    });
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(within(modulo).getByRole('button', { name: 'Chiudi l’emergenza' }));
    expect(await screen.findByText('Emergenza chiusa.')).toBeDefined();
    expect(corpi).toEqual([
      { k: `POST /sedi/${S}/emergenze/${EM}/chiusura`, corpo: { esito: 'Cella riparata' } },
    ]);
    expect(screen.queryByRole('form', { name: 'Chiudi l’emergenza' })).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: 'Torna alle emergenze' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}/emergenze`);
    });
  });

  it('tipi: proposta, passi, ruoli da avvisare', async () => {
    rispondi('scrittura', true);
    await apriPagina(`/t/${T}/emergenze/tipi`);
    expect(await screen.findByTestId('tipo-emergenza')).toBeDefined();
    expect(screen.getByText('1 tipo')).toBeDefined();
    // Nessun modulo né proposta in pagina: si parte da «Nuovo tipo».
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo tipo' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo tipo' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva' }));
    expect(within(modulo).getByText('Scrivi il nome del tipo')).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(within(modulo).getByLabelText('Proposta di partenza'), {
      target: { value: 'Guasto del freddo o blackout' },
    });
    expect((within(modulo).getByLabelText('Nome') as HTMLInputElement).value).toBe(
      'Guasto del freddo o blackout',
    );
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi un passo' }));
    fireEvent.change(within(modulo).getByLabelText('Passo 1'), {
      target: { value: 'Controlla la temperatura' },
    });
    fireEvent.click(within(modulo).getByLabelText('Consulente'));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: 'POST /emergenze/tipi',
        corpo: {
          nome: 'Guasto del freddo o blackout',
          descrizione: null,
          passi: [{ testo: 'Controlla la temperatura', responsabile: null }],
          contatti: null,
          gravitaId: null,
          ruoliAvviso: ['responsabile_haccp', 'consulente'],
          tracciabilita: false,
          attivo: true,
        },
      });
    });
    expect(await screen.findByText('Tipo salvato.')).toBeDefined();
  });

  it('F-270: chiudere il modulo senza salvare non dice «Tipo salvato.»', async () => {
    rispondi('scrittura', true);
    await apriPagina(`/t/${T}/emergenze/tipi`);
    fireEvent.click(await screen.findByRole('button', { name: 'Modifica Guasto del freddo' }));
    const modulo = screen.getByRole('form', { name: 'Modifica Guasto del freddo' });
    expect((within(modulo).getByLabelText('Passo 2') as HTMLInputElement).value).toBe(
      'Chiama il tecnico',
    );
    // Le proposte servono solo a chi parte da zero.
    expect(within(modulo).queryByLabelText('Proposta di partenza')).toBeNull();
    fireEvent.click(within(modulo).getByRole('button', { name: 'Annulla' }));
    await waitFor(() => {
      expect(screen.queryByRole('form')).toBeNull();
    });
    expect(screen.queryByText('Tipo salvato.')).toBeNull();
    expect(corpi).toEqual([]);
  });

  it('F-270: senza permesso di configurare i tipi si consultano soltanto', async () => {
    rispondi('scrittura', false, 'lettura');
    await apriPagina(`/t/${T}/emergenze/tipi`);
    const tipoLetto = await screen.findByTestId('tipo-emergenza');
    expect(tipoLetto.textContent).toContain('2 passi');
    expect(screen.queryByRole('button', { name: 'Nuovo tipo' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Modifica / })).toBeNull();
  });
});
