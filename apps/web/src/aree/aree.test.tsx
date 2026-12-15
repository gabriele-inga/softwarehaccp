/**
 * F-267 (difetto A-01): pagine caricate per area. Guardia sul blocco iniziale, precaricamento,
 * indicatore di caricamento e schermata d'errore.
 */
import '../i18n/index.js';
import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import { QueryClient } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { vaiAllAccesso } from '../accesso.js';
import { creaQueryClient } from '../api/query.js';
import { App } from '../App.js';
import { ErrorePagina } from '../componenti/ErrorePagina.js';
import { ATTESA_INDICATORE_MS, PaginaInArrivo } from '../componenti/PaginaInArrivo.js';
import { ricaricaApp } from '../componenti/ricarica-app.js';
import type { ContestoMenu } from '../menu.js';
import { creaRouter } from '../router.js';
import { AREE, areaDi, caricaArea, ErroreCaricamentoArea, NOMI_AREE } from './indice.js';
import { areeDelMenu, avviaPrecaricamentoAree, creaPrecaricatore } from './precarica.js';

// jsdom non sa ricaricare la pagina: si controlla solo che l'app lo chieda.
vi.mock('../componenti/ricarica-app.js', () => ({ ricaricaApp: vi.fn() }));

const SRC = resolve(import.meta.dirname, '..');

/**
 * Pagine che `router.tsx` può importare in modo statico: sono il blocco iniziale, quello che si
 * scarica all'avvio e che funziona senza rete anche se non era mai stato aperto. Ogni riga in più
 * qui pesa su tutti, a ogni avvio: prima di aggiungerne una leggi docs/04-architettura.md
 * («Pagine caricate per area»). Tutte le altre pagine vanno in un'area (`aree/<nome>.ts`).
 */
const PAGINE_DEL_BLOCCO_INIZIALE = [
  // Accesso e registrazione (anche dal link dell'invito e delle email)
  'pagine/accesso/PaginaAccedi.tsx',
  'pagine/accesso/PaginaNuovaPassword.tsx',
  'pagine/accesso/PaginaRecuperoPassword.tsx',
  'pagine/accesso/PaginaRegistrati.tsx',
  'pagine/accesso/PaginaVerificaEmail.tsx',
  'pagine/azienda/PaginaCreaAzienda.tsx',
  'pagine/persone/PaginaInvito.tsx',
  // Ingresso: smistamento, aziende del consulente, tablet condiviso con il PIN
  'pagine/PaginaIngresso.tsx',
  'pagine/clienti/PaginaClienti.tsx',
  'pagine/dispositivi/PaginaDispositivo.tsx',
  // Lavoro in cucina: pagina iniziale con i controlli di oggi, compilazione, pulizie, QR
  'pagine/PaginaInizioAzienda.tsx',
  'pagine/PaginaOggi.tsx',
  'pagine/compila/PaginaCompila.tsx',
  'pagine/pulizie/PaginaPulizie.tsx',
  'pagine/qr/PaginaQr.tsx',
  'pagine/qr/PaginaScansiona.tsx',
  // Sempre a portata di mano: sincronizzazione, Menu, profilo, pagina non trovata
  'pagine/PaginaSincronizzazione.tsx',
  'pagine/PaginaAltro.tsx',
  'pagine/PaginaProfilo.tsx',
  'pagine/PaginaNonTrovata.tsx',
];

/**
 * File di pagina che finiscono nel blocco iniziale senza essere rotte di `router.tsx`, con il
 * motivo. Non è un elenco da allungare: un componente che serve a più pagine va in un file suo.
 */
const PAGINE_TRASCINATE = [
  // Il cruscotto è la pagina iniziale di chi ha il permesso (la monta PaginaInizioAzienda).
  'pagine/PaginaDashboard.tsx',
  // `IndicatoreGravita`, usato dalle schede del cruscotto, è definito nel file di questa pagina.
  'pagine/nc/PaginaGravita.tsx',
  // `GiacenzeDaControllare`, mostrato nei controlli di oggi, è definito nel file di questa pagina
  // (corsia B).
  'pagine/giacenze/PaginaGiacenze.tsx',
];

interface Importazione {
  percorso: string;
  riga: number;
}

