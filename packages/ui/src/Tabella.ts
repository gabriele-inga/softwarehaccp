/**
 * Classi della tabella dei dati (da usare dentro `Scheda spaziatura="nessuno"`): intestazione
 * tenue, celle con spaziatura uniforme, righe separate con evidenza al passaggio. F-260:
 * intestazione ed evidenza sono semitrasparenti, perché la scheda sotto è di vetro.
 */
export const classiTabella = {
  tabella: 'w-full border-collapse text-left text-sm',
  intestazione: 'bg-superficie-tenue/60 text-xs font-semibold text-neutro-600',
  cellaIntestazione: 'border-b border-bordo px-4 py-2.5 font-semibold',
  riga: 'border-b border-bordo last:border-b-0 align-top hover:bg-superficie-tenue/70',
  cella: 'px-4 py-3',
} as const;
