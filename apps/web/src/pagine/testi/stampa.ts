/** F-238: stampa (e PDF dal browser) della sola anteprima del documento. */
const CLASSE_BODY_STAMPA = 'print:invisible';

export function stampaAnteprima() {
  document.body.classList.add(CLASSE_BODY_STAMPA);
  try {
    window.print();
  } finally {
    document.body.classList.remove(CLASSE_BODY_STAMPA);
  }
}
