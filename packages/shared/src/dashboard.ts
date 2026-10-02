/**
 * Cruscotto (F-072, docs/07 W-03). Gli indicatori misurano il completamento dei controlli
 * configurati, non la conformità normativa (Q-025).
 */
import { z } from 'zod';
import { schemaGravita } from './nc.js';

export const PERIODI_DASHBOARD = ['oggi', '7g', '30g'] as const;
export type PeriodoDashboard = (typeof PERIODI_DASHBOARD)[number];
/** Giorni di calendario del periodo, oggi compreso. */
export const GIORNI_PERIODO: Record<PeriodoDashboard, number> = { oggi: 1, '7g': 7, '30g': 30 };

/**
 * F-073 (Q-025): indice di completamento = controlli eseguiti **nella finestra** / controlli
 * attesi, in percentuale intera (arrotondata per difetto: 99,9 % non diventa 100 %). `null` se
 * non c'erano controlli attesi. Le registrazioni tardive si contano a parte, non nell'indice.
 */
export function indiceCompletamento(attesi: number, inFinestra: number): number | null {
  if (attesi <= 0) return null;
  return Math.floor((Math.min(inFinestra, attesi) * 100) / attesi);
}

export const schemaDashboard = z
  .object({
    periodo: z.enum(PERIODI_DASHBOARD),
    dal: z.iso.date(),
    attesi: z.number().int(),
    eseguiti: z.number().int(),
    mancati: z.number().int(),
    /** F-073: eseguiti entro la finestra e con inserimento tardivo. */
    inFinestra: z.number().int(),
    tardivi: z.number().int(),
    indice: z.number().int().min(0).max(100).nullable(),
    fuoriLimite: z.number().int(),
    ncAperte: z.array(z.object({ gravita: schemaGravita.nullable(), n: z.number().int() })),
    /** Documenti e manutenzioni (F-157); `null` se chi chiede non legge né gli uni né le altre. */
    inScadenza: z.number().int().nullable(),
    /** `null` se chi chiede non legge la configurazione dei registri. */
    puntiIncompleti: z.number().int().nullable(),
  })
  .meta({ id: 'Dashboard' });
export type Dashboard = z.infer<typeof schemaDashboard>;