/** Import ed `export … from` eseguiti al caricamento del modulo (non quelli di soli tipi). */
function importazioniStatiche(file: string): Importazione[] {
  const sorgente = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const trovate: Importazione[] = [];
  for (const istruzione of sorgente.statements) {
    const soloTipi = ts.isImportDeclaration(istruzione)
      ? istruzione.importClause?.isTypeOnly === true
      : ts.isExportDeclaration(istruzione)
        ? istruzione.isTypeOnly
        : true;
    if (soloTipi) continue;
    const { moduleSpecifier } = istruzione as ts.ImportDeclaration | ts.ExportDeclaration;
    if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) continue;
    trovate.push({
      percorso: moduleSpecifier.text,
      riga: sorgente.getLineAndCharacterOfPosition(istruzione.getStart(sorgente)).line,
    });
  }
  return trovate;
}

/** File sorgente di un import relativo (`./x.js` è `x.ts` o `x.tsx`); `undefined` per i pacchetti. */
function fileDi(da: string, percorso: string): string | undefined {
  if (!percorso.startsWith('.')) return undefined;
  const base = resolve(dirname(da), percorso);
  return [base, base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx')].find(
    (f) => existsSync(f) && statSync(f).isFile(),
  );
}

const relativo = (file: string) => relative(SRC, file).replaceAll('\\', '/');
const ePagina = (file: string) => /^pagine\/(.+\/)?Pagina[A-Z][^/]*\.tsx$/.test(file);

/** Righe (da zero) del blocco di import della corsia B in `router.tsx`: il primo del file. */
function righeCorsiaB(): [number, number] {
  const righe = readFileSync(join(SRC, 'router.tsx'), 'utf8').split('\n');
  const inizio = righe.indexOf('// ── corsia B ──');
  const fine = righe.indexOf('// ── fine corsia B ──');
  expect(inizio, 'blocco della corsia B non trovato in router.tsx').toBeGreaterThan(0);
  expect(fine).toBeGreaterThan(inizio);
  return [inizio, fine];
}

/** Pagine importate in modo statico da `router.tsx`, fuori e dentro il blocco della corsia B. */
function pagineStaticheDelRouter() {
  const router = join(SRC, 'router.tsx');
  const [inizio, fine] = righeCorsiaB();
  const comuni: string[] = [];
  const corsiaB: string[] = [];
  for (const { percorso, riga } of importazioniStatiche(router)) {
    const file = fileDi(router, percorso);
    if (!file || !ePagina(relativo(file))) continue;
    (riga > inizio && riga < fine ? corsiaB : comuni).push(relativo(file));
  }
  return { comuni, corsiaB };
}

/**
 * Tutto ciò che si carica all'avvio partendo da `main.tsx`, seguendo solo gli import statici.
 * Le pagine della corsia B, ancora importate in modo statico da `router.tsx`, non si seguono:
 * la guardia riguarda ciò che è già passato alle aree.
 */
function bloccoIniziale(): Map<string, string> {
  const router = join(SRC, 'router.tsx');
  const [inizio, fine] = righeCorsiaB();
  const visti = new Map<string, string>();
  const visita = (file: string, da: string) => {
    if (visti.has(file)) return;
    visti.set(file, da);
    if (!/\.tsx?$/.test(file)) return;
    for (const { percorso, riga } of importazioniStatiche(file)) {
      if (file === router && riga > inizio && riga < fine) continue;
      const prossimo = fileDi(file, percorso);
      if (prossimo) visita(prossimo, file);
    }
  };
  visita(join(SRC, 'main.tsx'), '');
  return new Map([...visti].map(([file, da]) => [relativo(file), da ? relativo(da) : '']));
}

