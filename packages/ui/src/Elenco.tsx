import type { ComponentProps } from 'react';
import { classi } from './classi.js';

/**
 * Riga cliccabile di un elenco dentro una `Scheda spaziatura="nessuno"`: alta almeno 48 px,
 * a tutta larghezza, con evidenza al passaggio. Da applicare al link/pulsante della riga.
 */
export const classiRigaElenco =
  'flex min-h-tocco w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-superficie-tenue/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento';

export type ProprietaElencoRighe = ComponentProps<'ul'>;

/** Elenco di righe separate da divisori (le righe sono `<li>`). */
export function ElencoRighe({ className, ...props }: ProprietaElencoRighe) {
  return <ul className={classi('flex flex-col divide-y divide-bordo', className)} {...props} />;
}
