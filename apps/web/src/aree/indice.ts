/**
 * F-267 (difetto A-01): aree dell'app caricate a richiesta.
 *
 * Un'area è un modulo di questa cartella che riesporta le pagine di una parte del programma
 * (`operativita.ts`, `produzione.ts`…). `router.tsx` non importa quelle pagine: le chiede con
 * `daArea('produzione', 'PaginaLotti')`, e il bundler mette ogni area in un blocco a parte,
 * scaricato la prima volta che serve (o prima, a browser inattivo: `precarica.ts`).
 *
 * Nel blocco iniziale restano solo le pagine elencate in `docs/04-architettura.md` («Pagine
 * caricate per area»): le controlla `aree.test.ts`.
 */
import { lazyRouteComponent } from '@tanstack/react-router';

/** Ogni area con il suo `import()`: il percorso deve essere scritto per esteso (lo legge il bundler). */
export const AREE = {
  operativita: () => import('./operativita.js'),
  produzione: () => import('./produzione.js'),
  documenti: () => import('./documenti.js'),
  piano: () => import('./piano.js'),
  verifiche: () => import('./verifiche.js'),
  impostazioni: () => import('./impostazioni.js'),
  pubbliche: () => import('./pubbliche.js'),
  guida: () => import('./guida.js'),
} as const;

export type NomeArea = keyof typeof AREE;
type ModuloArea<A extends NomeArea> = Awaited<ReturnType<(typeof AREE)[A]>>;

export const NOMI_AREE = Object.keys(AREE) as NomeArea[];

/**
 * Il blocco di un'area non è arrivato: rete assente e area mai scaricata, oppure è uscita una
 * versione nuova e il file di quella aperta non c'è più. Il messaggio non è quello del browser
 * apposta: il router, riconoscendolo, ricaricherebbe la pagina da solo, e senza rete (e senza
 * service worker) si finirebbe sulla pagina d'errore del browser. Decide chi usa l'app, dalla
 * schermata di `ErrorePagina`.
 */
export class ErroreCaricamentoArea extends Error {
  readonly area: NomeArea;

  constructor(area: NomeArea, causa: unknown) {
    super(`Area «${area}» non caricata`, { cause: causa });
    this.name = 'ErroreCaricamentoArea';
    this.area = area;
  }
}

/**
 * Vero se ha senso chiedere un blocco: c'è la rete, oppure la pagina è servita dal service worker
 * (che i blocchi li ha tutti in precache). Conta perché i browser ricordano il download fallito
 * di un modulo finché la pagina non viene ricaricata (provato con Chromium): un tentativo senza
 * rete lascerebbe l'area inutilizzabile anche a rete tornata.
 */
export function blocchiRaggiungibili(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine || Boolean(navigator.serviceWorker?.controller);
}

/** Componenti di rotta creati da `daArea`, per area. */
const pagineDiArea = new Map<NomeArea, { preload?: () => Promise<unknown> | undefined }[]>();
const areePronte = new Map<NomeArea, Promise<void>>();

function importa<A extends NomeArea>(area: A): Promise<ModuloArea<A>> {
  if (!blocchiRaggiungibili()) {
    return Promise.reject(new ErroreCaricamentoArea(area, new Error('rete assente')));
  }
  return (AREE[area]() as Promise<ModuloArea<A>>).catch((causa: unknown) => {
    throw new ErroreCaricamentoArea(area, causa);
  });
}

/**
 * Arrivato il blocco, tutte le pagine dell'area sono pronte: ogni componente di rotta prende la
 * sua (dal blocco già in memoria), così aprirne una è immediato come quando le pagine stavano
 * tutte nello stesso file, senza passare dallo stato «in arrivo».
 */
function rendiPronta(area: NomeArea): Promise<void> {
  let pronta = areePronte.get(area);
  if (!pronta) {
    pronta = Promise.all((pagineDiArea.get(area) ?? []).map((pagina) => pagina.preload?.())).then(
      () => undefined,
    );
    areePronte.set(area, pronta);
  }
  return pronta;
}

/** Scarica (una volta sola: ci pensa il browser) il blocco dell'area e ne prepara le pagine. */
export function caricaArea<A extends NomeArea>(area: A): Promise<ModuloArea<A>> {
  return importa(area).then((modulo) => rendiPronta(area).then(() => modulo));
}

/**
 * Pagina di un'area come componente di rotta: il router ne scarica il blocco prima di mostrarla
 * (e quando il puntatore o il focus arrivano su un collegamento che la apre). Il nome della
 * pagina è controllato dal compilatore sulle esportazioni dell'area.
 */
export function daArea<A extends NomeArea, N extends string & keyof ModuloArea<A>>(
  area: A,
  pagina: N,
) {
  const componente = Object.assign(
    lazyRouteComponent<ModuloArea<A>, N>(
      () =>
        importa(area).then((modulo) => {
          // Prima questa pagina (la sta aspettando il router), subito dopo le altre dell'area.
          queueMicrotask(() => void rendiPronta(area));
          return modulo;
        }),
      pagina,
    ),
    { area },
  );
  pagineDiArea.set(area, [...(pagineDiArea.get(area) ?? []), componente]);
  return componente;
}

/** Area da cui arriva il componente di una rotta; `undefined` se sta nel blocco iniziale. */
export function areaDi(componente: unknown): NomeArea | undefined {
  if (typeof componente !== 'function') return undefined;
  const { area } = componente as { area?: unknown };
  return NOMI_AREE.find((nome) => nome === area);
}
