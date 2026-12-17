import { testoSemplice, type Traduci } from '../../componenti/nomi-interfaccia.js';
import { normalizza } from '../../componenti/ricerca-pagine.js';
import type { AreaGuida, ArticoloGuida } from '../../i18n/it/guida/tipi.js';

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
