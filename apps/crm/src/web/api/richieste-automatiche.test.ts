// @vitest-environment jsdom
import { onlineManager, QueryObserver, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INTESTAZIONE_AUTOMATICA as DEL_SERVIZIO,
  LETTURE_AUTOMATICHE,
  ROTTE_AUTOMATICHE,
} from '../../server/rotte-pubbliche.js';
import { cambi } from '../i18n/cambi.js';
import { it as testi } from '../i18n/it.js';
import { lavoro } from '../i18n/lavoro.js';
import { apri, novita, servizioFinto, SESSIONE, type ChiamataVista } from '../test/aiuti.js';
import { elenco, riga } from '../test/aziende.js';
import { OPZIONI } from '../test/cambi.js';
import { elencoPromemoria, LAVORO_VUOTO, nota, note, promemoria } from '../test/lavoro.js';
import { attivita, ID, referente, registro, scheda, utilizzo, voce } from '../test/scheda.js';
import { INTESTAZIONE_AUTOMATICA, richiesta } from './client.js';
import { creaQueryClient, querySessione } from './query.js';

/**
 * C-1 (S-16): le richieste che la pagina fa da sola non devono contare come attività. Il servizio
 * non rinnova per `ROTTE_AUTOMATICHE` e per le `LETTURE_AUTOMATICHE` che lo dichiarano con
 * l'intestazione: nient'altro può essere chiamato senza un gesto dell'operatore. Qui si prova il
 * comportamento e si vieta di aggirarlo nei sorgenti.
 */
const RADICE = join(import.meta.dirname, '..');

const LETTURE = LETTURE_AUTOMATICHE.map(
  (rotta) => new RegExp(`^${rotta.replaceAll(/:[a-z]+/gi, '[^/]+')}$`),
);
/** Senza intestazione solo le rotte che non rinnovano mai; con l'intestazione solo le letture. */
const nonAmmesse = (chiamate: ChiamataVista[]) =>
  chiamate
    .map((c) => ({
      rotta: `${c.metodo} ${c.percorso.split('?')[0] ?? ''}`,
      dichiarata: c.intestazioni[DEL_SERVIZIO.nome],
    }))
    .filter(({ rotta, dichiarata }) =>
      dichiarata === undefined
        ? !ROTTE_AUTOMATICHE.includes(rotta)
        : dichiarata !== DEL_SERVIZIO.valore || !LETTURE.some((l) => l.test(rotta)),
    );
const dichiarate = (chiamate: ChiamataVista[]) =>
  chiamate.filter((c) => DEL_SERVIZIO.nome in c.intestazioni).map((c) => c.percorso);

// F-358: i dati nuovi cambiano ciò che si vede. Un componente che compare o una chiave che cambia
// non deve far partire una richiesta normale, che rinnoverebbe la sessione.
const DOMANI = '2026-12-22';
const tuttoCambia = (parti?: Parameters<typeof novita>[0]) => ({
  ...novita(parti),
  [`GET /api/aziende/${ID}`]: scheda({
    azienda: { stato: 'disdetto', piano: 'base', eccezioni: { haccp: true } },
    commerciale: { fineProva: DOMANI, statoCommerciale: 'in_trattativa' },
    referenti: [referente(), referente({ id: 'r2', nome: 'Referente Due', principale: false })],
    etichette: [{ id: 'e9', nome: 'Nuova', colore: 'info' }],
    oggi: DOMANI,
  }),
  [`GET /api/aziende/${ID}/note`]: note([nota(), nota({ id: 'n2', testo: 'Nota nuova' })], true),
  [`GET /api/promemoria?aziendaId=${ID}`]: {
    corpo: { ...elencoPromemoria([promemoria()]).corpo, oggi: DOMANI },
  },
  'GET /api/promemoria': {
    corpo: { ...elencoPromemoria([promemoria()], true).corpo, oggi: DOMANI },
  },
  'POST /api/aziende/cerca': elenco([riga(), riga({ id: 'b', ragioneSociale: 'Altra' })], {
    totale: 120,
    oggi: DOMANI,
  }),
  'GET /api/etichette': {
    corpo: { etichette: [{ id: 'e9', nome: 'Nuova', colore: 'info', aziende: 1 }] },
  },
});

