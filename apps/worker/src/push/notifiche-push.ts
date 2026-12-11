/**
 * Notifiche push (F-094, corsia B; docs/09): ogni minuto, per ogni tenant, consegna gli invii in
 * coda del canale `push` a tutti i browser iscritti del destinatario, con titolo, testo e link
 * cifrati (RFC 8291). Solo per le aziende con la funzione `notifiche_push` e con le chiavi VAPID
 * configurate (altrimenti l'invio si annulla). Servizio push che risponde 404/410: iscrizione
 * cancellata. Errore: backoff come per le email (1, 2, 4, 8 minuti, massimo 5 tentativi).
 * Si invia solo agli host dei servizi push dei browser (`SERVIZI_PUSH`).
 */
import {
  emailUtenteAttivo,
  esitoInvio,
  esitoSottoscrizionePush,
  inviiDaFare,
  pianoTenant,
  sottoscrizioniPush,
} from '@haccp/db';
import {
  endpointPushAmmesso,
  funzioniEffettive,
  PIANI,
  schemaFeatureFlags,
  type MessaggioPush,
  type Piano,
} from '@haccp/shared';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from '../coda.js';
import { inviaPush, type ChiaviVapid } from './web-push.js';

export const CRON_NOTIFICHE_PUSH = '* * * * *';
export const NOME_NOTIFICHE_PUSH = 'notifiche-push';
export const NOME_NOTIFICHE_PUSH_TENANT = 'notifiche-push-tenant';

export interface OpzioniPush {
  /** Assenti: push non configurate, gli invii si annullano. */
  vapid: ChiaviVapid | undefined;
  /** Solo nei test: endpoint finto e invio. */
  endpointAmmesso?: (endpoint: string) => boolean;
  invia?: typeof fetch;
}

export function jobNotifichePush(
  o: OpzioniPush,
  adesso: () => Date = () => new Date(),
): DefinizioneJob[] {
  const ammesso = o.endpointAmmesso ?? endpointPushAmmesso;
  const perTenant = jobPerTenant({
    nome: NOME_NOTIFICHE_PUSH_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { db, log }) => {
      const ora = adesso();
      const invii = await inviiDaFare(tx, ora, 100, 'push');
      if (invii.length === 0) return;
      const t = await pianoTenant(tx);
      const piano: Piano = PIANI.find((p) => p === t?.piano) ?? 'base';
      const attiva =
        o.vapid !== undefined &&
        funzioniEffettive(piano, schemaFeatureFlags.parse(t?.featureFlags ?? {})).includes(
          'notifiche_push',
        );
      let consegnate = 0;
      for (const invio of invii) {
        const iscrizioni =
          attiva && (await emailUtenteAttivo(db, invio.utenteId)) !== null
            ? (await sottoscrizioniPush(tx, invio.utenteId)).filter((s) => ammesso(s.endpoint))
            : [];
        if (!o.vapid || iscrizioni.length === 0) {
          await esitoInvio(tx, invio, { tipo: 'annullata' }, ora);
          continue;
        }
        const messaggio: MessaggioPush = {
          titolo: invio.titolo,
          corpo: invio.corpo,
          link: invio.link,
        };
        const testo = Buffer.from(JSON.stringify(messaggio));
        let ok = 0;
        let scadute = 0;
        let errore: string | null = null;
        for (const s of iscrizioni) {
          let esito;
          try {
            esito = await inviaPush(s, testo, o.vapid, ora, o.invia);
          } catch (e) {
            esito = { errore: e instanceof Error ? e.message : String(e) };
          }
          if (esito === 'consegnato') ok += 1;
          else if (esito === 'scaduta') scadute += 1;
          else errore = esito.errore;
          await esitoSottoscrizionePush(
            tx,
            s.id,
            typeof esito === 'string' ? esito : 'errore',
            ora,
          );
        }
        if (ok > 0) {
          await esitoInvio(tx, invio, { tipo: 'inviata' }, ora);
          consegnate += 1;
        } else if (errore === null) {
          // Tutte le iscrizioni erano scadute (e ora cancellate): niente da ritentare.
          await esitoInvio(tx, invio, { tipo: 'annullata' }, ora);
        } else {
          await esitoInvio(tx, invio, { tipo: 'errore', errore }, ora);
          log('errore', 'notifica push non consegnata', {
            tenantId,
            invioId: invio.id,
            tentativo: invio.tentativi + 1,
          });
        }
        if (scadute > 0) log('info', 'iscrizioni push scadute rimosse', { tenantId, scadute });
      }
      if (consegnate > 0) log('info', 'notifiche push consegnate', { tenantId, consegnate });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_NOTIFICHE_PUSH,
    cron: CRON_NOTIFICHE_PUSH,
    job: perTenant,
    dati: {},
    finestraSecondi: 60,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
