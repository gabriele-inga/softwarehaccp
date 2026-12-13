/**
 * F-237: HTML prodotto dalla conversione di un documento Word, ricostruito con una lista di
 * elementi e attributi ammessi. Il testo di partenza si legge con `DOMParser` (documento inerte:
 * niente script né caricamenti) e si copia nodo per nodo in un frammento nuovo: nessun attributo
 * di evento, stile o classe, link solo http(s)/mailto, immagini solo `data:` raster.
 */

/** Elementi copiati così come sono (senza attributi, salvo quelli sotto). */
const AMMESSI = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'sub',
  'sup',
  'ul',
  'ol',
  'li',
  'table',
  'caption',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'a',
  'img',
  'blockquote',
  'pre',
  'code',
  'hr',
]);

/** Elementi eliminati con tutto il contenuto. Gli altri sconosciuti lasciano solo i figli. */
const SCARTATI = new Set([
  'script',
  'style',
  'template',
  'noscript',
  'iframe',
  'frame',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'button',
  'select',
  'textarea',
  'link',
  'meta',
  'base',
  'audio',
  'video',
  'source',
  'head',
  'title',
]);

const LINK_AMMESSO = /^(https?:|mailto:)/i;
const IMMAGINE_AMMESSA = /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=\s]*$/i;
const NUMERO = /^\d{1,3}$/;

function copiaAttributi(da: Element, a: HTMLElement): void {
  const tag = a.tagName.toLowerCase();
  if (tag === 'a') {
    const href = da.getAttribute('href')?.trim() ?? '';
    if (LINK_AMMESSO.test(href)) {
      a.setAttribute('href', href);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }
  } else if (tag === 'img') {
    const src = da.getAttribute('src')?.trim() ?? '';
    if (IMMAGINE_AMMESSA.test(src)) a.setAttribute('src', src);
    a.setAttribute('alt', da.getAttribute('alt') ?? '');
  } else if (tag === 'td' || tag === 'th') {
    for (const nome of ['colspan', 'rowspan']) {
      const valore = da.getAttribute(nome);
      if (valore && NUMERO.test(valore)) a.setAttribute(nome, valore);
    }
  }
}

function copia(nodo: Node, destinazione: Node, documento: Document): void {
  for (const figlio of Array.from(nodo.childNodes)) {
    if (figlio.nodeType === Node.TEXT_NODE) {
      destinazione.appendChild(documento.createTextNode(figlio.textContent ?? ''));
    } else if (figlio.nodeType === Node.ELEMENT_NODE) {
      const el = figlio as Element;
      const tag = el.tagName.toLowerCase();
      if (SCARTATI.has(tag)) continue;
      if (AMMESSI.has(tag)) {
        const nuovo = documento.createElement(tag);
        copiaAttributi(el, nuovo);
        // Un'immagine senza sorgente ammessa non si mostra.
        if (tag === 'img' && !nuovo.hasAttribute('src')) continue;
        copia(el, nuovo, documento);
        destinazione.appendChild(nuovo);
      } else {
        copia(el, destinazione, documento);
      }
    }
    // Commenti, istruzioni di elaborazione e simili: scartati.
  }
}

/** Frammento sicuro da inserire nella pagina (`replaceChildren`), mai come `innerHTML`. */
export function sanificaHtml(html: string, documento: Document = document): DocumentFragment {
  const inerte = new DOMParser().parseFromString(html, 'text/html');
  const frammento = documento.createDocumentFragment();
  copia(inerte.body, frammento, documento);
  return frammento;
}
