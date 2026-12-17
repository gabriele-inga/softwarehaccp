/**
 * F-270: ciò che si apre in una finestra sopra il programma, e non in una pagina a parte da cui si
 * tornava solo con le frecce del browser. La finestra aperta sta nell'indirizzo della pagina che
 * c'è sotto (`?finestra=profilo`): il tasto indietro la chiude e un ricaricamento la riapre.
 */
export const FINESTRE = [
  'profilo',
  'guida',
  'clienti',
  'crea-azienda',
  'termini',
  'privacy',
] as const;
export type NomeFinestra = (typeof FINESTRE)[number];

export interface RicercaFinestra {
  finestra?: NomeFinestra | undefined;
  /** F-276: argomento aperto nella guida (`oggi-registri`) o un'area intera (`oggi`). */
  argomento?: string | undefined;
}

/** Parametro della rotta radice, quindi di ogni pagina. I nomi sconosciuti si ignorano. */
export function ricercaFinestra(search: Record<string, unknown>): RicercaFinestra {
  const finestra = FINESTRE.find((f) => f === search['finestra']);
  // Vale anche senza finestra: chi non ha un'azienda legge la guida come pagina (`/guida`).
  const argomento =
    typeof search['argomento'] === 'string' && /^[a-z0-9-]{1,80}$/.test(search['argomento'])
      ? search['argomento']
      : undefined;
  return {
    ...(finestra || 'finestra' in search ? { finestra } : {}),
    ...(argomento || 'argomento' in search ? { argomento } : {}),
  };
}

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** La finestra è stata aperta dalla pagina che c'è sotto: per chiuderla si torna indietro. */
    sopraLaPagina?: boolean;
  }
}
