/**
 * Pulizia dei caricamenti non confermati (F-131): ogni notte, per ogni tenant, i file rimasti
 * `in_attesa` (URL di caricamento chiesto ma mai confermato) da più di `ore` ore vengono
 * eliminati dal DB e dallo storage. I file `caricato` non vengono mai toccati.
 */
import { eliminaCaricamentiInAttesa } from '@haccp/db';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';
import type { EliminaOggetto } from './storage.js';

/** Ogni notte alle 04:15 (orario tecnico). */
export const CRON_PULIZIA_CARICAMENTI = '15 4 * * *';
export const NOME_PULIZIA_CARICAMENTI = 'pulizia-caricamenti';
export const NOME_PULIZIA_CARICAMENTI_TENANT = 'pulizia-caricamenti-tenant';

export function jobPuliziaCaricamenti({
  ore,
  elimina,
}: {
  ore: number;
  elimina: EliminaOggetto;
}): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_PULIZIA_CARICAMENTI_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const chiavi = await eliminaCaricamentiInAttesa(tx, ore);
      // Le righe sono già tolte nella transazione; l'eliminazione dell'oggetto è idempotente
      // (se la transazione non va a buon fine, al prossimo giro si riprova).
      for (const chiave of chiavi) await elimina(chiave);
      if (chiavi.length > 0) {
        log('info', 'caricamenti non confermati eliminati', {
          tenantId,
          ore,
          file: chiavi.length,
        });
      }
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_PULIZIA_CARICAMENTI,
    cron: CRON_PULIZIA_CARICAMENTI,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
