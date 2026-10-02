/**
 * Smistamento delle notifiche (F-066, docs/09): ogni minuto, per ogni tenant, le voci dell'outbox
 * diventano notifiche in-app per i destinatari (ruoli o utenti, ambito di sede), senza doppioni.
 */
import { smistaNotifiche } from '@haccp/db';
import { CODA_SMISTA_NOTIFICHE } from '@haccp/shared';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

export const CRON_NOTIFICHE = '* * * * *';
export const NOME_NOTIFICHE = 'notifiche-smista';
export const NOME_NOTIFICHE_TENANT = CODA_SMISTA_NOTIFICHE;

export function jobNotifiche(): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_NOTIFICHE_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const r = await smistaNotifiche(tx);
      if (r.eventi > 0) log('info', 'notifiche smistate', { tenantId, ...r });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_NOTIFICHE,
    cron: CRON_NOTIFICHE,
    job: perTenant,
    dati: {},
    finestraSecondi: 60,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
