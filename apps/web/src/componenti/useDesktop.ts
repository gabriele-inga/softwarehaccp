import { useCallback, useSyncExternalStore } from 'react';
import { useGuidaAccantoAperta } from '../guida/accanto.js';

/** Punto di interruzione `md` di Tailwind: da qui in su c'è la barra laterale. */
const QUERY_DESKTOP = '(min-width: 48rem)';
/** Punto di interruzione `xl`: da qui in su gli elenchi sono tabelle (F-266). */
const QUERY_TABELLA = '(min-width: 80rem)';
/** F-292: con la guida accanto (24rem) una tabella ha lo stesso spazio solo da qui in su. */
const QUERY_TABELLA_CON_GUIDA = '(min-width: 104rem)';

const haMatchMedia = () => typeof window.matchMedia === 'function';

/** Vero finché la media query vale. Senza `matchMedia` (test) è falso: vale il telefono. */
function useMediaQuery(query: string): boolean {
  const iscrivi = useCallback(
    (avvisa: () => void) => {
      if (!haMatchMedia()) return () => undefined;
      const media = window.matchMedia(query);
      media.addEventListener('change', avvisa);
      return () => {
        media.removeEventListener('change', avvisa);
      };
    },
    [query],
  );
  return useSyncExternalStore(
    iscrivi,
    () => haMatchMedia() && window.matchMedia(query).matches,
    () => false,
  );
}

/**
 * Vero su desktop. Serve dove telefono e desktop mostrano la stessa cosa in due forme (azienda e
 * sede nel guscio, azioni rapide nel banner o a riquadri): due copie nascoste a turno darebbero
 * due elementi con lo stesso nome. Senza `matchMedia` (test) vale il telefono.
 */
export function useDesktop(): boolean {
  return useMediaQuery(QUERY_DESKTOP);
}

/**
 * F-270: vero dove un elenco è una tabella. Le righe hanno pulsanti e menu: nel documento c'è una
 * forma sola, così ogni nome accessibile resta unico.
 */
export function useSchermoTabella(): boolean {
  const largo = useMediaQuery(QUERY_TABELLA);
  const moltoLargo = useMediaQuery(QUERY_TABELLA_CON_GUIDA);
  // F-292: il pannello della guida toglie spazio alla pagina: l'elenco torna a righe.
  return useGuidaAccantoAperta() ? moltoLargo : largo;
}

/**
 * F-292: vero dove c'è posto per la guida in un pannello a destra del programma. Sotto, la guida
 * accanto è la barra «Torna alla guida».
 */
export function useSchermoAffiancato(): boolean {
  return useMediaQuery(QUERY_TABELLA);
}
