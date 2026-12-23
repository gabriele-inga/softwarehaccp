import type { Cliente } from '@haccp/shared';

/** Prima chi ha più problemi da seguire: NC aperte, poi controlli mancati, poi scadenze. */
const GRAVITA_STATO = { attenzione: 0, da_configurare: 1, in_ordine: 2 } as const;
const perProblemi = (a: Cliente, b: Cliente) =>
  GRAVITA_STATO[a.stato] - GRAVITA_STATO[b.stato] ||
  b.ncAperte - a.ncAperte ||
  b.mancati - a.mancati ||
  b.scadenze - a.scadenze ||
  a.ragioneSociale.localeCompare(b.ragioneSociale, 'it');

/** F-430: le colonne per cui si ordina «I miei clienti». */
export const CHIAVI_ORDINE = [
  'problemi',
  'azienda',
  'nc',
  'mancati',
  'scadute',
  'esempio',
  'riesami',
  'approvazioni',
] as const;
export type ChiaveOrdine = (typeof CHIAVI_ORDINE)[number];
export type Direzione = 'asc' | 'desc';
export interface Ordine {
  chiave: ChiaveOrdine;
  direzione: Direzione;
}

/** Il conteggio di una colonna numerica; per le NC prima le gravi, poi tutte. */
const VALORE: Record<Exclude<ChiaveOrdine, 'problemi' | 'azienda'>, (c: Cliente) => number> = {
  nc: (c) => c.ncGravi * 10_000 + c.ncAperte,
  mancati: (c) => c.mancati,
  scadute: (c) => c.scadute * 10_000 + c.scadenze,
  esempio: (c) => c.valoriEsempio,
  riesami: (c) => c.riesami,
  approvazioni: (c) => c.daApprovare,
};

/** Direzione di partenza quando si sceglie una colonna: i numeri dal più alto, i nomi dalla A. */
export const direzioneIniziale = (chiave: ChiaveOrdine): Direzione =>
  chiave === 'azienda' ? 'asc' : 'desc';

export function ordinaClienti(
  clienti: readonly Cliente[],
  ordine: Ordine = { chiave: 'problemi', direzione: 'desc' },
): Cliente[] {
  const { chiave, direzione } = ordine;
  const segno = direzione === 'asc' ? 1 : -1;
  return [...clienti].sort((a, b) => {
    if (chiave === 'problemi') return segno * -perProblemi(a, b);
    if (chiave === 'azienda') return segno * a.ragioneSociale.localeCompare(b.ragioneSociale, 'it');
    return segno * (VALORE[chiave](a) - VALORE[chiave](b)) || perProblemi(a, b);
  });
}

/** F-430: «solo con problemi»: qualcosa da seguire o da configurare. */
export function haProblemi(c: Cliente): boolean {
  return c.stato !== 'in_ordine' || c.valoriEsempio > 0 || c.riesami > 0 || c.daApprovare > 0;
}
