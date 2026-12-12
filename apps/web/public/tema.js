// F-247: tema prima del primo disegno (niente lampo chiaro con il tema scuro). File esterno
// perché la CSP non ammette script in linea. Stessa logica di src/tema.ts, che poi la mantiene.
/* global window, document */
(function () {
  var scuro = false;
  try {
    var scelta = localStorage.getItem('haccp.tema');
    scuro =
      scelta === 'scuro' ||
      (scelta !== 'chiaro' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch {
    // archiviazione o matchMedia non disponibili: tema chiaro
  }
  document.documentElement.setAttribute('data-tema', scuro ? 'scuro' : 'chiaro');
})();
