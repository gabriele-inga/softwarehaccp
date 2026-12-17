/**
 * F-277: quale giro guidato è aperto e a che passo. Sta fuori dai componenti perché il giro passa
 * da una pagina all'altra e lo si avvia da punti diversi (pagina iniziale, Menu, guida). Solo in
 * memoria: se si ricarica la pagina il giro si chiude.
 */
import { useSyncExternalStore } from 'react';

export type IdGiro =
  'iniziale' | 'oggi' | 'produzione' | 'prodotti' | 'piano' | 'verifiche' | 'impostazioni';

export interface StatoGiro {
  giro: IdGiro;
  indice: number;
  /** Indirizzo da cui è partito: finito il giro si torna lì. */
  partenza: string;
}

let stato: StatoGiro | null = null;
const ascoltatori = new Set<() => void>();

function cambia(nuovo: StatoGiro | null): void {
  stato = nuovo;
  for (const avvisa of ascoltatori) avvisa();
}

export function avviaGiro(giro: IdGiro, partenza: string): void {
  // Da un giro all'altro si torna comunque dove si era prima del primo.
  cambia({ giro, indice: 0, partenza: stato?.partenza ?? partenza });
}

export function vaiAlPasso(indice: number): void {
  if (stato) cambia({ ...stato, indice });
}

export function chiudiGiro(): void {
  if (stato) cambia(null);
}

const iscrivi = (avvisa: () => void) => {
  ascoltatori.add(avvisa);
  return () => {
    ascoltatori.delete(avvisa);
  };
};

export function useStatoGiro(): StatoGiro | null {
  return useSyncExternalStore(iscrivi, () => stato);
}
