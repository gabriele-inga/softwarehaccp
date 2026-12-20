/**
 * Testi che citano l'interfaccia (guida F-276, giri guidati F-277): `[[namespace:chiave]]` diventa
 * il nome vero della pagina, del pulsante o dello stato, e si vede in grassetto.
 */
import { useTranslation } from 'react-i18next';

/** Traduce `ns:chiave` con i suoi segnaposto (la `t` di i18next, senza i tipi delle chiavi). */
export type Traduci = (chiave: string, parametri: Record<string, string>) => string;

export interface PezzoTesto {
  testo: string;
  /** Nome di una pagina, di un pulsante o di uno stato: si vede in grassetto. */
  nome: boolean;
  /** Per i nomi, la chiave `namespace:chiave` da cui vengono (F-292: i nomi di pagina si aprono). */
  chiave?: string;
}

/** Divide un testo nei pezzi da scrivere, con i nomi presi dall'interfaccia. */
export function pezzi(testo: string, t: Traduci): PezzoTesto[] {
  return testo
    .split(/\[\[([^\]]+)\]\]/)
    .map((pezzo, i): PezzoTesto => {
      if (i % 2 === 0) return { testo: pezzo, nome: false };
      const [chiave = '', ...parametri] = pezzo.split('|');
      const valori = Object.fromEntries(
        parametri.map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]),
      );
      return { testo: t(chiave, valori), nome: true, chiave };
    })
    .filter((p) => p.testo !== '');
}

export const testoSemplice = (testo: string, t: Traduci): string =>
  pezzi(testo, t)
    .map((p) => p.testo)
    .join('');

export function useTraduci(): Traduci {
  const { t } = useTranslation();
  // Le chiavi arrivano dai contenuti: che esistano tutte lo controllano i loro test.
  return t as unknown as Traduci;
}
