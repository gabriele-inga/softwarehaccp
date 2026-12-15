/**
 * F-267: precaricamento delle aree. Dopo l'accesso, a browser inattivo, si scaricano una alla
 * volta le aree che il ruolo può aprire, così il cambio di area è immediato nella maggior parte
 * dei casi. (Al passaggio del puntatore o al focus su un collegamento ci pensa il router:
 * `defaultPreload: 'intent'` in `router.tsx`.)
 */
import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { gruppiVisibili, sezioniVisibili, type ContestoMenu } from '../menu.js';
import { areaDi, blocchiRaggiungibili, caricaArea, type NomeArea } from './indice.js';

/** Aree delle pagine che il contesto vede nel menu, nell'ordine del menu. */
export function areeDelMenu(router: AnyRouter, contesto: ContestoMenu | undefined): NomeArea[] {
  const rotte = router.routesByPath as Record<
    string,
    { options: { component?: unknown } } | undefined
  >;
  const pagine = [
    ...sezioniVisibili(contesto).flatMap((s) => s.voci.flatMap((v) => v.pagine)),
    ...gruppiVisibili(contesto).flatMap((g) => g.pagine),
  ];
  const aree = new Set<NomeArea>();
  for (const { to } of pagine) {
    const area = areaDi(rotte[to]?.options.component);
    if (area) aree.add(area);
  }
  return [...aree];
}

export interface OpzioniPrecaricatore {
  /** Scarica un'area (nei test: una funzione finta). */
  carica?: (area: NomeArea) => Promise<unknown>;
  /** Esegue `fn` al prossimo momento di inattività del browser. */
  inattivo?: (fn: () => void) => void;
  /** Vero se chi usa l'app ha chiesto al browser di risparmiare dati. */
  risparmioDati?: () => boolean;
  /** Vero se un blocco può arrivare adesso (rete, o service worker). */
  raggiungibili?: () => boolean;
  /** Esegue `fn` quando torna la rete. */
  allaRete?: (fn: () => void) => void;
}

/** `requestIdleCallback` dove c'è (non in Safari): altrimenti poco dopo, a pagina ormai disegnata. */
function quandoInattivo(fn: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn(), { timeout: 2000 });
  else setTimeout(fn, 1200);
}

function conRisparmioDati(): boolean {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return connection?.saveData === true;
}

function quandoTornaLaRete(fn: () => void): void {
  window.addEventListener('online', fn, { once: true });
}

/**
 * Coda delle aree da scaricare: una alla volta, ognuna in un momento di inattività. Senza rete
 * non si tenta (vedi `blocchiRaggiungibili`): si riparte quando torna. Un'area non arrivata non
 * è un errore: si richiederà quando la si apre, o al prossimo giro.
 */
export function creaPrecaricatore({
  carica = caricaArea,
  inattivo = quandoInattivo,
  risparmioDati = conRisparmioDati,
  raggiungibili = blocchiRaggiungibili,
  allaRete = quandoTornaLaRete,
}: OpzioniPrecaricatore = {}) {
  const coda: NomeArea[] = [];
  const richieste = new Set<NomeArea>();
  let attivo = false;

  const prossima = () => {
    if (coda.length === 0) {
      attivo = false;
      return;
    }
    inattivo(() => {
      if (!raggiungibili()) {
        attivo = false;
        allaRete(riparti);
        return;
      }
      const area = coda.shift();
      if (!area) {
        attivo = false;
        return;
      }
      carica(area)
        .catch(() => {
          richieste.delete(area);
        })
        .finally(prossima);
    });
  };
  const riparti = () => {
    if (attivo || coda.length === 0) return;
    attivo = true;
    prossima();
  };

  return {
    accoda(aree: readonly NomeArea[]): void {
      if (risparmioDati()) return;
      for (const area of aree) {
        if (richieste.has(area)) continue;
        richieste.add(area);
        coda.push(area);
      }
      riparti();
    },
  };
}

function eContesto(chiave: readonly unknown[], dati: unknown): dati is ContestoMenu {
  return (
    chiave.length === 3 &&
    chiave[0] === 't' &&
    chiave[2] === 'contesto' &&
    typeof dati === 'object' &&
    dati !== null &&
    'permessi' in dati
  );
}

/**
 * Collega il precaricamento all'app: ogni volta che arriva il contesto di un'azienda (ruolo e
 * permessi: lo chiede la shell dopo l'accesso) si accodano le aree del suo menu. Restituisce la
 * funzione che scollega.
 */
export function avviaPrecaricamentoAree(
  router: AnyRouter,
  queryClient: QueryClient,
  opzioni?: OpzioniPrecaricatore,
): () => void {
  const precaricatore = creaPrecaricatore(opzioni);
  return queryClient.getQueryCache().subscribe((evento) => {
    if (evento.type !== 'updated' || evento.action.type !== 'success') return;
    const dati: unknown = evento.query.state.data;
    if (eContesto(evento.query.queryKey, dati)) precaricatore.accoda(areeDelMenu(router, dati));
  });
}
