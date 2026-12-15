import { useSyncExternalStore } from 'react';

/** Punto di interruzione `md` di Tailwind: da qui in su c'è la barra laterale. */
const QUERY_DESKTOP = '(min-width: 48rem)';

function iscrivi(avvisa: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const query = window.matchMedia(QUERY_DESKTOP);
  query.addEventListener('change', avvisa);
  return () => {
    query.removeEventListener('change', avvisa);
  };
}

/**
 * Vero su desktop. Serve dove telefono e desktop mostrano la stessa cosa in due forme (azienda e
 * sede nel guscio, azioni rapide nel banner o a riquadri): due copie nascoste a turno darebbero
 * due elementi con lo stesso nome. Senza `matchMedia` (test) vale il telefono.
 */
export function useDesktop(): boolean {
  return useSyncExternalStore(
    iscrivi,
    () => typeof window.matchMedia === 'function' && window.matchMedia(QUERY_DESKTOP).matches,
    () => false,
  );
}