/** Da adesso il servizio risponde con dati nuovi, e il segnale lo dice. */
function arrivanoNovita(
  servizio: ReturnType<typeof servizioFinto>,
  parti?: Parameters<typeof novita>[0],
) {
  for (const [chiave, risposta] of Object.entries(tuttoCambia(parti))) {
    servizio.imposta(chiave, risposta);
  }
}

/** Tutto ciò che può far ripartire una richiesta senza che nessuno tocchi la pagina. */
async function passaDelTempoDaSola() {
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event('offline'));
    await vi.advanceTimersByTimeAsync(1000);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    window.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1000);
  });
}

describe('nessuna richiesta automatica verso rotte che rinnovano la sessione', () => {
  let client: QueryClient;

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    client = creaQueryClient({ suSessioneFinita: () => undefined });
    client.mount();
  });

  afterEach(() => {
    client.unmount();
    client.clear();
    onlineManager.setOnline(true);
  });

  /** Una query come la scriverà una pagina futura: solo chiave e funzione. */
  const queryNuova = () =>
    new QueryObserver(client, {
      queryKey: ['pagina-futura'],
      queryFn: () => richiesta('/pagina-futura'),
    });

  it('una query qualsiasi parte una volta e non si ripete da sola, nemmeno se è vecchia', async () => {
    const servizio = servizioFinto({ 'GET /api/pagina-futura': { corpo: {} } });
    const smetti = queryNuova().subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(100);
    expect(servizio.chiamate).toHaveLength(1);
    await passaDelTempoDaSola();
    expect(servizio.chiamate).toHaveLength(1);
    smetti();
  });

  it('una query fallita non si ritenta da sola', async () => {
    const servizio = servizioFinto({ 'GET /api/pagina-futura': { stato: 503 } });
    const smetti = queryNuova().subscribe(() => undefined);
    await passaDelTempoDaSola();
    expect(servizio.chiamate).toHaveLength(1);
    smetti();
  });

  it('letture e modifiche chieste senza rete non restano in coda per il ritorno della rete', async () => {
    const servizio = servizioFinto({});
    onlineManager.setOnline(false);
    const smetti = queryNuova().subscribe(() => undefined);
    const modifica = client
      .getMutationCache()
      .build(client, { mutationFn: () => richiesta('/modifica-futura', { metodo: 'POST' }) });
    await expect(modifica.execute(undefined)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(100);
    expect(servizio.chiamate).toHaveLength(2);
    onlineManager.setOnline(true);
    await passaDelTempoDaSola();
    expect(servizio.chiamate).toHaveLength(2);
    smetti();
  });

  it('il controllo della sessione invece resta automatico', async () => {
    const servizio = servizioFinto({ 'GET /api/sessione': { corpo: SESSIONE } });
    const smetti = new QueryObserver(client, querySessione).subscribe(() => undefined);
    await vi.advanceTimersByTimeAsync(100);
    const prima = servizio.chiamate.length;
    window.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(100);
    expect(servizio.chiamate.length).toBe(prima + 1);
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(100);
    expect(servizio.chiamate.length).toBe(prima + 2);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(servizio.chiamate.length).toBeGreaterThanOrEqual(prima + 7);
    expect(nonAmmesse(servizio.chiamate)).toEqual([]);
    smetti();
  });

  it('L-11: l’elenco delle sessioni lasciato aperto chiede da solo solo GET /api/sessione', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'GET /api/sessioni': { corpo: { sessioni: [] } },
    });
    apri('/impostazioni?parte=sessioni');
    await screen.findByRole('list', { name: testi.impostazioni.sessioni.elenco });
    const prima = servizio.chiamate.length;
    await passaDelTempoDaSola();
    const daSole = servizio.chiamate.slice(prima);
    expect(daSole.length).toBeGreaterThan(0);
    expect(nonAmmesse(daSole)).toEqual([]);
  });

  it('F-347: nemmeno l’elenco dei clienti lasciato aperto si aggiorna da solo', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'GET /api/etichette': { corpo: { etichette: [] } },
      'POST /api/aziende/cerca': elenco(),
    });
    apri('/');
    await screen.findByRole('list', { name: testi.clienti.elenco });
    const prima = servizio.chiamate.length;
    // Anche quando il controllo della sessione dice che ci sono numeri più nuovi.
    servizio.imposta('GET /api/sessione', {
      corpo: { ...SESSIONE, riepilogoCalcolatoIl: '2026-12-21T12:00:00.000Z' },
    });
    await passaDelTempoDaSola();
    await screen.findByText(testi.clienti.piuNuovi);
    const daSole = servizio.chiamate.slice(prima);
    expect(daSole.length).toBeGreaterThan(0);
    expect(nonAmmesse(daSole)).toEqual([]);
  });

  it('F-349: nemmeno la scheda e il registro lasciati aperti', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      [`GET /api/aziende/${ID}`]: scheda(),
      [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
      [`GET /api/aziende/${ID}/attivita`]: attivita(),
      [`GET /api/registro?aziendaId=${ID}`]: registro([voce(1)]),
      'GET /api/operatori': { corpo: { operatori: [] } },
    });
    const lasciataAperta = async () => {
      const prima = servizio.chiamate.length;
      await passaDelTempoDaSola();
      const daSole = servizio.chiamate.slice(prima);
      expect(daSole.length).toBeGreaterThan(0);
      expect(nonAmmesse(daSole)).toEqual([]);
    };
    apri(`/aziende/${ID}`);
    fireEvent.click(await screen.findByRole('button', { name: testi.scheda.attivita.mostra }));
    await screen.findByText('18/12/2026');
    servizio.imposta('GET /api/sessione', {
      corpo: { ...SESSIONE, riepilogoCalcolatoIl: '2026-12-21T12:00:00.000Z' },
    });
    await lasciataAperta();
    await screen.findByText(testi.scheda.piuNuovi);
    fireEvent.click(screen.getByRole('link', { name: testi.scheda.chiHaGuardato }));
    await screen.findByRole('list', { name: testi.registro.elenco });
    await lasciataAperta();
  });

  it('F-351: nemmeno note, promemoria e un modulo aperto a metà', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      [`GET /api/aziende/${ID}`]: scheda(),
      [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
      [`GET /api/aziende/${ID}/note`]: note([nota()], true),
      [`GET /api/promemoria?aziendaId=${ID}`]: elencoPromemoria([promemoria()]),
      'GET /api/promemoria': elencoPromemoria([promemoria()]),
      'GET /api/operatori': { corpo: { operatori: [] } },
    });
    const lasciataAperta = async () => {
      const prima = servizio.chiamate.length;
      arrivanoNovita(servizio);
      await passaDelTempoDaSola();
      const daSole = servizio.chiamate.slice(prima);
      expect(dichiarate(daSole).length).toBeGreaterThan(0);
      expect(nonAmmesse(daSole)).toEqual([]);
    };
    const { unmount } = apri(`/aziende/${ID}`);
    await screen.findByText('Ha chiamato il titolare.');
    await screen.findByText('Richiamare il titolare');
    fireEvent.change(screen.getByLabelText(lavoro.note.nuova), { target: { value: 'A metà' } });
    fireEvent.click(screen.getByRole('button', { name: lavoro.promemoria.nuovo }));
    await screen.findByRole('dialog');
    fireEvent.change(screen.getByLabelText(lavoro.promemoria.cheCosa), {
      target: { value: 'Anche questo a metà' },
    });
    await lasciataAperta();
    expect(await screen.findByText('Nota nuova')).toBeTruthy();
    const valore = (campo: string) =>
      screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>(campo).value;
    expect(valore(lavoro.note.nuova)).toBe('A metà');
    expect(valore(lavoro.promemoria.cheCosa)).toBe('Anche questo a metà');
    unmount();
    apri('/promemoria');
    await screen.findByText('Richiamare il titolare');
    await lasciataAperta();
  });

  it('F-353: nemmeno un cambio di stato aperto a metà', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'GET /api/opzioni': { corpo: OPZIONI },
      [`GET /api/aziende/${ID}`]: scheda(),
      [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
      ...LAVORO_VUOTO,
    });
    apri(`/aziende/${ID}`);
    fireEvent.click(await screen.findByRole('button', { name: cambi.cambiaStato }));
    fireEvent.click(await screen.findByRole('radio', { name: /^Sospendi/ }));
    fireEvent.change(screen.getByLabelText(cambi.motivo), { target: { value: 'A metà' } });
    const prima = servizio.chiamate.length;
    arrivanoNovita(servizio);
    await passaDelTempoDaSola();
    const daSole = servizio.chiamate.slice(prima);
    expect(dichiarate(daSole).length).toBeGreaterThan(0);
    expect(nonAmmesse(daSole)).toEqual([]);
    expect(screen.getByLabelText<HTMLTextAreaElement>(cambi.motivo).value).toBe('A metà');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /^Sospendi/ }).checked).toBe(true);
  });

  const VUOTO = {
    'GET /api/sessione': { corpo: SESSIONE },
    'GET /api/operatori': { corpo: { operatori: [] } },
    'GET /api/opzioni': { corpo: OPZIONI },
    [`GET /api/aziende/${ID}`]: scheda({ referenti: [], etichette: [] }),
    [`GET /api/aziende/${ID}/utilizzo?periodo=30`]: utilizzo(),
    ...LAVORO_VUOTO,
    'GET /api/promemoria': elencoPromemoria([]),
    'POST /api/aziende/cerca': elenco([], {
      conteggi: { tutte: 0, inScadenza: 0, daRichiamare: 0 },
    }),
    'GET /api/etichette': { corpo: { etichette: [] } },
    'GET /api/registro': registro([voce(1)]),
  };
  const PARTI = (['scheda', 'note', 'promemoria', 'etichette'] as const).map((parte) => ({
    parte,
    aziendaId: ID,
  }));
  it.each([
    ['la scheda', `/aziende/${ID}`, 3],
    ['i promemoria', '/promemoria', 1],
    // Sul telefono le etichette si leggono solo aprendo i filtri: qui solo l'elenco.
    ['l’elenco dei clienti', '/', 1],
    ['l’elenco dei clienti da computer', '/', 2],
    ['le etichette', '/impostazioni?parte=etichette', 1],
    ['il registro', '/registro', 0],
  ])(
    'F-358: %s, vuota e poi piena, si rilegge solo con l’intestazione',
    async (nome, dove, minimo) => {
      if (nome.endsWith('computer')) {
        vi.stubGlobal('matchMedia', () => ({
          matches: true,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }));
      }
      for (const parti of [PARTI, undefined]) {
        const servizio = servizioFinto({ ...VUOTO });
        const { unmount } = apri(dove);
        await screen.findAllByRole('heading', { level: 1 });
        await act(() => vi.advanceTimersByTimeAsync(1000));
        const prima = servizio.chiamate.length;
        arrivanoNovita(servizio, parti);
        await passaDelTempoDaSola();
        const daSole = servizio.chiamate.slice(prima);
        expect(nonAmmesse(daSole)).toEqual([]);
        expect(dichiarate(daSole).length).toBeGreaterThanOrEqual(minimo);
        if (minimo === 0) expect(dichiarate(daSole)).toEqual([]);
        unmount();
      }
    },
  );
});

