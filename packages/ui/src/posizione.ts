/**
 * F-270: posto di ciò che si apre accanto a un pulsante (suggerimenti, pannellini, menu di riga).
 * Stanno nel «top layer» del browser con l'attributo `popover`: nessuna scheda con
 * `overflow: hidden` né barra con sfocatura li taglia, e si vedono anche sopra un `<dialog>`.
 */

/** Distanza dal pulsante e margine minimo dal bordo dello schermo (px). */
const DISTANZA = 8;

/** Falso in jsdom e nei browser senza `popover`: lì l'elemento resta `fixed` dov'è. */
export function haTopLayer(): boolean {
  return typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;
}

/** Valore dell'attributo: `manual` perché chiusura ed Esc li gestisce il componente. */
export const attributoPopover = (): 'manual' | undefined => (haTopLayer() ? 'manual' : undefined);

/**
 * Scrive in `--comparsa-x`, `--comparsa-y` e `--comparsa-altezza` il posto dell'elemento accanto
 * all'`ancora`: sotto, oppure sopra se sotto non c'è spazio e sopra ce n'è di più; mai fuori
 * dallo schermo. Con `lato` (F-294, colonne strette di icone) sta invece a destra dell'ancora, a
 * metà altezza, così non copre l'icona successiva.
 */
export function posiziona(
  elemento: HTMLElement,
  ancora: HTMLElement,
  allinea: 'inizio' | 'centro' | 'fine' | 'lato',
): void {
  // Prima di misurare si toglie il limite della volta precedente: conta l'altezza naturale.
  elemento.style.removeProperty('--comparsa-altezza');
  const a = ancora.getBoundingClientRect();
  const larghezzaVista = document.documentElement.clientWidth;
  const altezzaVista = window.innerHeight;
  const larghezza = elemento.offsetWidth;
  const altezza = elemento.scrollHeight;
  if (allinea === 'lato') {
    const xLato = Math.min(a.right + DISTANZA, larghezzaVista - larghezza - DISTANZA);
    const yLato = Math.min(a.top + a.height / 2 - altezza / 2, altezzaVista - altezza - DISTANZA);
    elemento.style.setProperty(
      '--comparsa-x',
      `${String(Math.round(Math.max(DISTANZA, xLato)))}px`,
    );
    elemento.style.setProperty(
      '--comparsa-y',
      `${String(Math.round(Math.max(DISTANZA, yLato)))}px`,
    );
    elemento.style.setProperty('--comparsa-altezza', `${String(altezzaVista - 2 * DISTANZA)}px`);
    return;
  }
  const x =
    allinea === 'centro'
      ? a.left + a.width / 2 - larghezza / 2
      : allinea === 'fine'
        ? a.right - larghezza
        : a.left;
  const postoSotto = altezzaVista - a.bottom - 2 * DISTANZA;
  const postoSopra = a.top - 2 * DISTANZA;
  const sopra = altezza > postoSotto && postoSopra > postoSotto;
  const massima = Math.max(sopra ? postoSopra : postoSotto, 0);
  const y = sopra ? a.top - DISTANZA - Math.min(altezza, massima) : a.bottom + DISTANZA;
  const dentro = Math.max(DISTANZA, Math.min(x, larghezzaVista - larghezza - DISTANZA));
  elemento.style.setProperty('--comparsa-x', `${String(Math.round(dentro))}px`);
  elemento.style.setProperty('--comparsa-y', `${String(Math.round(y))}px`);
  elemento.style.setProperty('--comparsa-altezza', `${String(Math.round(massima))}px`);
}
