import { emailUtenteAttivo, leggiInvito, UTENTE_SISTEMA, withTenant, type Db } from '@haccp/db';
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
  /** Indirizzo dell'operatore piattaforma (`OPERATORE_EMAIL`), per gli allarmi (F-128). */
  operatore?: string;
}

/** F-020: indirizzo dell'invito, solo se ancora valido (non accettato, revocato o scaduto). */
async function emailInvitoValido(db: Db, tenantId: string, invitoId: string) {
  const inv = await withTenant(db, { tenantId, userId: UTENTE_SISTEMA, sedi: '*' }, (tx) =>
    leggiInvito(tx, invitoId),
  );
  if (!inv || inv.accettatoIl || inv.revocatoIl || inv.scadeIl <= new Date()) return null;
  return inv.email;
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
      const d = dati.destinatario;
      const idLog =
        d.tipo === 'utente'
          ? { utenteId: d.utenteId }
          : d.tipo === 'invito'
            ? { invitoId: d.invitoId }
            : { destinatario: 'operatore' };
      const a =
        d.tipo === 'utente'
          ? await emailUtenteAttivo(db, d.utenteId)
          : d.tipo === 'invito'
            ? await emailInvitoValido(db, d.tenantId, d.invitoId)
            : (o.operatore ?? null);
      if (a === null) {
        log(
          d.tipo === 'operatore' ? 'errore' : 'info',
          'email non inviata: destinatario inesistente, non attivo o non configurato',
          {
            modello: dati.modello,
            ...idLog,
          },
        );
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
      log('info', 'email inviata', { modello: dati.modello, ...idLog, messageId: info.messageId });
    },
  });
}
