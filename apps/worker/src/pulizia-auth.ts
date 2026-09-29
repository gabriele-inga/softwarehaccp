import { eliminaAuthScadute } from '@haccp/db';
import { z } from 'zod';
import { definisciJob, type DefinizioneJob } from './coda.js';

export const NOME_PULIZIA_AUTH = 'pulizia-auth';

/** Ogni notte alle 03:30 (fuso Europe/Rome). Orario tecnico, fuori dalle ore di servizio. */
export const CRON_PULIZIA_AUTH = '30 3 * * *';

/** Job ricorrente che elimina sessioni e token di verifica scaduti da più di `giorni` giorni. */
export function jobPuliziaAuth(giorni: number): DefinizioneJob<Record<string, never>> {
  return definisciJob({
    nome: NOME_PULIZIA_AUTH,
    dati: z.object({}).strict(),
    ricorrenza: { cron: CRON_PULIZIA_AUTH, dati: {} },
    esegui: async (_, { db, log }) => {
      const esito = await eliminaAuthScadute(db, giorni);
      log('info', 'pulizia di sessioni e token scaduti', { giorni, ...esito });
    },
  });
}
