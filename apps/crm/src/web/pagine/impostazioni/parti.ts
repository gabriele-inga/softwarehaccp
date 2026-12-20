/** Le parti della pagina Impostazioni: il nome sta nell'indirizzo (`?parte=…`). */
export const PARTI_IMPOSTAZIONI = ['account', 'sicurezza', 'sessioni', 'registro'] as const;
export type ParteImpostazioni = (typeof PARTI_IMPOSTAZIONI)[number];

export function leggiParte(valore: unknown): ParteImpostazioni | undefined {
  return PARTI_IMPOSTAZIONI.find((p) => p === valore);
}
