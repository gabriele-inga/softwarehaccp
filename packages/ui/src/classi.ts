type ValoreClasse = string | false | null | undefined;

/** Unisce le classi CSS valide, ignorando quelle condizionali false/vuote. */
export function classi(...valori: ValoreClasse[]): string {
  return valori.filter((v): v is string => typeof v === 'string' && v.trim() !== '').join(' ');
}
