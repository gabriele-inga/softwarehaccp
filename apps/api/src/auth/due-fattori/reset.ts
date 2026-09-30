/**
 * F-130: reset assistito della 2FA per chi ha perso telefono e codici di backup. Lo esegue
 * l'operatore della piattaforma dopo aver verificato l'identità fuori banda (script
 * `pnpm --filter @haccp/api ops:reset-2fa`): la 2FA torna da attivare, tutte le sessioni si
 * chiudono, l'evento va in `audit_accessi` con l'operatore.
 */
import { auditAccesso, resetDueFattori, type Db } from '@haccp/db';

export async function resetAssistitoDueFattori(
  db: Db,
  { email, operatore }: { email: string; operatore: string },
): Promise<{ utenteId: string; sessioniChiuse: number } | null> {
  if (!operatore.trim()) throw new Error('Indicare l’operatore che esegue il reset');
  const esito = await resetDueFattori(db, email.trim());
  if (!esito) return null;
  await auditAccesso(db, {
    azione: 'due_fattori_reset',
    utenteId: esito.utenteId,
    operatore: operatore.trim(),
  });
  return esito;
}
