/**
 * F-332: il Dipendente legge il piano «solo nella versione in vigore» (docs/08, riga `piano`):
 * vede la versione approvata e nient'altro (bozze, versioni in approvazione, rifiutate o
 * superate, confronto, proposte). Le altre versioni rispondono «non trovato», come se non
 * esistessero. Stessa regola delle procedure (`apps/api/src/procedure/rotte.ts`).
 */
import type { RigaPianoVersione } from '@haccp/db';
import type { ContestoRichiesta } from '../tenant/ambito.js';

export const soloVersioneInVigore = (ctx: ContestoRichiesta) => ctx.ruolo === 'dipendente';

/** La versione è leggibile da chi chiede (per il Dipendente solo quella approvata). */
export const versioneLeggibile = (ctx: ContestoRichiesta, v: Pick<RigaPianoVersione, 'stato'>) =>
  !soloVersioneInVigore(ctx) || v.stato === 'approvata';
