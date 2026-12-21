import { useCallback, useSyncExternalStore } from 'react';

const haMatchMedia = () => typeof window.matchMedia === 'function';

/** Vero finché la media query vale. Senza `matchMedia` (prove) è falso: vale il telefono. */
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
  return useSyncExternalStore(iscrivi, () => haMatchMedia() && window.matchMedia(query).matches);
}

/** Da 768 px (`md`): c'è la barra laterale e i filtri stanno in riga. */
export const useDesktop = () => useMediaQuery('(min-width: 48rem)');

/** Da 1280 px (`xl`) gli elenchi sono tabelle, sotto sono righe: come nel programma. */
export const useSchermoTabella = () => useMediaQuery('(min-width: 80rem)');
