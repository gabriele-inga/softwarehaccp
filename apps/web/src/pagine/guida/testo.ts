import { normalizza } from '../../componenti/ricerca-pagine.js';
import type { AreaGuida, ArticoloGuida } from '../../i18n/it/guida/tipi.js';

/** Traduce `ns:chiave` con i suoi segnaposto (la `t` di i18next, senza i tipi delle chiavi). */
export type Traduci = (chiave: string, parametri: Record<string, string>) => string;

export interface PezzoTesto {
  testo: string;
  /** Nome di una pagina, di un pulsante o di uno stato: si vede in grassetto. */
  nome: boolean;
}

/** Divide un testo della guida nei pezzi da scrivere, con i nomi presi dall'interfaccia. */
export function pezzi(testo: string, t: Traduci): PezzoTesto[] {
  return testo
    .split(/\[\[([^\]]+)\]\]/)
    .map((pezzo, i) => {
      if (i % 2 === 0) return { testo: pezzo, nome: false };
      const [chiave = '', ...parametri] = pezzo.split('|');
      const valori = Object.fromEntries(
        parametri.map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]),
      );
      return { testo: t(chiave, valori), nome: true };
    })
    .filter((p) => p.testo !== '');
}

export const testoSemplice = (testo: string, t: Traduci): string =>
  pezzi(testo, t)
    .map((p) => p.testo)
    .join('');

export interface Risultato {
  area: AreaGuida;
  articolo: ArticoloGuida;
}

export interface VoceIndice extends Risultato {
  titolo: string;
  intro: string;
  altro: string;
}

/** I testi già pronti per il confronto: si preparano una volta sola. */
export function indiceRicerca(guida: readonly AreaGuida[], t: Traduci): VoceIndice[] {
  const pronto = (testo: string) => normalizza(testoSemplice(testo, t));
  return guida.flatMap((area) =>
    area.articoli.map((articolo) => ({
      area,
      articolo,
      titolo: pronto(articolo.titolo),
      intro: pronto(`${articolo.intro} ${articolo.parole}`),
      altro: pronto(
        [...articolo.procedure.flatMap((p) => [p.titolo, ...p.passi]), ...articolo.daSapere].join(
          ' ',
        ),
      ),
    })),
  );
}

/**
 * Argomenti che contengono tutte le parole cercate, prima quelli che le hanno nel titolo, poi nel
 * riassunto, poi nel resto. A pari merito resta l'ordine della guida.
 */
export function cercaNellaGuida(indice: readonly VoceIndice[], cercato: string): Risultato[] {
  const parole = normalizza(cercato).split(/\s+/).filter(Boolean);
  if (parole.length === 0) return [];
  return indice
    .map((voce) => {
      let punti = 0;
      for (const parola of parole) {
        if (voce.titolo.includes(parola)) punti += 4;
        else if (voce.intro.includes(parola)) punti += 2;
        else if (voce.altro.includes(parola)) punti += 1;
        else return { voce, punti: 0 };
      }
      return { voce, punti };
    })
    .filter((r) => r.punti > 0)
    .sort((a, b) => b.punti - a.punti)
    .map(({ voce: { area, articolo } }) => ({ area, articolo }));
}
