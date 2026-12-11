/**
 * F-236: sblocco assistito della verifica con codice via email, per chi è bloccato da troppi
 * codici errati (ad esempio un tentativo altrui con la sua password). Lo esegue l'operatore della
 * piattaforma dopo aver verificato l'identità fuori banda (`pnpm --filter @haccp/api
 * ops:sblocca-codice`): codici errati azzerati, sfide in corso annullate, evento
 * `codice_email_sbloccato` in `audit_accessi` con l'operatore. Le sessioni non si chiudono.
 */
import { auditAccesso, sbloccaCodiceEmail, type Db } from '@haccp/db';

export async function sbloccoAssistitoCodiceEmail(
  db: Db,
  { email, operatore }: { email: string; operatore: string },
): Promise<{ utenteId: string; sfideAnnullate: number } | null> {
  if (!operatore.trim()) throw new Error('Indicare l’operatore che esegue lo sblocco');
  const esito = await sbloccaCodiceEmail(db, email.trim());
  if (!esito) return null;
  await auditAccesso(db, {
    azione: 'codice_email_sbloccato',
    utenteId: esito.utenteId,
    operatore: operatore.trim(),
  });
  return esito;
}
