import type { Cliente } from '@haccp/shared';

/** Prima chi ha più problemi da seguire: NC aperte, poi controlli mancati, poi scadenze. */
const GRAVITA_STATO = { attenzione: 0, da_configurare: 1, in_ordine: 2 } as const;
export function ordinaClienti(clienti: readonly Cliente[]): Cliente[] {
  return [...clienti].sort(
    (a, b) =>
      GRAVITA_STATO[a.stato] - GRAVITA_STATO[b.stato] ||
      b.ncAperte - a.ncAperte ||
      b.mancati - a.mancati ||
      b.scadenze - a.scadenze ||
      a.ragioneSociale.localeCompare(b.ragioneSociale, 'it'),
  );
}
