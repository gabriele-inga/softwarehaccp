/** Avvio guidato di una nuova azienda (F-025). */
import { FUNZIONALITA, pacchettoTipologia } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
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

const NUOVA = 'a9000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let corpi: { k: string; corpo: unknown }[] = [];
let sedi: object[] = [];
/** Regione salvata nel profilo regionale e risposta al salvataggio (collaudo A-03). */
let regioneSalvata: string | null = null;
let rispostaRegione: () => Response = () => json({ regione: 'toscana' });
function rispondi() {
  const ctx = { ...contesto, ruolo: 'admin', sedi: '*' };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi }),
      'POST /sedi': () => {
        sedi = [{ ...sede, id: NUOVA, nome: 'Via Garibaldi 5' }];
        return json(sedi[0], 201);
      },
      [`POST /sedi/${NUOVA}/locali`]: () =>
        json(
          {
            id: 'b9000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            sedeId: NUOVA,
            nome: 'x',
            ordine: 0,
            archiviato: false,
          },
          201,
        ),
      'POST /inviti': () =>
        json(
          {
            id: 'c9000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            email: 'consulente@esempio.it',
            ruolo: 'consulente',
            tutteLeSedi: true,
            sedi: [],
            scadeIl: '2026-12-01T10:00:00.000Z',
            scaduto: false,
          },
          201,
        ),
      'GET /template-registro': () =>
        json({
          template: [
            {
              codice: 'temperatura',
              tipo: 'temperatura',
              nome: 'Temperatura di frigoriferi e congelatori',
              campi: [],
            },
            { codice: 'pulizia', tipo: 'pulizia', nome: 'Pulizia e sanificazione', campi: [] },
          ],
        }),
      'GET /modelli-registro': () => json({ modelli: [] }),
      'POST /modelli-registro/da-template': () => json({}, 201),
      'GET /procedure': () => json({ procedure: [], puoScrivere: true }),
      'POST /procedure': () => json({}, 201),
      'GET /profilo-regionale': () => json({ regione: regioneSalvata, adempimenti: [] }),
      'PUT /profilo-regionale': () => rispostaRegione(),
    };
    const g = mappa[k];
    return g
      ? Promise.resolve(g())
      : Promise.resolve(json({ errore: { codice: 'NON_TROVATO', messaggio: 'x' } }, 404));
  });
}
beforeEach(() => {
  corpi = [];
  sedi = [];
  regioneSalvata = null;
  rispostaRegione = () => json({ regione: 'toscana' });
});

