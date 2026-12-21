/** Numeri a schermo, all'italiana. */
const intero = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
const unDecimale = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });

/** `12345` → `12.345`. */
export const numero = (n: number): string => intero.format(n);

const UNITA = ['byte', 'kB', 'MB', 'GB', 'TB'] as const;

/** Uno spazio su disco, con l'unità più comoda da leggere (1 kB = 1.024 byte). */
export function spazio(byte: number): string {
  let valore = byte;
  let i = 0;
  while (valore >= 1024 && i < UNITA.length - 1) {
    valore /= 1024;
    i += 1;
  }
  return `${unDecimale.format(valore)}\u00a0${UNITA[i] ?? ''}`;
}