describe('guardia: che cosa sta nel blocco iniziale', () => {
  it('router.tsx importa in modo statico solo le pagine del blocco iniziale', () => {
    const { comuni } = pagineStaticheDelRouter();
    const inPiu = comuni.filter((p) => !PAGINE_DEL_BLOCCO_INIZIALE.includes(p));
    expect(
      inPiu,
      'queste pagine vanno in un’area (aree/<nome>.ts) e in router.tsx con daArea(…), non con un import',
    ).toEqual([]);
    // L'elenco resta vero: una pagina passata a un'area va tolta anche da qui.
    expect([...comuni].sort()).toEqual([...PAGINE_DEL_BLOCCO_INIZIALE].sort());
  });

  it('nessun modulo del blocco iniziale importa una pagina delle aree', () => {
    const blocco = bloccoIniziale();
    const ammesse = new Set([...PAGINE_DEL_BLOCCO_INIZIALE, ...PAGINE_TRASCINATE]);
    const inPiu = [...blocco]
      .filter(([file]) => ePagina(file) && !ammesse.has(file))
      .map(([file, da]) => `${file} (importata da ${da})`);
    expect(
      inPiu,
      'una pagina di un’area è finita nel blocco iniziale: sposta in un file a parte ciò che serve',
    ).toEqual([]);
    // Le eccezioni dichiarate esistono ancora: se non servono più, si tolgono.
    for (const pagina of PAGINE_TRASCINATE) expect(blocco.has(pagina), pagina).toBe(true);
    // Le aree stesse non si importano mai in modo statico (solo `import()` in indice.ts).
    for (const area of NOMI_AREE) expect(blocco.has(`aree/${area}.ts`), area).toBe(false);
  });

  it('il riconoscimento degli import distingue statici, di soli tipi e dinamici', () => {
    const importati = importazioniStatiche(join(SRC, 'aree/indice.ts')).map((i) => i.percorso);
    expect(importati).toEqual(['@tanstack/react-router']);
    expect(importazioniStatiche(join(SRC, 'App.tsx')).map((i) => i.percorso)).not.toContain(
      './router.js',
    );
  });

  it('ogni area esporta solo pagine, e ogni pagina sta in una sola area', async () => {
    const viste = new Map<string, string>();
    for (const area of NOMI_AREE) {
      // L'import diretto, non `caricaArea`: qui le pagine non devono risultare già pronte.
      const modulo: Record<string, unknown> = await AREE[area]();
      expect(Object.keys(modulo).length, area).toBeGreaterThan(0);
      for (const [nome, pagina] of Object.entries(modulo)) {
        expect(nome, `${area}.${nome}`).toMatch(/^Pagina[A-Z]/);
        expect(typeof pagina, `${area}.${nome}`).toBe('function');
        expect(viste.get(nome), `${nome} è in due aree`).toBeUndefined();
        viste.set(nome, area);
      }
    }
  }, 120_000);

  it('la build non alza il limite di workbox né quello dell’avviso sui blocchi grandi', () => {
    const config = readFileSync(resolve(SRC, '../vite.config.ts'), 'utf8');
    expect(config).not.toContain('maximumFileSizeToCacheInBytes');
    expect(config).not.toContain('chunkSizeWarningLimit');
  });
});

const A = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

function contesto(livelli: Partial<Record<Funzionalita, string>>, predefinito = 'nessuno') {
  return {
    membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    statoTenant: 'attivo',
    soloLettura: false,
    ruolo: 'dipendente',
    sedi: '*',
    permessi: Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: livelli[f] ?? predefinito, approvazione: false }]),
    ) as unknown as ContestoMenu['permessi'],
    capacita: [] as string[],
    piano: 'base',
    funzioni: [] as string[],
    limiti: { sedi: 1, storageGb: 5 },
  };
}

