import { classi } from './classi.js';

export interface ProprietaScheletro {
  /** Misure della sagoma (es. `h-8 w-24`): le stesse del contenuto che sostituisce. */
  className?: string;
}

/**
 * F-262: sagoma al posto di un contenuto che sta arrivando (un numero, una riga, un grafico), così
 * la pagina non salta quando i dati arrivano. È decorativa: chi la usa mette `aria-busy` sul
 * blocco e un testo «Caricamento…» per i lettori di schermo. Senza pulsazione per chi chiede meno
 * movimento.
 */
export function Scheletro({ className }: ProprietaScheletro) {
  return (
    <span
      aria-hidden="true"
      data-scheletro=""
      className={classi(
        'block animate-pulse rounded-md bg-neutro-300/50 motion-reduce:animate-none',
        className,
      )}
    />
  );
}