describe('avvio guidato', () => {
  it('quattro passi: azienda, sede con locali, inviti, registri senza valori', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}`);
    expect(await screen.findByText('Passo 1 di 4')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Sedi e locali' })).toBeDefined();
    expect((screen.getByRole('button', { name: 'Avanti' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.change(screen.getByLabelText('Nome della sede'), {
      target: { value: 'Via Garibaldi 5' },
    });
    fireEvent.change(screen.getByLabelText('Locali o aree (facoltativi)'), {
      target: { value: 'Cucina, Sala' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la sede' }));
    await waitFor(() => {
      expect(corpi.filter((c) => c.k === `POST /sedi/${NUOVA}/locali`).map((c) => c.corpo)).toEqual(
        [{ nome: 'Cucina' }, { nome: 'Sala' }],
      );
    });
    // Riprendibile: il passo è ricordato per l'azienda.
    expect(localStorage.getItem(`haccp.avvio.${T}`)).toBe('2');
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Avanti' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'consulente@esempio.it' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invia l’invito' }));
    expect(await screen.findByText('Invito inviato a: consulente@esempio.it')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(
      await screen.findByText(/Limiti e frequenze devono essere definiti dal tuo consulente/),
    ).toBeDefined();
    fireEvent.click(await screen.findByLabelText('Temperatura di frigoriferi e congelatori'));
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Termina e vai alla pagina iniziale' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /modelli-registro/da-template')?.corpo).toEqual({
        codice: 'temperatura',
      });
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}`);
    });
  });

  it('la tipologia preseleziona registri e procedure del pacchetto, modificabili (F-104)', async () => {
    rispondi();
    localStorage.setItem(`haccp.avvio.${T}`, '4');
    await apriPagina(`/t/${T}/avvio`);
    const tipo = await screen.findByLabelText('Tipo di attività');
    // Senza tipologia nessuna proposta e nessuna procedura.
    expect(screen.queryByRole('group', { name: 'Procedure da adottare in bozza' })).toBeNull();
    fireEvent.change(tipo, { target: { value: 'bar' } });
    expect(
      await screen.findByRole('group', { name: 'Procedure da adottare in bozza' }),
    ).toBeDefined();
    expect(screen.getByLabelText('Temperatura di frigoriferi e congelatori')).toHaveProperty(
      'checked',
      true,
    );
    expect(screen.getByLabelText('Somministrazione')).toHaveProperty('checked', true);
    expect(screen.getByLabelText('Cottura')).toHaveProperty('checked', false);
    // Si toglie una voce proposta.
    fireEvent.click(screen.getByLabelText('Igiene personale'));
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Termina e vai alla pagina iniziale' }));
    const attese = pacchettoTipologia('bar').procedure.filter((c) => c !== 'igiene-personale');
    await waitFor(() => {
      expect(corpi.filter((c) => c.k === 'POST /procedure').map((c) => c.corpo)).toEqual(
        attese.map((modelloCodice) => ({ modelloCodice, sedeId: null })),
      );
    });
    // I registri partono prima delle procedure, che li trovano già attivi.
    const ordine = corpi.map((c) => c.k);
    expect(ordine.indexOf('POST /modelli-registro/da-template')).toBeLessThan(
      ordine.indexOf('POST /procedure'),
    );
  });

  it('passo 3: email scritta male segnalata sul campo, senza invio (collaudo M-11)', async () => {
    rispondi();
    localStorage.setItem(`haccp.avvio.${T}`, '3');
    await apriPagina(`/t/${T}/avvio`);
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'consulente@' } });
    fireEvent.click(screen.getByRole('button', { name: 'Invia l’invito' }));
    expect(await screen.findByText(/L’email non è scritta correttamente/)).toBeDefined();
    expect(corpi.filter((c) => c.k === 'POST /inviti')).toEqual([]);
  });

  describe('Regione al passo 1 (collaudo A-03)', () => {
    const salvataggi = () => corpi.filter((c) => c.k === 'PUT /profilo-regionale');

    it('«Avanti» salva la Regione scelta e passa al passo 2', async () => {
      rispondi();
      await apriPagina(`/t/${T}/avvio`);
      fireEvent.change(await screen.findByLabelText('Regione o Provincia autonoma'), {
        target: { value: 'toscana' },
      });
      // Il pulsante separato non c'è più: basta «Avanti».
      expect(screen.queryByRole('button', { name: 'Salva la Regione' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Sedi e locali' })).toBeDefined();
      expect(salvataggi().map((c) => c.corpo)).toEqual([{ regione: 'toscana' }]);
    });

    it('senza cambi rispetto alla Regione salvata «Avanti» non salva nulla', async () => {
      regioneSalvata = 'lazio';
      rispondi();
      await apriPagina(`/t/${T}/avvio`);
      const scelta = (await screen.findByLabelText(
        'Regione o Provincia autonoma',
      )) as HTMLSelectElement;
      expect(scelta.value).toBe('lazio');
      fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
      expect(await screen.findByRole('heading', { level: 1, name: 'Sedi e locali' })).toBeDefined();
      expect(salvataggi()).toEqual([]);
    });

    it('se il salvataggio fallisce resta sul passo 1 con l’errore', async () => {
      rispostaRegione = () => json({ errore: { codice: 'ERRORE_INTERNO', messaggio: 'x' } }, 500);
      rispondi();
      await apriPagina(`/t/${T}/avvio`);
      fireEvent.change(await screen.findByLabelText('Regione o Provincia autonoma'), {
        target: { value: 'toscana' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
      expect(await screen.findByRole('alert')).toBeDefined();
      expect(salvataggi()).toHaveLength(1);
      expect(screen.getByText('Passo 1 di 4')).toBeDefined();
      expect(screen.queryByRole('heading', { level: 1, name: 'Sedi e locali' })).toBeNull();
    });
  });
});
