/** Classe del body mentre si stampa una parte sola; le regole stanno in `stili.css`. */
export const CLASSE_STAMPA = 'stampa-sola';

/** Apre la finestra di stampa con la sola parte `data-stampa` della pagina. */
export function stampaSola(): void {
  document.body.classList.add(CLASSE_STAMPA);
  try {
    window.print();
  } finally {
    document.body.classList.remove(CLASSE_STAMPA);
  }
}
