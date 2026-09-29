import { fileURLToPath } from 'node:url';
import { createTransport } from 'nodemailer';
import { archivioSuFile } from './archivio-ancore.js';
import type { DefinizioneJob } from './coda.js';
import type { ConfigWorker } from './config.js';
import { jobEmail } from './email/invio.js';
import { jobPuliziaAuth } from './pulizia-auth.js';
import { jobVerificaAudit } from './verifica-audit.js';

/** Cartella di default delle ancore (sviluppo): `.ancore-audit/` nella radice del repository. */
export const CARTELLA_ANCORE_DEFAULT = fileURLToPath(
  new URL('../../../.ancore-audit', import.meta.url),
);

/** Job registrati dal worker. I moduli aggiungono qui le proprie definizioni. */
export function creaJobs(config: ConfigWorker): readonly DefinizioneJob[] {
  const archivio = archivioSuFile(config.ancoraggioCartella ?? CARTELLA_ANCORE_DEFAULT);
  const { smtpUrl, mittente, urlBase } = config.email;
  return [
    jobPuliziaAuth(config.puliziaAuthGiorni),
    ...jobVerificaAudit({ archivio }),
    jobEmail({ trasporto: createTransport(smtpUrl), mittente, urlBase }) as DefinizioneJob,
  ];
}
