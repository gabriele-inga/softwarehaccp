/**
 * Pianificazione dei controlli (F-029): ogni ora, per ogni tenant non disdetto, chiude come
 * `mancato` le finestre scadute senza registrazione e porta i controlli attesi fino
 * all'orizzonte di pianificazione (le finestre già iniziate non si toccano). L'api fa lo stesso
 * per un punto appena configurato, così i controlli compaiono subito.
 */
import { allineaAttesi, audit, puntiDaPianificare, segnaMancati } from '@haccp/db';
import { finestreDelPunto } from '@haccp/shared';
import { z } from 'zod';
import { contestoSistema, jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

/** Ogni ora al minuto 5. */
export const CRON_PIANIFICAZIONE = '5 * * * *';
export const NOME_PIANIFICAZIONE = 'pianificazione';
export const NOME_PIANIFICAZIONE_TENANT = 'pianificazione-tenant';

export function jobPianificazione(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_PIANIFICAZIONE_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const ora = adesso();
      const mancati = await segnaMancati(tx, ora);
      let inserite = 0;
      let annullate = 0;
      for (const p of await puntiDaPianificare(tx)) {
        const r = await allineaAttesi(tx, p, finestreDelPunto(p, ora), ora);
        inserite += r.inserite;
        annullate += r.annullate;
      }
      if (mancati > 0) {
        await audit(tx, contestoSistema(tenantId), {
          azione: 'segna_mancati',
          entitaTipo: 'controllo_atteso',
          dopo: { mancati },
        });
      }
      log('info', 'pianificazione dei controlli', { tenantId, mancati, inserite, annullate });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_PIANIFICAZIONE,
    cron: CRON_PIANIFICAZIONE,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
