/* F-247: tema chiaro/scuro prima del primo disegno (niente lampo di pagina chiara).
 * Script classico e sincrono caricato nell'<head> di index.html, dopo il meta theme-color: la CSP
 * (`script-src 'self'`) non ammette script inline. Stessa logica di src/tema.ts (chiave, valori,
 * colori della barra del browser), verificata da src/tema.test.ts. */
/* global document, window */
'use strict';
(function () {
  var preferenza = null;
  try {
    preferenza = localStorage.getItem('haccp.tema');
  } catch {
    // Archiviazione non disponibile (navigazione privata rigida): vale il sistema.
  }
  var scuro =
    preferenza === 'scuro' ||
    (preferenza !== 'chiaro' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  var radice = document.documentElement;
  radice.setAttribute('data-tema', scuro ? 'scuro' : 'chiaro');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', scuro ? '#0a0a0a' : '#0f766e');
})();
