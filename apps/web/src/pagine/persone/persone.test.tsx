/** Persone e inviti (F-020): elenco, invito, modifica, accettazione dal link. */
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

const S2 = '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const M1 = 'a10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const M2 = 'a20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const TOKEN = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG';
const membri = [
  {
    id: M1,
    utenteId: me.utente.id,
    nome: 'Marco',
    email: 'a@b.it',
    ruolo: 'admin',
    stato: 'attivo',
    tutteLeSedi: true,
    sedi: [],
    validoAl: null,
    io: true,
  },
  {
    id: M2,
    utenteId: 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
    nome: 'Ahmed',
    email: 'ahmed@esempio.it',
    ruolo: 'dipendente',
    stato: 'attivo',
    tutteLeSedi: false,
    sedi: [S],
    validoAl: null,
    io: false,
  },
];
const tutteF = (livello: string, approvazione = false) =>
  Object.fromEntries(FUNZIONALITA.map((f) => [f, { livello, approvazione }]));
const permessiAhmed = {
  ruolo: 'dipendente',
  predefiniti: { ...tutteF('lettura'), anagrafica: { livello: 'nessuno', approvazione: false } },
  tetti: { ...tutteF('scrittura'), utenti: { livello: 'nessuno', approvazione: false } },
  override: [],
};
let corpi: { k: string; corpo: unknown }[] = [];
let sessione: object | null = me;
/** Risposta a `POST /inviti` diversa da quella riuscita (collaudo M-11). */
let rispostaInvito: (() => Response) | null = null;
function rispondi(ruolo = 'admin', livello = 'gestione') {
  const ctx = {
    ...contesto,
    ruolo,
    permessi: { ...contesto.permessi, utenti: { livello, approvazione: false } },
  };
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const corpo = init?.body ? (JSON.parse(String(init.body)) as unknown) : null;
    if (init?.method && init.method !== 'GET') corpi.push({ k, corpo });
    const mappa: Record<string, () => Response> = {
      'GET /me': () =>
        sessione
          ? json(sessione)
          : json({ errore: { codice: 'NON_AUTENTICATO', messaggio: 'x' } }, 401),
      'GET /contesto': () => json(ctx),
      'GET /sedi?archiviate=false': () =>
        json({ sedi: [sede, { ...sede, id: S2, nome: 'Corso Italia' }] }),
      'GET /sedi': () => json({ sedi: [sede, { ...sede, id: S2, nome: 'Corso Italia' }] }),
      'GET /persone': () =>
        json({
          membri,
          inviti: [
            {
              id: 'b10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              email: 'luca@esempio.it',
              ruolo: 'dipendente',
              tutteLeSedi: true,
              sedi: [],
              scadeIl: '2026-12-01T10:00:00.000Z',
              scaduto: false,
            },
          ],
        }),
      'POST /inviti': () =>
        rispostaInvito?.() ??
        json(
          {
            id: 'b20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            email: 'sara@esempio.it',
            ruolo: 'responsabile_haccp',
            tutteLeSedi: false,
            sedi: [S2],
            scadeIl: '2026-12-01T10:00:00.000Z',
            scaduto: false,
          },
          201,
        ),
      'POST /inviti/b10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/revoca': () => json({}),
      [`PUT /membri/${M2}/pin`]: () => json({}),
      [`PATCH /membri/${M2}`]: () => json({ ...membri[1], sedi: [S2] }),
      [`GET /membri/${M2}/permessi`]: () => json(permessiAhmed),
      [`PUT /membri/${M2}/permessi`]: () =>
        json({ ...permessiAhmed, override: (corpo as { override: unknown[] }).override }),
      [`GET /inviti/${TOKEN}`]: () =>
        json({ azienda: 'Trattoria', ruolo: 'dipendente', email: 'a@b.it', stato: 'valido' }),
      [`POST /inviti/${TOKEN}/accetta`]: () => json({ tenantId: T }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  sessione = me;
  rispostaInvito = null;
});
/** Giorno `AAAA-MM-GG` (ora locale) tra `giorni` giorni. */
function traGiorni(giorni: number): string {
  const d = new Date();
  d.setDate(d.getDate() + giorni);
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** F-270: i moduli stanno nel pannello laterale aperto da un pulsante o dal menu della riga. */
async function apriInvito() {
  fireEvent.click(await screen.findByRole('button', { name: 'Invita una persona' }));
  return screen.findByRole('form', { name: 'Invita una persona' });
}
async function dalMenuDiAhmed(voce: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Altre azioni per Ahmed' }));
  fireEvent.click(await screen.findByRole('button', { name: voce }));
}

describe('persone', () => {
  it('elenco, inviti in attesa, nuovo invito con ruolo e sede, modifica delle sedi', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/persone`);
    const elenco = await screen.findByRole('region', { name: 'Membri' });
    expect(within(elenco).getByText('Marco (tu)')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // Nessuno modifica sé stesso.
    expect(screen.queryByRole('button', { name: 'Modifica Marco' })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Inviti in attesa' })).getByText('luca@esempio.it'),
    ).toBeDefined();

    // F-270: nessun modulo aperto in pagina.
    expect(screen.queryByRole('form')).toBeNull();
    const modulo = await apriInvito();
    fireEvent.change(within(modulo).getByLabelText('Email'), {
      target: { value: 'sara@esempio.it' },
    });
    fireEvent.change(within(modulo).getByLabelText('Ruolo'), {
      target: { value: 'responsabile_haccp' },
    });
    fireEvent.click(within(modulo).getByLabelText('Corso Italia'));
    fireEvent.click(within(modulo).getByRole('button', { name: 'Invia l’invito' }));
    expect(await screen.findByText('Invito inviato a sara@esempio.it.')).toBeDefined();
    expect(corpi[0]).toEqual({
      k: 'POST /inviti',
      corpo: {
        id: expect.any(String) as string,
        email: 'sara@esempio.it',
        ruolo: 'responsabile_haccp',
        tutteLeSedi: false,
        sedi: [S2],
      },
    });

    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Modifica Ahmed' }));
    const modifica = await screen.findByRole('form', { name: 'Modifica Ahmed' });
    fireEvent.click(within(modifica).getByLabelText('Via Roma 1'));
    fireEvent.click(within(modifica).getByLabelText('Corso Italia'));
    fireEvent.click(within(modifica).getByRole('button', { name: 'Salva' }));
    await waitFor(() => {
      expect(corpi.at(-1)).toEqual({
        k: `PATCH /membri/${M2}`,
        corpo: { ruolo: 'dipendente', tutteLeSedi: false, sedi: [S2] },
      });
    });
    expect(await screen.findByText('Ruolo e sedi di Ahmed salvati.')).toBeDefined();
  });

  it('F-270: ricerca, filtro per ruolo e conferme nel pannello', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/persone`);
    const elenco = await screen.findByRole('region', { name: 'Membri' });
    expect(screen.getByText('2 persone')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca persona' }), {
      target: { value: 'ahm' },
    });
    expect(within(elenco).queryByText('Marco (tu)')).toBeNull();
    expect(screen.getByText('1 persona')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(
      within(screen.getByRole('group', { name: 'Filtri' })).getByLabelText('Ruolo'),
      { target: { value: 'admin' } },
    );
    expect(screen.getByText('Nessuna persona con questa ricerca.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));

    await dalMenuDiAhmed('Togli l’accesso a Ahmed');
    const conferma = await screen.findByRole('dialog', { name: 'Togli l’accesso' });
    expect(within(conferma).getByText('Togliere l’accesso all’azienda a Ahmed?')).toBeDefined();
    fireEvent.click(within(conferma).getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(corpi).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Annulla l’invito a luca@esempio.it' }));
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Annulla l’invito' })).getByRole('button', {
        name: 'Annulla l’invito',
      }),
    );
    expect(await screen.findByText('Invito a luca@esempio.it annullato.')).toBeDefined();
    expect(corpi[0]?.k).toBe('POST /inviti/b10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/revoca');
  });

  it('F-270: PIN del tablet dal menu della riga, con il controllo sul campo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/persone`);
    await dalMenuDiAhmed('PIN di Ahmed');
    const modulo = await screen.findByRole('form', { name: 'PIN di Ahmed' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il PIN' }));
    expect(within(modulo).getByText('Il PIN è fatto di 4, 5 o 6 cifre.')).toBeDefined();
    fireEvent.change(within(modulo).getByLabelText('Nuovo PIN (4–6 cifre)'), {
      target: { value: '4321' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva il PIN' }));
    expect(await screen.findByText('PIN salvato.')).toBeDefined();
    expect(corpi).toEqual([{ k: `PUT /membri/${M2}/pin`, corpo: { pin: '4321' } }]);
  });

  it('senza ruolo Amministratore niente "Amministratore" tra i ruoli; senza gestione niente inviti', async () => {
    rispondi('responsabile_haccp');
    await apriPagina(`/t/${T}/impostazioni/persone`);
    const ruolo = within(await apriInvito()).getByLabelText('Ruolo');
    expect(within(ruolo).queryByText('Amministratore')).toBeNull();
    cleanup();
    rispondi('responsabile_haccp', 'lettura');
    await apriPagina(`/t/${T}/impostazioni/persone`);
    await screen.findByRole('region', { name: 'Membri' });
    expect(screen.queryByRole('button', { name: 'Invita una persona' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Modifica Ahmed' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Altre azioni per Ahmed' })).toBeNull();
  });

  it('link dell’invito: senza accesso propone account e accesso; con la stessa email accetta', async () => {
    sessione = null;
    rispondi();
    await apriPagina(`/invito?token=${TOKEN}`);
    expect(await screen.findByText('Trattoria ti invita con il ruolo «Dipendente».')).toBeDefined();
    expect(
      (await screen.findByRole('link', { name: 'Crea l’account' })).getAttribute('href'),
    ).toContain('email=a%40b.it');
    cleanup();
    sessione = me;
    rispondi();
    const { router } = await apriPagina(`/invito?token=${TOKEN}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Accetta l’invito' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}`);
    });
  });

  it('permessi (F-021): matrice per tutte le sedi o per una, entro il tetto', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/persone`);
    await dalMenuDiAhmed('Permessi di Ahmed');
    const matrice = await screen.findByRole('form', { name: 'Permessi di Ahmed' });
    const anagrafica = await within(matrice).findByLabelText(
      'Permesso su Azienda, sedi, addetti, fornitori',
    );
    // Oltre il tetto (gestione) non si può scegliere.
    expect(within(anagrafica).queryByRole('option', { name: 'Gestione' })).toBeNull();
    fireEvent.change(anagrafica, { target: { value: 'lettura' } });
    fireEvent.change(within(matrice).getByLabelText('Valgono per'), { target: { value: S2 } });
    fireEvent.change(within(matrice).getByLabelText('Permesso su Registri'), {
      target: { value: 'nessuno' },
    });
    fireEvent.click(within(matrice).getByRole('button', { name: 'Salva i permessi' }));
    expect(await screen.findByText('Permessi salvati.')).toBeDefined();
    expect(corpi.find((c) => c.k === `PUT /membri/${M2}/permessi`)?.corpo).toEqual({
      override: [
        { livello: 'lettura', approvazione: false, funzionalita: 'anagrafica', sedeId: null },
        { livello: 'nessuno', approvazione: false, funzionalita: 'registri', sedeId: S2 },
      ],
    });
  });

  it('profili (F-248): «Magazzino» compila le voci entro il tetto e si modifica prima di salvare', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/persone`);
    await dalMenuDiAhmed('Permessi di Ahmed');
    const matrice = await screen.findByRole('form', { name: 'Permessi di Ahmed' });
    const applica = await within(matrice).findByRole('button', { name: 'Applica il profilo' });
    expect((applica as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(matrice).getByLabelText('Parti da un profilo'), {
      target: { value: 'magazzino' },
    });
    fireEvent.click(applica);
    expect(within(matrice).getByRole('status').textContent).toContain('Profilo applicato');
    const spedizioni = within(matrice).getByLabelText('Permesso su Spedizioni');
    expect((spedizioni as HTMLSelectElement).value).toBe('scrittura');
    expect(
      (within(matrice).getByLabelText('Permesso su Food cost') as HTMLSelectElement).value,
    ).toBe('nessuno');
    // Modificabile prima del salvataggio.
    fireEvent.change(within(matrice).getByLabelText('Permesso su Lotti di produzione'), {
      target: { value: 'scrittura' },
    });
    fireEvent.click(within(matrice).getByRole('button', { name: 'Salva i permessi' }));
    expect(await screen.findByText('Permessi salvati.')).toBeDefined();
    const corpo = corpi.find((c) => c.k === `PUT /membri/${M2}/permessi`)?.corpo as {
      override: { funzionalita: string; livello: string; sedeId: string | null }[];
    };
    const livelli = Object.fromEntries(corpo.override.map((v) => [v.funzionalita, v.livello]));
    expect(livelli).toEqual({
      registri: 'scrittura',
      produzione: 'scrittura',
      spedizioni: 'scrittura',
      richiami: 'lettura',
      report: 'lettura',
      food_cost: 'nessuno',
    });
    expect(corpo.override.every((v) => v.sedeId === null)).toBe(true);
  });

  it('invito di un Auditor (F-024) con la fine dell’accesso', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/persone`);
    const modulo = await apriInvito();
    fireEvent.change(within(modulo).getByLabelText('Email'), {
      target: { value: 'ispettore@esempio.it' },
    });
    fireEvent.change(within(modulo).getByLabelText('Ruolo'), { target: { value: 'auditor' } });
    // Sempre più avanti della validità del link d'invito (7 giorni), qualunque sia la data.
    const fine = traGiorni(30);
    fireEvent.change(within(modulo).getByLabelText('Accesso valido fino al'), {
      target: { value: fine },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Invia l’invito' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /inviti')?.corpo).toMatchObject({
        email: 'ispettore@esempio.it',
        ruolo: 'auditor',
        validoAl: new Date(`${fine}T23:59:00`).toISOString(),
      });
    });
  });

  describe('errori dell’invito sul campo (collaudo M-11)', () => {
    const inviti = () => corpi.filter((c) => c.k === 'POST /inviti');
    async function modulo() {
      rispondi();
      await apriPagina(`/t/${T}/impostazioni/persone`);
      return apriInvito();
    }
    const invia = (m: HTMLElement) => {
      fireEvent.click(within(m).getByRole('button', { name: 'Invia l’invito' }));
    };

    it('email vuota o scritta male: messaggio sul campo e nessun invio', async () => {
      const m = await modulo();
      invia(m);
      const email = within(m).getByLabelText('Email');
      expect(await within(m).findByText('Scrivi l’email della persona da invitare.')).toBeDefined();
      expect(email.getAttribute('aria-invalid')).toBe('true');
      fireEvent.change(email, { target: { value: 'sara@esempio' } });
      invia(m);
      expect(await within(m).findByText(/L’email non è scritta correttamente/)).toBeDefined();
      expect(inviti()).toEqual([]);
    });

    it('Auditor senza data o con una data troppo vicina: messaggio sul campo e nessun invio', async () => {
      const m = await modulo();
      fireEvent.change(within(m).getByLabelText('Email'), {
        target: { value: 'ispettore@esempio.it' },
      });
      fireEvent.change(within(m).getByLabelText('Ruolo'), { target: { value: 'auditor' } });
      invia(m);
      expect(
        await within(m).findByText('Per l’Auditor indica fino a quando vale l’accesso.'),
      ).toBeDefined();
      fireEvent.change(within(m).getByLabelText('Accesso valido fino al'), {
        target: { value: traGiorni(-1) },
      });
      invia(m);
      expect(
        await within(m).findByText(/L’invito vale 7 giorni e l’accesso deve finire dopo/),
      ).toBeDefined();
      expect(inviti()).toEqual([]);
    });

    it('errori per campo dell’api accanto al campo; data rifiutata con il messaggio specifico', async () => {
      rispostaInvito = () =>
        json(
          {
            errore: {
              codice: 'VALIDAZIONE',
              messaggio: 'Dati non validi',
              dettagli: { email: ['Email non valida'] },
            },
          },
          400,
        );
      const m = await modulo();
      fireEvent.change(within(m).getByLabelText('Email'), {
        target: { value: 'sara@esempio.it' },
      });
      invia(m);
      expect(await within(m).findByText('Email non valida')).toBeDefined();
      expect(within(m).getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');

      rispostaInvito = () =>
        json({ errore: { codice: 'SCADENZA_NON_VALIDA', messaggio: 'x' } }, 422);
      fireEvent.change(within(m).getByLabelText('Ruolo'), { target: { value: 'auditor' } });
      fireEvent.change(within(m).getByLabelText('Accesso valido fino al'), {
        target: { value: traGiorni(30) },
      });
      invia(m);
      expect(
        await within(m).findByText(/La data «Accesso valido fino al» è troppo vicina/),
      ).toBeDefined();
      expect(
        within(m).getByText(/L’invito vale 7 giorni e l’accesso deve finire dopo/),
      ).toBeDefined();
    });
  });
});
