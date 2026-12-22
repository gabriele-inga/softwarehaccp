import { notifyManager } from '@tanstack/react-query';

/** Il contenuto della pagina dentro il guscio. */
export const ID_CONTENUTO = 'contenuto';

const PRESSO_LA_CIMA_PX = 90;

/** I titoli sopra un elemento, dal più vicino: dove andare se l'elemento sparisce. */
export function titoliSopra(elemento: Element, radice: HTMLElement): HTMLElement[] {
  const titoli: HTMLElement[] = [];
  for (let e = elemento.parentElement; e && radice.contains(e); e = e.parentElement) {
    const titolo = e.querySelector<HTMLElement>('h1, h2, h3');
    if (titolo && !titoli.includes(titolo)) titoli.push(titolo);
  }
  return titoli;
}

/**
 * Se il focus è andato perso (l'elemento che l'aveva non c'è più) va al primo titolo rimasto. Il
 * titolo di una finestra non conta: chiudendosi con l'animazione resta un momento nella pagina.
 */
export function salvaFocus(titoli: HTMLElement[]): void {
  if (document.activeElement !== document.body) return;
  const titolo = titoli.find((x) => x.isConnected && x.closest('dialog') === null);
  if (!titolo) return;
  titolo.tabIndex = -1;
  titolo.focus({ preventScroll: true });
}

/** Il primo testo che si vede sotto la barra in alto. */
const primoInVista = (radice: HTMLElement): Element | undefined =>
  [...radice.querySelectorAll('h1, h2, h3, p, li, dt, label')].find(
    (e) => e.getBoundingClientRect().bottom > PRESSO_LA_CIMA_PX,
  );

/**
 * Cambia ciò che si vede tenendo fermo il punto che si guarda. Se qualcosa si aggiunge sopra, lo
 * scorrimento si corregge della stessa misura; se sparisce la riga con il focus, il focus va al
 * titolo della sua sezione. Chrome e Firefox correggono già lo scorrimento da soli.
 */
export function senzaSalti(cambia: () => void): void {
  const radice = document.getElementById(ID_CONTENUTO);
  if (!radice) {
    cambia();
    return;
  }
  const conFocus = document.activeElement;
  const titoli = conFocus && radice.contains(conFocus) ? titoliSopra(conFocus, radice) : [];
  const correggeIlBrowser = 'overflowAnchor' in document.documentElement.style;
  const fermo = correggeIlBrowser || window.scrollY === 0 ? undefined : primoInVista(radice);
  const prima = fermo?.getBoundingClientRect().top ?? 0;

  // La pagina si ridisegna poco dopo: si corregge appena cambia, prima che si veda.
  const osserva = new MutationObserver(() => {
    if (fermo?.isConnected) {
      const spostato = fermo.getBoundingClientRect().top - prima;
      if (Math.abs(spostato) >= 1) window.scrollBy(0, spostato);
    }
    if (conFocus?.isConnected === false) salvaFocus(titoli);
  });
  osserva.observe(radice, { childList: true, subtree: true, characterData: true });
  cambia();
  // TanStack Query avvisa la pagina più tardi, con un timer: mettendosi in fila dopo quell'avviso si
  // smette a ridisegno avvenuto. I soli fotogrammi in Firefox possono scattare prima. I due che
  // seguono lasciano finire i ridisegni che ne nascono.
  notifyManager.schedule(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        osserva.disconnect();
      });
    });
  });
}

/** Mentre si preme un pulsante o un collegamento niente si sposta: si aprirebbe un'altra riga. */
export const staPremendo = (): boolean =>
  document.querySelector('button:active, a:active') !== null;
