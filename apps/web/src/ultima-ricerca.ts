/**
 * F-270: i filtri con cui si è lasciato ogni elenco. La freccia «Torna all'elenco» di una scheda
 * (`Indietro`) li rimette nell'indirizzo, come fa il tasto indietro del browser. Restano in
 * memoria per la durata della pagina e si dimenticano all'accesso: su un tablet condiviso il
 * prossimo operatore non trova la ricerca di chi c'era prima.
 */
import { PERCORSI_ACCESSO } from './accesso.js';

interface Luogo {
  pathname: string;
  search: object;
}

/** Le parti del router che servono qui: nei test ogni router ha la sua memoria. */
interface RouterConEventi {
  subscribe: (
    evento: 'onBeforeNavigate',
    ascolta: (e: { fromLocation?: Luogo; toLocation: Luogo }) => void,
  ) => unknown;
}

const memoria = new WeakMap<object, Map<string, object>>();

export function ricordaRicerche(router: RouterConEventi): void {
  const ricerche = new Map<string, object>();
  memoria.set(router, ricerche);
  router.subscribe('onBeforeNavigate', ({ fromLocation, toLocation }) => {
    if (PERCORSI_ACCESSO.includes(toLocation.pathname)) ricerche.clear();
    else if (fromLocation) {
      // La finestra aperta sopra l'elenco (profilo, guida, termini) non è un filtro.
      const filtri = Object.entries(fromLocation.search).filter(
        ([nome]) => nome !== 'finestra' && nome !== 'argomento',
      );
      ricerche.set(fromLocation.pathname, Object.fromEntries(filtri));
    }
  });
}

/** La ricerca con cui si è lasciato `percorso`; niente se non c'erano filtri. */
export function ultimaRicerca(router: object, percorso: string): object | undefined {
  const ricerca = memoria.get(router)?.get(percorso);
  return ricerca && Object.keys(ricerca).length > 0 ? ricerca : undefined;
}
