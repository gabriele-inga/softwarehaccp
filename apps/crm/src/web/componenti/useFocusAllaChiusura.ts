import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { ID_CONTENUTO, salvaFocus, titoliSopra } from './senzaSalti.js';

/**
 * Alla chiusura di una finestra il focus torna al pulsante che l'ha aperta. Se la sua riga non c'è
 * più, o sparisce subito dopo (si è appena eliminata), va al titolo della sezione e non all'inizio
 * della pagina. Il riferimento va su un elemento dentro la finestra.
 */
export function useFocusAllaChiusura<T extends HTMLElement>(): RefObject<T | null> {
  const dentro = useRef<T>(null);
  // Al primo disegno la finestra non è ancora aperta: il focus è sul pulsante premuto.
  const [apre] = useState(() => document.activeElement);
  useLayoutEffect(() => {
    const radice = document.getElementById(ID_CONTENUTO) ?? document.body;
    // I titoli si cercano adesso: tolta la riga, non si saprebbe più dov'era.
    const titoli = [apre, dentro.current].flatMap((e) =>
      e && radice.contains(e) ? titoliSopra(e, radice) : [],
    );
    return () => {
      // Dopo la chiusura: prima la finestra prova a ridare il focus al pulsante.
      queueMicrotask(() => {
        if (apre?.isConnected && document.activeElement === apre) seSparisce(apre, titoli, radice);
        else salvaFocus(titoli);
      });
    };
  }, [apre]);
  return dentro;
}

/** Finché il focus resta sul pulsante: se la riga se ne va, il focus passa al titolo. */
function seSparisce(pulsante: Element, titoli: HTMLElement[], radice: HTMLElement): void {
  const basta = new AbortController();
  const osserva = new MutationObserver(() => {
    if (pulsante.isConnected) return;
    salvaFocus(titoli);
    basta.abort();
  });
  basta.signal.addEventListener('abort', () => {
    osserva.disconnect();
  });
  // Chi va altrove o tocca un altro punto ha scelto dove stare.
  for (const gesto of ['focusin', 'pointerdown']) {
    document.addEventListener(
      gesto,
      () => {
        basta.abort();
      },
      { signal: basta.signal, capture: true },
    );
  }
  osserva.observe(radice, { childList: true, subtree: true });
}
