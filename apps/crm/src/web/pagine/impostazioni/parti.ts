/** Le parti della pagina Impostazioni: il nome sta nell'indirizzo (`?parte=…`). */
export const PARTI_IMPOSTAZIONI = ['account', 'sicurezza', 'sessioni', 'etichette'] as const;
/** Il registro era una parte di questa pagina: il vecchio indirizzo porta a `/registro`. */
export const PARTE_REGISTRO = 'registro';
export type ParteImpostazioni = (typeof PARTI_IMPOSTAZIONI)[number];

export function leggiParte(valore: unknown): ParteImpostazioni | undefined {
  return PARTI_IMPOSTAZIONI.find((p) => p === valore);
}
