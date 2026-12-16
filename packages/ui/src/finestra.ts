import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Apertura e chiusura di un `<dialog>` modale (nata in `Dialogo` F-210, condivisa con
 * `PannelloLaterale` F-270). `showModal()` rende inerte il resto della pagina; all'apertura
 * riceve il focus il primo elemento con `data-autofocus` (o, se non c'è, quello con
 * `data-autofocus-riserva`: il titolo del pannello); alla chiusura, anche quando il componente
 * sparisce senza passare da `aperto={false}`, il focus torna dov'era. Dove `showModal` manca
 * (jsdom) si usa l'attributo `open`. `uscita` (una funzione sempre uguale) riceve l'elemento che si sta
 * chiudendo, ancora al suo posto: anima la chiusura, anche di una finestra smontata.
 */
export function useFinestraModale(
  aperto: boolean,
  uscita?: (finestra: HTMLDialogElement) => void,
): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d || !aperto) return;
    const prima = document.activeElement;
    if (typeof d.showModal === 'function') d.showModal();
    else d.setAttribute('open', '');
    const primo =
      d.querySelector<HTMLElement>('[data-autofocus]') ??
      d.querySelector<HTMLElement>('[data-autofocus-riserva]');
    primo?.focus();
    return () => {
      const dentro = d.contains(document.activeElement);
      uscita?.(d);
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
      const perso = dentro || document.activeElement === document.body;
      if (perso && prima instanceof HTMLElement && prima.isConnected) {
        prima.focus({ preventScroll: true });
      }
    };
  }, [aperto, uscita]);
  return ref;
}

/**
 * Esc premuto dentro una finestra o un pannellino (evento di React o del documento). Con il menu a
 * tendina disegnato dal browser (F-269) il tasto arriva anche qui: in quel caso chiude solo
 * l'elenco, non la finestra che lo contiene.
 */
export function escDaGestire(e: { key: string; target: EventTarget | null }): boolean {
  if (e.key !== 'Escape') return false;
  const menu = e.target instanceof Element ? e.target.closest('select') : null;
  if (!menu) return true;
  try {
    return !menu.matches(':open');
  } catch {
    // Browser senza la pseudo-classe `:open`: l'elenco è del sistema e tiene Esc per sé.
    return true;
  }
}