describe('precaricamento delle aree', () => {
  it('le rotte delle aree dichiarano la loro area, quelle del blocco iniziale no', () => {
    const router = creaRouter(createMemoryHistory({ initialEntries: ['/accedi'] }));
    const rotte = router.routesByPath as Record<string, { options: { component?: unknown } }>;
    expect(areaDi(rotte['/t/$tenantId/registri']?.options.component)).toBe('operativita');
    expect(areaDi(rotte['/t/$tenantId/lotti']?.options.component)).toBe('produzione');
    expect(areaDi(rotte['/t/$tenantId/impostazioni/azienda']?.options.component)).toBe(
      'impostazioni',
    );
    expect(areaDi(rotte['/privacy']?.options.component)).toBe('pubbliche');
    for (const iniziale of ['/accedi', '/t/$tenantId/compila/$puntoId', '/t/$tenantId/altro']) {
      expect(rotte[iniziale]?.options.component, iniziale).toBeTypeOf('function');
      expect(areaDi(rotte[iniziale]?.options.component), iniziale).toBeUndefined();
    }
  });

  it('si precaricano solo le aree che il ruolo vede nel menu', () => {
    const router = creaRouter(createMemoryHistory({ initialEntries: ['/accedi'] }));
    expect(areeDelMenu(router, undefined)).toEqual([]);
    // Chi vede solo le non conformità: una sola area.
    expect(areeDelMenu(router, contesto({ nc: 'lettura' }))).toEqual(['operativita']);
    // Chi registra i controlli: storico e produzione sì, piano e documenti no.
    const dipendente = areeDelMenu(router, contesto({ registri: 'scrittura' }));
    expect(dipendente).toEqual(expect.arrayContaining(['operativita', 'produzione']));
    expect(dipendente).not.toContain('piano');
    expect(dipendente).not.toContain('documenti');
    expect(dipendente).not.toContain('pubbliche');
    // Chi gestisce tutto: ogni area dell'azienda, mai quella delle pagine pubbliche.
    const amministratore = areeDelMenu(router, contesto({}, 'gestione'));
    expect([...amministratore].sort()).toEqual(
      ['documenti', 'impostazioni', 'operativita', 'piano', 'produzione', 'verifiche'].sort(),
    );
  });

  it('una alla volta, a browser inattivo, senza ripetere', async () => {
    const pause: (() => void)[] = [];
    const scaricate: string[] = [];
    let sblocca: () => void = () => undefined;
    const carica = vi.fn((area: string) => {
      scaricate.push(area);
      return new Promise<void>((fatto) => {
        sblocca = fatto;
      });
    });
    const precaricatore = creaPrecaricatore({
      carica,
      inattivo: (fn) => pause.push(fn),
      risparmioDati: () => false,
    });
    precaricatore.accoda(['operativita', 'produzione']);
    precaricatore.accoda(['produzione', 'piano']);
    // Nulla parte finché il browser non è inattivo.
    expect(scaricate).toEqual([]);
    pause.shift()?.();
    expect(scaricate).toEqual(['operativita']);
    // La seconda aspetta che la prima sia arrivata, e un altro momento di inattività.
    expect(pause).toHaveLength(0);
    sblocca();
    await waitFor(() => expect(pause).toHaveLength(1));
    pause.shift()?.();
    expect(scaricate).toEqual(['operativita', 'produzione']);
    sblocca();
    await waitFor(() => expect(pause).toHaveLength(1));
    pause.shift()?.();
    sblocca();
    await waitFor(() => expect(scaricate).toEqual(['operativita', 'produzione', 'piano']));
    // Un'area già richiesta non si riaccoda.
    precaricatore.accoda(['operativita', 'piano']);
    expect(pause).toHaveLength(0);
  });

  it('con il risparmio dati attivo non si precarica; un’area non arrivata si riprova al giro dopo', async () => {
    const carica = vi.fn<(area: string) => Promise<void>>(() => Promise.resolve());
    const risparmio = creaPrecaricatore({
      carica,
      inattivo: (fn) => fn(),
      risparmioDati: () => true,
    });
    risparmio.accoda(['operativita']);
    expect(carica).not.toHaveBeenCalled();

    carica.mockRejectedValueOnce(new Error('rete assente'));
    const precaricatore = creaPrecaricatore({
      carica,
      inattivo: (fn) => fn(),
      risparmioDati: () => false,
    });
    precaricatore.accoda(['operativita']);
    await waitFor(() => expect(carica).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    await Promise.resolve();
    precaricatore.accoda(['operativita']);
    await waitFor(() => expect(carica).toHaveBeenCalledTimes(2));
  });

  it('senza rete non si tenta nemmeno (il browser ricorderebbe il fallimento); si riparte quando torna', async () => {
    const carica = vi.fn<(area: string) => Promise<void>>(() => Promise.resolve());
    let inRete = false;
    const attese: (() => void)[] = [];
    const precaricatore = creaPrecaricatore({
      carica,
      inattivo: (fn) => fn(),
      risparmioDati: () => false,
      raggiungibili: () => inRete,
      allaRete: (fn) => attese.push(fn),
    });
    precaricatore.accoda(['operativita', 'produzione']);
    expect(carica).not.toHaveBeenCalled();
    expect(attese).toHaveLength(1);
    inRete = true;
    attese.shift()?.();
    await waitFor(() => expect(carica.mock.calls).toEqual([['operativita'], ['produzione']]));
  });

  it('parte quando arriva il contesto dell’azienda (ruolo e permessi)', async () => {
    const router = creaRouter(createMemoryHistory({ initialEntries: ['/accedi'] }));
    const queryClient = new QueryClient();
    const carica = vi.fn<(area: string) => Promise<void>>(() => Promise.resolve());
    const scollega = avviaPrecaricamentoAree(router, queryClient, {
      carica,
      inattivo: (fn) => fn(),
      risparmioDati: () => false,
    });
    // Altre risposte non c'entrano.
    queryClient.setQueryData(['t', A, 'sedi'], [{ id: 'x' }]);
    expect(carica).not.toHaveBeenCalled();
    queryClient.setQueryData(['t', A, 'contesto'], contesto({ nc: 'lettura' }));
    await waitFor(() => expect(carica).toHaveBeenCalledWith('operativita'));
    expect(carica).toHaveBeenCalledTimes(1);
    scollega();
    carica.mockClear();
    queryClient.setQueryData(['t', A, 'contesto'], contesto({}, 'gestione'));
    expect(carica).not.toHaveBeenCalled();
  });
});

describe('indicatore di caricamento (PaginaInArrivo)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('occupa subito lo spazio, ma sagome e annuncio arrivano solo dopo la soglia', () => {
    vi.useFakeTimers();
    render(<PaginaInArrivo />);
    const contenitore = screen.getByTestId('pagina-in-arrivo');
    expect(contenitore.getAttribute('aria-busy')).toBe('true');
    expect(contenitore.className).toContain('min-h-');
    const stato = screen.getByRole('status');
    expect(stato.textContent).toBe('');
    expect(contenitore.querySelector('[data-scheletro]')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(ATTESA_INDICATORE_MS - 1);
    });
    expect(stato.textContent).toBe('');
    expect(contenitore.querySelector('[data-scheletro]')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(stato.textContent).toBe('Caricamento della pagina…');
    expect(contenitore.querySelectorAll('[data-scheletro]').length).toBeGreaterThan(0);
    // Solo dissolvenza (linee guida §8): resta anche per chi chiede meno movimento.
    expect(contenitore.querySelector('.in-arrivo-sagome')).not.toBeNull();
    // Nessuna intestazione finta: il titolo è della pagina che arriva.
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

const fetchFinto = vi.fn<typeof fetch>();
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

/** Senza sessione (pagine pubbliche) o con l'azienda `A` e i permessi dati. */
function rispondi(livelli?: Partial<Record<Funzionalita, string>>) {
  fetchFinto.mockImplementation((url) => {
    const u = String(url);
    if (u === '/api/v1/me') {
      if (!livelli) {
        return Promise.resolve(
          json({ errore: { codice: 'NON_AUTENTICATO', messaggio: 'x' } }, 401),
        );
      }
      return Promise.resolve(
        json({
          utente: {
            id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
            email: 'a@b.it',
            nome: 'Anna',
            cognome: null,
            emailVerificata: true,
          },
          membership: [
            {
              id: '11111111-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              tenantId: A,
              ragioneSociale: 'Trattoria da Esempio',
              statoTenant: 'attivo',
              ruolo: 'dipendente',
              tutteLeSedi: true,
              validoAl: null,
            },
          ],
        }),
      );
    }
    if (u.endsWith('/contesto')) return Promise.resolve(json(contesto(livelli ?? {}, 'lettura')));
    if (u.endsWith('/file/spazio'))
      return Promise.resolve(json({ usatoByte: 1024, limiteByte: 5 * 1024 ** 3 }));
    if (u === '/api/v1/info/legali') return Promise.resolve(json({ subResponsabili: [] }));
    return Promise.reject(new TypeError(`non previsto: ${u}`));
  });
}

/** Monta l'app su `percorso` senza attendere il titolo (la pagina può non arrivare). */
function monta(percorso: string) {
  const router = creaRouter(createMemoryHistory({ initialEntries: [percorso] }));
  const queryClient = creaQueryClient({ suNonAutenticato: () => vaiAllAccesso(router) });
  return { router, ...render(<App router={router} queryClient={queryClient} />) };
}

/**
 * Qui le aree non sono scaricate in anticipo (lo fa `test/apri.tsx`, che questo file non usa).
 * Arrivato il blocco di un'area tutte le sue pagine sono pronte, quindi in questo file ogni
 * scenario di attesa o di errore usa un'area diversa, non ancora scaricata: pubbliche, documenti,
 * produzione, piano, operatività, verifiche.
 */
describe('cambio di area nell’app', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchFinto);
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
    fetchFinto.mockReset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('mentre il blocco arriva la shell resta e il contenuto è «in arrivo»; poi la pagina', async () => {
    rispondi();
    let consegna: () => void = () => undefined;
    const vero = AREE.pubbliche;
    vi.spyOn(AREE, 'pubbliche').mockImplementationOnce(
      () =>
        new Promise((arrivato) => {
          consegna = () => arrivato(vero());
        }),
    );
    monta('/termini');
    // La shell c'è già (barra in alto con il nome dell'app), la pagina no.
    expect(await screen.findByText('Caricamento della pagina…')).toBeDefined();
    expect(screen.getByRole('banner').textContent).toContain('Registri HACCP');
    expect(screen.getByRole('main').contains(screen.getByTestId('pagina-in-arrivo'))).toBe(true);
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();

    consegna();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Termini di servizio' }),
    ).toBeDefined();
    expect(screen.queryByTestId('pagina-in-arrivo')).toBeNull();
  });

  it('blocco non arrivato con la rete: messaggio, «Riprova» e «Ricarica l’app»', async () => {
    rispondi({});
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const documenti = vi
      .spyOn(AREE, 'documenti')
      .mockRejectedValueOnce(
        new TypeError('Failed to fetch dynamically imported module: /assets/documenti-vecchio.js'),
      );
    monta(`/t/${A}/moduli`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Questa pagina non si è aperta' }),
    ).toBeDefined();
    // Dentro la shell, non al posto dell'app; nessun ricaricamento automatico.
    const errore = screen.getByTestId('errore-pagina');
    expect(screen.getByRole('main').contains(errore)).toBe(true);
    expect(screen.getByTestId('sidebar')).toBeDefined();
    expect(within(errore).getByRole('alert').textContent).toContain('versione nuova');
    expect(documenti).toHaveBeenCalledTimes(1);
    expect(ricaricaApp).not.toHaveBeenCalled();
    fireEvent.click(within(errore).getByRole('button', { name: 'Ricarica l’app' }));
    expect(ricaricaApp).toHaveBeenCalledTimes(1);
    vi.mocked(ricaricaApp).mockClear();

    fireEvent.click(within(errore).getByRole('button', { name: 'Riprova' }));
    // Il blocco stavolta arriva: la pagina si apre senza ricaricare l'app.
    await waitFor(() => expect(screen.queryByTestId('errore-pagina')).toBeNull());
    expect(documenti.mock.calls.length).toBeGreaterThan(1);
    expect(screen.queryByText('Questa pagina non si è aperta')).toBeNull();
    expect(ricaricaApp).not.toHaveBeenCalled();
  });

  it('se il blocco continua a non arrivare con la rete, «Riprova» ricarica l’app', async () => {
    rispondi({});
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    // Come Chromium dopo un download fallito: ogni nuova richiesta dello stesso file fallisce.
    const produzione = vi
      .spyOn(AREE, 'produzione')
      .mockRejectedValue(new TypeError('Failed to fetch dynamically imported module: x'));
    monta(`/t/${A}/lotti`);
    const errore = await screen.findByTestId('errore-pagina');
    vi.mocked(ricaricaApp).mockClear();
    fireEvent.click(within(errore).getByRole('button', { name: 'Riprova' }));
    await waitFor(() => expect(ricaricaApp).toHaveBeenCalledTimes(1));
    expect(produzione.mock.calls.length).toBeGreaterThan(1);
    expect(screen.getByTestId('errore-pagina')).toBeDefined();
    vi.mocked(ricaricaApp).mockClear();
  });

  it('blocco non arrivato senza rete: lo si dice, e al ritorno della rete la pagina si apre da sola', async () => {
    rispondi({});
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const inRete = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const piano = vi.spyOn(AREE, 'piano');
    monta(`/t/${A}/formazione`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Questa pagina non si è aperta' }),
    ).toBeDefined();
    const errore = screen.getByTestId('errore-pagina');
    expect(within(errore).getByRole('alert').textContent).toContain('Sei senza connessione');
    // Senza rete ricaricare non serve (e senza service worker farebbe perdere l'app).
    expect(within(errore).queryByRole('button', { name: 'Ricarica l’app' })).toBeNull();
    // Nessun tentativo senza rete: il browser ricorderebbe il fallimento fino al ricaricamento.
    expect(piano).not.toHaveBeenCalled();
    fireEvent.click(within(errore).getByRole('button', { name: 'Riprova' }));
    await waitFor(() =>
      expect(within(errore).getByRole('button', { name: 'Riprova' })).toHaveProperty(
        'disabled',
        false,
      ),
    );
    expect(piano).not.toHaveBeenCalled();
    expect(ricaricaApp).not.toHaveBeenCalled();

    inRete.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(screen.queryByTestId('errore-pagina')).toBeNull());
    expect(screen.queryByText('Questa pagina non si è aperta')).toBeNull();
    expect(piano).toHaveBeenCalled();
    expect(ricaricaApp).not.toHaveBeenCalled();
  });

  it('un errore qualsiasi della pagina non lascia lo schermo bianco', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let rotta = true;
    const radice = createRootRoute({
      component: () => {
        if (rotta) throw new Error('errore di prova');
        return <h1>ok</h1>;
      },
    });
    const router = createRouter({
      routeTree: radice,
      history: createMemoryHistory({ initialEntries: ['/'] }),
      defaultErrorComponent: ErrorePagina,
    });
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Questa pagina non si è aperta' }),
    ).toBeDefined();
    expect(screen.getByRole('alert').textContent).toContain('errore imprevisto');
    expect(screen.getByRole('button', { name: 'Ricarica l’app' })).toBeDefined();
    rotta = false;
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'ok' })).toBeDefined();
  });

  it('il focus (o il puntatore) su una voce della barra laterale scarica in anticipo la sua area', async () => {
    rispondi({});
    const operativita = vi.spyOn(AREE, 'operativita');
    monta(`/t/${A}/altro`);
    await screen.findByRole('heading', { level: 1 });
    const barra = screen.getByTestId('sidebar');
    const voce = await within(barra).findByRole('link', { name: 'Registri' });
    expect(operativita).not.toHaveBeenCalled();
    fireEvent.focus(voce);
    await waitFor(() => expect(operativita).toHaveBeenCalled());
    // Solo scaricata: la pagina aperta resta quella.
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe('Registri');
  });

  it('arrivato il blocco, tutte le pagine dell’area sono pronte: aprirle non passa da «in arrivo»', async () => {
    const router = creaRouter(createMemoryHistory({ initialEntries: ['/accedi'] }));
    const rotte = router.routesByPath as Record<
      string,
      { options: { component?: { preload?: unknown } } }
    >;
    const pagine = ['/t/$tenantId/audit', '/t/$tenantId/esportazioni', '/t/$tenantId/analisi'].map(
      (percorso) => rotte[percorso]?.options.component,
    );
    // Il router scarica il blocco di una pagina solo finché questa ha `preload`.
    for (const pagina of pagine) expect(pagina?.preload).toBeTypeOf('function');
    await caricaArea('verifiche');
    await waitFor(() => {
      for (const pagina of pagine) expect(pagina?.preload).toBeUndefined();
    });
  });

  it('un errore di caricamento porta il nome dell’area e la causa, non il messaggio del browser', async () => {
    const causa = new TypeError('Failed to fetch dynamically imported module: x');
    vi.spyOn(AREE, 'impostazioni').mockRejectedValueOnce(causa);
    const errore = await caricaArea('impostazioni').catch((e: unknown) => e);
    expect(errore).toBeInstanceOf(ErroreCaricamentoArea);
    expect((errore as ErroreCaricamentoArea).area).toBe('impostazioni');
    expect((errore as ErroreCaricamentoArea).cause).toBe(causa);
    // Il router ricarica da solo la pagina se riconosce il messaggio del browser: qui no.
    expect((errore as ErroreCaricamentoArea).message).not.toMatch(/^Failed to fetch/);
  });
});
