// @vitest-environment jsdom
/** F-351 dentro l'app intera: dove finisce il testo scritto a metà, e la pagina Promemoria. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { queryScheda } from '../../api/query.js';
import { it as testi } from '../../i18n/it.js';
import { lavoro as t } from '../../i18n/lavoro.js';
import { apri, NON_AUTENTICATO, servizioFinto, SESSIONE } from '../../test/aiuti.js';
import {
  elencoPromemoria,
  etichettaUsata,
  ID_ALTRO,
  LAVORO_VUOTO,
  nota,
  note,
  OPERATORI,
  promemoria,
} from '../../test/lavoro.js';
import { ID, NOME, referente, scheda, utilizzo } from '../../test/scheda.js';

const B = '00000000-0000-4000-8000-000000000002';
const NOTE = `/api/aziende/${ID}/note`;
const servizio = () =>
  servizioFinto({
    'GET /api/sessione': { corpo: SESSIONE },
    'GET /api/operatori': OPERATORI,
    [`GET /api/aziende/${ID}`]: scheda(),
    [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
    ...LAVORO_VUOTO,
    [`GET ${NOTE}`]: note([nota()]),
    [`GET /api/aziende/${B}`]: scheda({ azienda: { id: B, ragioneSociale: 'Azienda B' } }),
    [`GET /api/aziende/${B}/utilizzo?periodo=30`]: utilizzo(),
    [`GET /api/aziende/${B}/note`]: note([]),
    [`GET /api/promemoria?aziendaId=${B}`]: elencoPromemoria([]),
  });
const titolo = (name: string) => screen.findByRole('heading', { level: 1, name });
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const campo = (nome: string) => screen.getByLabelText<HTMLTextAreaElement>(nome);
const scrivi = (nome: string, value: string) => {
  fireEvent.change(campo(nome), { target: { value } });
};
const aperta = async () => {
  const s = servizio();
  const app = apri(`/aziende/${ID}`);
  await screen.findByText('Ha chiamato il titolare.');
  return { s, ...app };
};

describe('testo scritto a metà nella scheda', () => {
  it.each(['nuova', 'in modifica'])(
    'sessione finita con una nota %s: chi entra dopo non la ritrova',
    async (quale) => {
      const { s, router, queryClient } = await aperta();
      const nuova = quale === 'nuova';
      if (!nuova) premi(t.comune.modifica);
      scrivi(nuova ? t.note.nuova : t.note.testo, 'Testo riservato');
      s.imposta(`POST ${NOTE}`, NON_AUTENTICATO);
      s.imposta('PUT /api/note/n1', NON_AUTENTICATO);
      premi(nuova ? t.note.salva : t.comune.salva);
      await screen.findByText(testi.accesso.sessioneScaduta);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(router.state.location.href).not.toContain('riservato');
      expect(queryClient.getMutationCache().getAll()).toEqual([]);
      await act(() => router.navigate({ to: '/aziende/$id', params: { id: ID } }));
      await screen.findByText('Ha chiamato il titolare.');
      expect(campo(t.note.nuova).value).toBe('');
      expect(document.body.innerHTML).not.toContain('riservato');
    },
  );

  it('da un’azienda all’altra: prima si chiede, e nell’altra il campo è vuoto', async () => {
    const { s, router } = await aperta();
    // B è già stata letta: si disegna subito, senza l'attesa che svuoterebbe comunque la pagina.
    await act(() => router.navigate({ to: '/aziende/$id', params: { id: B } }));
    await screen.findByText(t.note.vuota);
    await act(() => router.navigate({ to: '/aziende/$id', params: { id: ID } }));
    await screen.findByText('Ha chiamato il titolare.');
    scrivi(t.note.nuova, 'Solo per la prima');
    void act(() => void router.navigate({ to: '/aziende/$id', params: { id: B } }));
    const domanda = await screen.findByRole('dialog', { name: t.comune.uscita.conferma });
    expect(router.state.location.pathname).toBe(`/aziende/${ID}`);
    fireEvent.click(within(domanda).getByRole('button', { name: t.comune.uscita.esci }));
    await titolo('Azienda B');
    await screen.findByText(t.note.vuota);
    expect(campo(t.note.nuova).value).toBe('');
    expect(document.body.innerHTML).not.toContain('Solo per la prima');
    expect(s.verso(`POST /api/aziende/${B}/note`)).toHaveLength(0);
  });

  it('i numeri nuovi non chiudono un modulo aperto né svuotano la nota', async () => {
    const { s, queryClient } = await aperta();
    scrivi(t.note.nuova, 'Sto scrivendo');
    premi(t.promemoria.di(t.comune.modifica, 'Referente Uno'));
    scrivi(t.referenti.ruolo, 'Direttore');
    s.imposta(
      `GET /api/aziende/${ID}`,
      scheda({
        calcolatoIl: '2026-12-21T12:00:00.000Z',
        // Intanto l'altro titolare ha messo un'altra persona per prima.
        referenti: [
          referente({ id: 'r2', nome: 'Referente Due' }),
          referente({ principale: false }),
        ],
      }),
    );
    await act(() => queryClient.invalidateQueries({ queryKey: queryScheda(ID).queryKey }));
    await waitFor(() => {
      expect(screen.getAllByText('Referente Due').length).toBeGreaterThan(0);
    });
    expect(campo(t.referenti.ruolo).value).toBe('Direttore');
    expect(campo(t.note.nuova).value).toBe('Sto scrivendo');
  });

  it('girare il telefono non cancella il testo né chiude i moduli', async () => {
    let largo = false;
    const ascoltatori = new Set<() => void>();
    vi.stubGlobal('matchMedia', () => ({
      get matches() {
        return largo;
      },
      addEventListener: (_: string, f: () => void) => ascoltatori.add(f),
      removeEventListener: (_: string, f: () => void) => ascoltatori.delete(f),
    }));
    await aperta();
    scrivi(t.note.nuova, 'Sto scrivendo');
    premi(t.commerciale.modifica);
    scrivi(t.commerciale.stato, 'perso');
    act(() => {
      largo = true;
      ascoltatori.forEach((f) => {
        f();
      });
    });
    expect(ascoltatori.size).toBeGreaterThan(0);
    expect(campo(t.commerciale.stato).value).toBe('perso');
    expect(campo(t.note.nuova).value).toBe('Sto scrivendo');
  });
});

describe('scheda e lavoro commerciale', () => {
  it('un referente aggiunto si vede subito anche in «Chi chiamare»', async () => {
    const { s, queryClient } = await aperta();
    s.imposta(`POST /api/aziende/${ID}/referenti`, {
      stato: 201,
      corpo: referente({ id: 'r2', nome: 'Referente Due' }),
    });
    s.imposta(
      `GET /api/aziende/${ID}`,
      scheda({
        referenti: [
          referente({ id: 'r2', nome: 'Referente Due' }),
          referente({ principale: false, versione: 2 }),
        ],
      }),
    );
    premi(t.referenti.aggiungi);
    scrivi(t.referenti.nome, 'Referente Due');
    fireEvent.click(screen.getByLabelText(t.referenti.principale));
    premi(t.comune.salva);
    const chi = within(screen.getByRole('region', { name: testi.scheda.prima.chiChiamare }));
    expect(await chi.findByText('Referente Due')).toBeTruthy();
    // Si rilegge una volta: è cambiata anche la versione di chi era il principale.
    await waitFor(() => {
      const letta = queryClient.getQueryData(queryScheda(ID).queryKey);
      expect(letta?.referenti.map((r) => r.versione)).toEqual([1, 2]);
    });
    expect(s.verso(`GET /api/aziende/${ID}`)).toHaveLength(2);
    s.imposta('PUT /api/referenti/r1', { corpo: referente({ principale: false, versione: 3 }) });
    premi(t.promemoria.di(t.comune.modifica, 'Referente Uno'));
    scrivi(t.referenti.ruolo, 'Direttore');
    premi(t.comune.salva);
    await waitFor(() => {
      expect(s.verso('PUT /api/referenti/r1').map((c) => c.corpo)).toEqual([
        { ruolo: 'Direttore', versione: 2 },
      ]);
    });
  });

  it('da «Prima di chiamare» si arriva al riquadro per modificare, senza cambiare pagina', async () => {
    const { s, router } = await aperta();
    const chi = within(screen.getByRole('region', { name: testi.scheda.prima.chiChiamare }));
    expect(chi.getByText('Referente Uno')).toBeTruthy();
    expect(chi.getByText(t.commerciale.assegnatario)).toBeTruthy();
    const prima = s.chiamate.length;
    // Con una nota a metà non deve chiedere di uscire: si resta qui.
    scrivi(t.note.nuova, 'A metà');
    fireEvent.click(chi.getByRole('button', { name: t.commerciale.vaiAModificare }));
    expect(document.activeElement).toBe(screen.getByRole('region', { name: t.commerciale.titolo }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.href).toBe(`/aziende/${ID}`);
    expect(s.chiamate).toHaveLength(prima);
  });

  it('le letture all’apertura sono una per parte', async () => {
    const { s } = await aperta();
    const dentro = s.chiamate.filter((c) => c.percorso !== '/api/sessione');
    expect(dentro.map((c) => `${c.metodo} ${c.percorso}`).sort()).toEqual(
      [
        `GET /api/aziende/${ID}`,
        `GET ${NOTE}`,
        `GET /api/aziende/${ID}/utilizzo?periodo=30`,
        `GET /api/promemoria?aziendaId=${ID}`,
      ].sort(),
    );
  });

  it('dalle etichette dell’azienda si arriva alla parte giusta delle Impostazioni', async () => {
    const { s, router } = await aperta();
    s.imposta('GET /api/etichette', { corpo: { etichette: [etichettaUsata()] } });
    premi(t.etichette.scegli);
    fireEvent.click(await screen.findByRole('link', { name: t.etichette.gestisci }));
    expect(await screen.findByText(t.etichette.usata(3))).toBeTruthy();
    expect(router.state.location.href).toBe('/impostazioni?parte=etichette');
  });
});

describe('pagina Promemoria', () => {
  it('i filtri stanno nell’indirizzo con il solo identificativo, e si torna indietro', async () => {
    const s = servizio();
    s.imposta('GET /api/promemoria', elencoPromemoria([promemoria()]));
    s.imposta(`GET /api/promemoria?assegnatarioId=${ID_ALTRO}`, elencoPromemoria([]));
    const { router } = apri('/promemoria');
    expect((await screen.findByRole('link', { name: NOME })).getAttribute('href')).toBe(
      `/aziende/${ID}`,
    );
    fireEvent.change(await screen.findByLabelText(t.promemoria.diChi), {
      target: { value: ID_ALTRO },
    });
    await screen.findByText(t.promemoria.vuoto.titolo);
    expect(router.state.location.href).toBe(`/promemoria?chi=${ID_ALTRO}`);
    act(() => {
      router.history.back();
    });
    expect(await screen.findByText('Richiamare il titolare')).toBeTruthy();
    expect(document.title).toBe(`${t.promemoria.titolo} · ${testi.nomeCrm}`);
  });

  it('valori inventati nell’indirizzo non arrivano al servizio', async () => {
    const s = servizio();
    s.imposta('GET /api/promemoria', elencoPromemoria([promemoria()]));
    apri(`/promemoria?chi=${ID}x&vista=__proto__&nome=Trattoria`);
    await screen.findByText('Richiamare il titolare');
    expect(s.chiamate.filter((c) => c.percorso.startsWith('/api/promemoria'))).toHaveLength(1);
  });
});
