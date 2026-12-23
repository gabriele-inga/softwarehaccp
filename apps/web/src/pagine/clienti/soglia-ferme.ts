import { GIORNI_REGISTRAZIONI_FERME } from '@haccp/shared';
import { useState } from 'react';

/**
 * F-433: dopo quanti giorni senza registrazioni un cliente risulta «fermo». La scelta è del
 * consulente e resta in questo browser, come il menu compresso (`menu-compresso.ts`); nessuna
 * fonte fissa un valore (docs/ricerche/F-433-vista-consulente.md).
 */
export const CHIAVE_GIORNI_FERME = 'haccp.consulente.giorni-ferme';
/** Scelte offerte nel menu: solo comodità d'interfaccia, non valori normativi. */
export const SCELTE_GIORNI_FERME = [1, 2, 3, 5, 7, 14, 30] as const;

export function leggiGiorniFerme(): number {
  try {
    const n = Number(localStorage.getItem(CHIAVE_GIORNI_FERME));
    return SCELTE_GIORNI_FERME.find((s) => s === n) ?? GIORNI_REGISTRAZIONI_FERME;
  } catch {
    return GIORNI_REGISTRAZIONI_FERME;
  }
}

export function useGiorniFerme(): [number, (n: number) => void] {
  const [giorni, setGiorni] = useState(leggiGiorniFerme);
  const scegli = (n: number) => {
    setGiorni(n);
    try {
      localStorage.setItem(CHIAVE_GIORNI_FERME, String(n));
    } catch {
      // Senza archiviazione la scelta vale solo per questa pagina.
    }
  };
  return [giorni, scegli];
}
