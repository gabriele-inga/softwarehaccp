import { fileURLToPath } from 'node:url';
import { createTransport } from 'nodemailer';
import { jobScansioneFile, scansioneClamd } from './antivirus.js';
import { archivioSuFile } from './archivio-ancore.js';
import { jobControlloBackup } from './controllo-backup.js';
import { jobControlloDisco } from './controllo-disco.js';
import type { DefinizioneJob } from './coda.js';
import { SMTP_CONSOLE, type ConfigWorker } from './config.js';
import { trasportoConsole } from './email/console.js';
import { jobEmail } from './email/invio.js';
import { jobNotifiche } from './notifiche.js';
import { jobDigest, jobNotificheEmail } from './notifiche-email.js';
import { jobControlliMancati, jobPianificazione } from './pianificazione.js';
import { jobPuliziaAuth } from './pulizia-auth.js';
import { jobPuliziaCaricamenti } from './pulizia-caricamenti.js';
import { jobScadenzaAccessi } from './scadenza-accessi.js';
import { jobScadenze } from './scadenze.js';
import { jobExport } from './export.js';
import { jobGiacenze } from './giacenze.js';
import { jobNotifichePush } from './push/notifiche-push.js';
import { jobPuliziaExport } from './pulizia-export.js';
import { stampanteChromium } from './pdf.js';
import { archivioWorker, eliminatoreStorage } from './storage.js';
import { avvisaOperatore, jobVerificaAudit } from './verifica-audit.js';

/** Cartella di default delle ancore (sviluppo): `.ancore-audit/` nella radice del repository. */
export const CARTELLA_ANCORE_DEFAULT = fileURLToPath(
  new URL('../../../.ancore-audit', import.meta.url),
);

/** Job registrati dal worker. I moduli aggiungono qui le proprie definizioni. */
export function creaJobs(config: ConfigWorker): readonly DefinizioneJob[] {
  const archivio = archivioSuFile(config.ancoraggioCartella ?? CARTELLA_ANCORE_DEFAULT);
  const { smtpUrl, ...opzioniEmail } = config.email;
  const trasporto = smtpUrl === SMTP_CONSOLE ? trasportoConsole() : createTransport(smtpUrl);
  const email = jobEmail({ trasporto, ...opzioniEmail });
  return [
    jobPuliziaAuth(config.puliziaAuthGiorni),
    ...jobPianificazione(),
    ...jobControlliMancati(),
    ...jobNotifiche(),
    ...jobNotificheEmail({ trasporto, ...opzioniEmail }),
    ...jobDigest({ trasporto, ...opzioniEmail }),
    // F-094 (corsia B): notifiche Web Push (annullate senza chiavi VAPID o funzione Pro).
    ...jobNotifichePush({ vapid: config.vapid }),
    ...jobScadenzaAccessi(),
    ...jobScadenze(),
    // F-146 (corsia B): avvisi sulle giacenze etichettate.
    ...jobGiacenze(),
    ...jobPuliziaCaricamenti({
      ore: config.caricamentiInAttesaOre,
      elimina: eliminatoreStorage(config.storage),
    }),
    ...jobVerificaAudit({ archivio, avvisa: avvisaOperatore(email) }),
    // F-076: Chromium parte solo alla prima esportazione.
    jobExport({
      stampa: stampanteChromium(config.chromium).stampa,
      archivio: archivioWorker(config.storage),
    }),
    ...jobPuliziaExport({ elimina: eliminatoreStorage(config.storage) }),
    // F-100: scansione antivirus dei file caricati (accodata dall'api).
    jobScansioneFile({
      scansiona: config.clamavUrl ? scansioneClamd(config.clamavUrl) : null,
      archivio: archivioWorker(config.storage),
    }),
    // F-091: allarme se i backup falliscono o mancano.
    ...(config.backupStatoDir
      ? [jobControlloBackup({ cartellaStato: config.backupStatoDir, email })]
      : []),
    // F-092: allarme se lo spazio su disco sta finendo.
    ...(config.disco ? [jobControlloDisco({ ...config.disco, email })] : []),
    email as DefinizioneJob,
  ];
}
