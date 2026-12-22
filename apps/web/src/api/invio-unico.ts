/**
 * F-401: un solo invio alla volta per modulo. `isPending` di una mutazione diventa vero solo al
 * disegno successivo: due o tre tocchi rapidi (o un doppio clic) arrivano prima e partirebbero
 * tutti. Il blocco qui è sincrono (un ref), quindi i tocchi in più vengono ignorati. Il server
 * fa la sua parte con l'id deciso dal client (nuovi tentativi dopo una risposta persa).
 */
import { useCallback, useRef } from 'react';

export function useInvioUnico() {
  const occupato = useRef(false);
  return useCallback(<T>(invio: () => Promise<T>): Promise<T | undefined> => {
    if (occupato.current) return Promise.resolve(undefined);
    occupato.current = true;
    // L'errore resta nello stato della mutazione, che il modulo mostra: qui non si propaga.
    return invio()
      .catch(() => undefined)
      .finally(() => {
        occupato.current = false;
      });
  }, []);
}