// ── Nei sorgenti: chi riaccende un automatismo fa fallire la prova ──

function sorgenti(cartella: string): string[] {
  return readdirSync(cartella, { withFileTypes: true }).flatMap((voce) => {
    const percorso = join(cartella, voce.name);
    if (voce.isDirectory()) return voce.name === 'test' ? [] : sorgenti(percorso);
    return /\.(ts|tsx|js)$/.test(voce.name) && !/\.test\.tsx?$/.test(voce.name) ? [percorso] : [];
  });
}

/** Opzioni di TanStack Query che fanno partire richieste da sole: altrove solo `false`. */
const OPZIONE_ACCESA =
  /\b(refetchOnWindowFocus|refetchOnReconnect|refetchInterval\w*|retry(?!-)|retryOnMount|networkMode)\b(?!\s*:\s*false\b)/;
/** Altri modi per far partire qualcosa senza un gesto dell'operatore. */
const ALTRO_AUTOMATISMO =
  /\bset(Interval|Timeout)\b|\brequestIdleCallback\b|\b(focusManager|onlineManager|setDefaultOptions|setQueryDefaults|setMutationDefaults)\b|['"](visibilitychange|online|focus|pageshow)['"]|\bon(focus|online|visibilitychange|pageshow)\s*=|\b(EventSource|WebSocket|sendBeacon|BroadcastChannel|SharedWorker)\b|\bnew QueryClient\b/;

/** Dove è permesso, con il motivo. Aggiungere un file qui vuole l'ok di crm-sicurezza. */
const PERMESSI: Record<string, string> = {
  'api/aggiornamento.ts':
    'un solo timer e un solo ascolto di visibilitychange: chiede le novità e rilegge senza rinnovare la sessione',
  'api/query.ts': 'le opzioni generali e querySessione, che non rinnova',
  'sessione/AvvisoScadenza.tsx': 'orologio di un secondo; allo zero rilegge solo querySessione',
};

const violazioni = (testo: string) =>
  testo.split('\n').filter((r) => OPZIONE_ACCESA.test(r) || ALTRO_AUTOMATISMO.test(r));

describe('nessun sorgente riaccende le richieste automatiche', () => {
  it('fuori dai file permessi non ci sono timer, ascoltatori o opzioni accese', () => {
    const file = sorgenti(RADICE);
    expect(file.length).toBeGreaterThan(10);
    const trovate = file
      .filter((f) => !(relative(RADICE, f) in PERMESSI))
      .flatMap((f) =>
        violazioni(readFileSync(f, 'utf8')).map((r) => `${relative(RADICE, f)}: ${r.trim()}`),
      );
    expect(trovate).toEqual([]);
  });

  it('in query.ts gli automatismi accesi sono solo quelli di querySessione', () => {
    const testo = readFileSync(join(RADICE, 'api/query.ts'), 'utf8');
    const blocco = /export const querySessione = queryOptions\(\{[\s\S]*?\n\}\);/;
    expect(testo).toMatch(blocco);
    const accese = violazioni(testo.replace(blocco, '')).map((r) => r.trim());
    expect(accese).toEqual([
      "networkMode: 'always',",
      'return new QueryClient({',
      "mutations: { retry: false, networkMode: 'always' },",
    ]);
  });

  it('in aggiornamento.ts c’è un timer solo, un ascolto solo e nessuna lettura normale', () => {
    const testo = readFileSync(join(RADICE, 'api/aggiornamento.ts'), 'utf8');
    expect(violazioni(testo).map((r) => r.trim())).toEqual([
      'timer = window.setTimeout(() => void fai(), tra);',
      "document.removeEventListener('visibilitychange', cambiaVista);",
      "document.addEventListener('visibilitychange', cambiaVista);",
    ]);
    expect(
      testo.match(
        /\b(invalidateQueries|refetchQueries|resetQueries|fetchQuery|prefetchQuery|ensureQueryData|fetchInfiniteQuery|prefetchInfiniteQuery|ensureInfiniteQueryData|fetchNextPage|fetchPreviousPage|refetch|useQuery|useInfiniteQuery|QueryObserver)\b/g,
      ),
    ).toBeNull();
    // Togliere dati in vista farebbe partire una lettura normale.
    const tolti = testo.split('removeQueries(').slice(1);
    expect(tolti).toHaveLength(2);
    for (const t of tolti) {
      const opzioni = t.slice(0, t.indexOf('});'));
      expect(opzioni).toMatch(/^\{\s*type: 'inactive',/);
      expect(opzioni).toMatch(/predicate: \(q\) => q\.getObserversCount\(\) === 0(,| &&)/);
    }
  });

  it('l’intestazione è quella del servizio e la accende solo aggiornamento.ts', () => {
    expect(INTESTAZIONE_AUTOMATICA).toEqual(DEL_SERVIZIO);
    const con = (cerca: RegExp) =>
      sorgenti(RADICE)
        .filter((f) => cerca.test(readFileSync(f, 'utf8')))
        .map((f) => relative(RADICE, f));
    expect(con(/automatica: true|['"]?automatica['"]?\]?\s*=\s*true/)).toEqual([
      'api/aggiornamento.ts',
    ]);
    expect(con(new RegExp(DEL_SERVIZIO.nome, 'i'))).toEqual(['api/client.ts']);
    expect(con(/INTESTAZIONE_AUTOMATICA/)).toEqual(['api/client.ts']);
  });

  it('la regola riconosce gli aggiramenti', () => {
    for (const riga of [
      "new BroadcastChannel('crm');",
      "new SharedWorker('/x.js');",
      'requestIdleCallback(aggiorna);',
      'refetchInterval: 60_000,',
      'refetchOnWindowFocus: true,',
      "refetchOnReconnect: 'always',",
      'retry: 3,',
      'window.setInterval(aggiorna, 1000);',
      'setTimeout(aggiorna, 1000);',
      "document.addEventListener('visibilitychange', aggiorna);",
    ]) {
      expect(violazioni(riga), riga).toEqual([riga]);
    }
    expect(violazioni('refetchOnWindowFocus: false,')).toEqual([]);
  });
});
