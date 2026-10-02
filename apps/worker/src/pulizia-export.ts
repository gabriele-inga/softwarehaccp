/**
 * Pulizia delle esportazioni (F-162): ogni ora, per ogni tenant, i PDF delle esportazioni
 * scadute vengono eliminati dallo storage e dalla tabella `file` (la richiesta resta, senza
 * file); le richieste mai concluse entro `ORE_MASSIME_EXPORT` passano in `errore`.
 */
import { chiudiExportBloccati, liberaExportScaduti } from '@haccp/db';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';
import type { EliminaOggetto } from './storage.js';

/** Ore dopo cui una richiesta non conclusa si considera persa (parametro tecnico). */
export const ORE_MASSIME_EXPORT = 1;
export const CRON_PULIZIA_EXPORT = '50 * * * *';
export const NOME_PULIZIA_EXPORT = 'pulizia-export';
export const NOME_PULIZIA_EXPORT_TENANT = 'pulizia-export-tenant';

export function jobPuliziaExport({
  elimina,
  adesso = () => new Date(),
}: {
  elimina: EliminaOggetto;
  adesso?: () => Date;
}): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_PULIZIA_EXPORT_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const ora = adesso();
      const chiavi = await liberaExportScaduti(tx, ora);
      // Eliminazione idempotente: se la transazione non va a buon fine si riprova al giro dopo.
      for (const chiave of chiavi) await elimina(chiave);
      const bloccati = await chiudiExportBloccati(
        tx,
        new Date(ora.getTime() - ORE_MASSIME_EXPORT * 3_600_000),
      );
      if (chiavi.length + bloccati > 0)
        log('info', 'esportazioni ripulite', { tenantId, file: chiavi.length, bloccati });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_PULIZIA_EXPORT,
    cron: CRON_PULIZIA_EXPORT,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
