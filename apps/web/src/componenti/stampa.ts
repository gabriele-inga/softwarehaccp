/**
 * Stampa di una parte sola della pagina: un'etichetta, un report, un avviso (F-145, F-238, F-270).
 * La parte ha l'attributo `data-stampa`; durante la stampa il resto non c'è proprio (`stili.css`),
 * invece di restare invisibile: occupando posto faceva uscire pagine bianche dopo l'etichetta.
 */
import { useEffect, useRef } from 'react';

/** Classe del body mentre si stampa; le regole stanno in `stili.css`. */
export const CLASSE_STAMPA = 'stampa-sola';

/** Apre la finestra di stampa con la sola parte `data-stampa` della pagina. */
export function stampaSola() {
  document.body.classList.add(CLASSE_STAMPA);
  try {
    window.print();
  } finally {
    document.body.classList.remove(CLASSE_STAMPA);
  }
}

/**
 * Per un foglio che si stampa appena compare: finché resta in pagina, anche la stampa dal menu del
 * browser (o da smartphone, dove la finestra si apre più tardi) riguarda solo il foglio.
 */
export function useStampaAppenaPronta() {
  // Una sola finestra di stampa anche con il doppio montaggio di StrictMode in sviluppo.
  const stampato = useRef(false);
  useEffect(() => {
    document.body.classList.add(CLASSE_STAMPA);
    if (!stampato.current) {
      stampato.current = true;
      window.print();
    }
    return () => {
      document.body.classList.remove(CLASSE_STAMPA);
    };
  }, []);
}
