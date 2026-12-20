/* Tema chiaro o scuro prima del primo disegno (niente lampo di pagina chiara). Script classico e
 * sincrono caricato nell'<head> di index.html: la CSP (`script-src 'self'`) non ammette script in
 * linea. Il CRM non salva niente nel browser: all'apertura vale il tema del sistema, poi
 * `src/web/tema.ts` applica la scelta fatta in Impostazioni finché la pagina resta aperta. */
/* global document, window */
'use strict';
(function () {
  var scuro =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.setAttribute('data-tema', scuro ? 'scuro' : 'chiaro');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', scuro ? '#0d1a2e' : '#275186');
})();
