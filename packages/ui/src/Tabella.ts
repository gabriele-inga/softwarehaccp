/**
 * Classi della tabella dei dati (da usare dentro `Scheda spaziatura="nessuno"`): intestazione
 * grigia, celle con spaziatura uniforme, righe separate con evidenza al passaggio.
 */
export const classiTabella = {
  tabella: 'w-full border-collapse text-left text-sm',
  intestazione: 'bg-superficie-tenue text-xs font-semibold text-neutro-600',
  cellaIntestazione: 'border-b border-bordo px-4 py-2.5 font-semibold',
  riga: 'border-b border-bordo last:border-b-0 align-top hover:bg-superficie-tenue',
  cella: 'px-4 py-3',
} as const;
