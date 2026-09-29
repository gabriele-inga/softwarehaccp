import { fileURLToPath } from 'node:url';
import { createTransport } from 'nodemailer';
import { archivioSuFile } from './archivio-ancore.js';
import type { DefinizioneJob } from './coda.js';
import type { ConfigWorker } from './config.js';
import { jobEmail } from './email/invio.js';
import { jobPuliziaAuth } from './pulizia-auth.js';
import { avvisaOperatore, jobVerificaAudit } from './verifica-audit.js';

/** Cartella di default delle ancore (sviluppo): `.ancore-audit/` nella radice del repository. */
export const CARTELLA_ANCORE_DEFAULT = fileURLToPath(
  new URL('../../../.ancore-audit', import.meta.url),
);

/** Job registrati dal worker. I moduli aggiungono qui le proprie definizioni. */
export function creaJobs(config: ConfigWorker): readonly DefinizioneJob[] {
  const archivio = archivioSuFile(config.ancoraggioCartella ?? CARTELLA_ANCORE_DEFAULT);
  const { smtpUrl, ...opzioniEmail } = config.email;
  const email = jobEmail({ trasporto: createTransport(smtpUrl), ...opzioniEmail });
  return [
    jobPuliziaAuth(config.puliziaAuthGiorni),
    ...jobVerificaAudit({ archivio, avvisa: avvisaOperatore(email) }),
    email as DefinizioneJob,
  ];
}
