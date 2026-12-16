/* F-270: decide prima del primo disegno se mostrare la schermata di caricamento (#avvio in
 * index.html). Si vede aprendo il software sulla sua pagina iniziale, una volta per scheda del
 * browser: non ricaricando, non aprendo una pagina interna e non da un codice QR, dove chi lavora
 * ha fretta. Chi chiede meno movimento non la vede. Dopo l'accesso la mostra invece
 * src/schermata-avvio.ts. Script classico perché la CSP non ammette script inline. */
/* global document, window */
'use strict';
(function () {
  var iniziale = /^\/(t\/[^/]+\/?)?$/.test(window.location.pathname);
  var gia = false;
  try {
    gia = sessionStorage.getItem('haccp.aperto') === '1';
    sessionStorage.setItem('haccp.aperto', '1');
  } catch {
    // Archiviazione non disponibile: la schermata si vede a ogni apertura.
  }
  var fermo =
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (iniziale && !gia && !fermo) document.documentElement.setAttribute('data-avvio', '');
})();
