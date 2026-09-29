import { emailUtenteAttivo } from '@haccp/db';
import { CODA_EMAIL, schemaJobEmail } from '@haccp/shared';
import type { Transporter } from 'nodemailer';
import { definisciJob, type DefinizioneJob } from '../coda.js';
import { componiEmail } from './modelli.js';

export interface OpzioniEmail {
  trasporto: Pick<Transporter, 'sendMail'>;
  /** Mittente, es. `Registri HACCP <noreply@esempio.it>`. */
  mittente: string;
  /** Origine pubblica dell'app, per i link (`AUTH_BASE_URL`). */
  urlBase: string;
}

/**
 * Job `email`: legge l'indirizzo del destinatario al momento dell'invio (utente attivo), compone il
 * modello e invia via SMTP. Un errore di invio fa ripetere il job con backoff (F-008). Il log
 * riporta modello e id, mai l'indirizzo.
 */
export function jobEmail(o: OpzioniEmail): DefinizioneJob<ReturnType<typeof schemaJobEmail.parse>> {
  return definisciJob({
    nome: CODA_EMAIL,
    dati: schemaJobEmail,
    esegui: async (dati, { db, log }) => {
      const { utenteId } = dati.destinatario;
      const a = await emailUtenteAttivo(db, utenteId);
      if (a === null) {
        log('info', 'email non inviata: destinatario inesistente o non attivo', {
          modello: dati.modello,
          utenteId,
        });
        return;
      }
      const email = componiEmail(dati.modello, dati.parametri, o.urlBase);
      const info = (await o.trasporto.sendMail({
        from: o.mittente,
        to: a,
        subject: email.oggetto,
        text: email.testo,
        html: email.html,
      })) as { messageId?: string };
      log('info', 'email inviata', { modello: dati.modello, utenteId, messageId: info.messageId });
    },
  });
}
