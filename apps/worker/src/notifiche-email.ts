/**
 * Notifiche via email (F-071, docs/09).
 * - `notifiche-email`: ogni minuto, per ogni tenant, spedisce gli invii in coda (canale email
 *   della regola) con solo titolo e link; un errore ritenta con backoff (1, 2, 4, 8 minuti) fino
 *   a 5 tentativi, poi l'invio resta `fallita`. Destinatario non più attivo ⇒ `annullata`.
 * - `notifiche-digest`: ogni ora sceglie gli utenti la cui ora del digest (Europe/Rome) è quella
 *   corrente e accoda un job per utente: un solo riepilogo per tutte le aziende, con le notifiche
 *   non lette e non ancora riepilogate, poi segnate come incluse.
 */
import {
  emailUtenteAttivo,
  esitoInvio,
  impostazioniDigest,
  inviiDaFare,
  notificheDigestCandidate,
  salvaDigest,
  segnaInDigest,
  UTENTE_SISTEMA,
  withUtente,
} from '@haccp/db';
import { dataLocale, ORA_DIGEST_PREDEFINITA, oraLocale } from '@haccp/shared';
import { z } from 'zod';
import {
  definisciJob,
  idDeterministico,
  jobPerTenant,
  jobSuTuttiITenant,
  type DefinizioneJob,
} from './coda.js';
import type { OpzioniEmail } from './email/invio.js';
import { componiDigest, componiEmail } from './email/modelli.js';

export const CRON_NOTIFICHE_EMAIL = '* * * * *';
export const NOME_NOTIFICHE_EMAIL = 'notifiche-email';
export const NOME_NOTIFICHE_EMAIL_TENANT = 'notifiche-email-tenant';
export const CRON_DIGEST = '2 * * * *';
export const NOME_DIGEST = 'notifiche-digest';
export const NOME_DIGEST_UTENTE = 'notifiche-digest-utente';

type Email = Pick<OpzioniEmail, 'trasporto' | 'mittente' | 'urlBase'>;

export function jobNotificheEmail(
  o: Email,
  adesso: () => Date = () => new Date(),
): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_NOTIFICHE_EMAIL_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { db, log }) => {
      const ora = adesso();
      let inviate = 0;
      for (const invio of await inviiDaFare(tx, ora)) {
        const indirizzo = await emailUtenteAttivo(db, invio.utenteId);
        if (indirizzo === null) {
          await esitoInvio(tx, invio, { tipo: 'annullata' }, ora);
          continue;
        }
        try {
          const email = componiEmail(
            'notifica',
            { titolo: invio.titolo, percorso: invio.link },
            o.urlBase,
          );
          await o.trasporto.sendMail({
            from: o.mittente,
            to: indirizzo,
            subject: email.oggetto,
            text: email.testo,
            html: email.html,
          });
          await esitoInvio(tx, invio, { tipo: 'inviata' }, ora);
          inviate += 1;
        } catch (e) {
          const errore = e instanceof Error ? e.message : String(e);
          await esitoInvio(tx, invio, { tipo: 'errore', errore }, ora);
          log('errore', 'email di notifica non inviata', {
            tenantId,
            invioId: invio.id,
            tentativo: invio.tentativi + 1,
          });
        }
      }
      if (inviate > 0) log('info', 'email di notifica inviate', { tenantId, inviate });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_NOTIFICHE_EMAIL,
    cron: CRON_NOTIFICHE_EMAIL,
    job: perTenant,
    dati: {},
    finestraSecondi: 60,
  });
  return [fanOut, perTenant as DefinizioneJob];
}

export function jobDigest(o: Email, adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perUtente = definisciJob({
    nome: NOME_DIGEST_UTENTE,
    dati: z.object({ utenteId: z.uuid(), giorno: z.iso.date() }),
    esegui: async ({ utenteId, giorno }, { db, log }) => {
      const indirizzo = await emailUtenteAttivo(db, utenteId);
      await withUtente(db, UTENTE_SISTEMA, async (tx) => {
        const voci = (await notificheDigestCandidate(tx)).filter((n) => n.utenteId === utenteId);
        const esistente = (await impostazioniDigest(tx)).find((d) => d.utenteId === utenteId);
        if (esistente?.ultimoInvio === giorno || esistente?.attivo === false) return;
        if (voci.length === 0 || indirizzo === null) return;
        const d = await salvaDigest(tx, utenteId, {
          ora: esistente?.ora ?? ORA_DIGEST_PREDEFINITA,
          ultimoInvio: giorno,
        });
        const email = componiDigest(voci, d.tokenDisiscrizione, o.urlBase);
        await segnaInDigest(
          tx,
          utenteId,
          voci.map((v) => v.id),
        );
        // Ultimo passo: se l'invio fallisce la transazione si annulla e pg-boss ritenta.
        await o.trasporto.sendMail({
          from: o.mittente,
          to: indirizzo,
          subject: email.oggetto,
          text: email.testo,
          html: email.html,
        });
        log('info', 'digest inviato', { utenteId, voci: voci.length });
      });
    },
  });
  const pianifica = definisciJob({
    nome: NOME_DIGEST,
    dati: z.object({}).strict(),
    ricorrenza: { cron: CRON_DIGEST, dati: {} },
    esegui: async (_, { db, accoda, log }) => {
      const ora = adesso();
      const giorno = dataLocale(ora);
      const oraCorrente = oraLocale(ora);
      const utenti = await withUtente(db, UTENTE_SISTEMA, async (tx) => {
        const impostazioni = new Map((await impostazioniDigest(tx)).map((d) => [d.utenteId, d]));
        const conVoci = new Set((await notificheDigestCandidate(tx)).map((n) => n.utenteId));
        return [...conVoci].filter((u) => {
          const d = impostazioni.get(u);
          return (
            (d?.attivo ?? true) &&
            (d?.ora ?? ORA_DIGEST_PREDEFINITA) === oraCorrente &&
            d?.ultimoInvio !== giorno
          );
        });
      });
      for (const utenteId of utenti) {
        await accoda(
          perUtente,
          { utenteId, giorno },
          { id: idDeterministico(`${NOME_DIGEST_UTENTE}|${utenteId}|${giorno}`) },
        );
      }
      if (utenti.length > 0) log('info', 'digest accodati', { n: utenti.length });
    },
  });
  return [pianifica as DefinizioneJob, perUtente as DefinizioneJob];
}
