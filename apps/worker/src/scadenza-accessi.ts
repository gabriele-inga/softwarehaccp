/**
 * Accessi a scadenza (F-024): ogni ora, per ogni tenant, le membership attive con `valido_al`
 * passato (es. Auditor) diventano `sospeso`, con una voce di audit di sistema. L'api le rifiuta
 * già dal momento della scadenza; il job rende lo stato visibile nella gestione delle persone.
 */
import { audit, sospendiAccessiScaduti } from '@haccp/db';
import { z } from 'zod';
import { contestoSistema, jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

export const CRON_SCADENZA_ACCESSI = '20 * * * *';
export const NOME_SCADENZA_ACCESSI = 'scadenza-accessi';
export const NOME_SCADENZA_ACCESSI_TENANT = 'scadenza-accessi-tenant';

export function jobScadenzaAccessi(): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_SCADENZA_ACCESSI_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const sospese = await sospendiAccessiScaduti(tx);
      for (const m of sospese) {
        await audit(tx, contestoSistema(tenantId), {
          azione: 'sospendi_scaduta',
          entitaTipo: 'membership',
          entitaId: m.id,
          prima: { stato: 'attivo' },
          dopo: { stato: 'sospeso', ruolo: m.ruolo },
        });
      }
      if (sospese.length > 0) {
        log('info', 'accessi scaduti sospesi', { tenantId, membership: sospese.length });
      }
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_SCADENZA_ACCESSI,
    cron: CRON_SCADENZA_ACCESSI,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
