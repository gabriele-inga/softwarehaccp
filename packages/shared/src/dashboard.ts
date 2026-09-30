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

export const schemaDashboard = z
  .object({
    periodo: z.enum(PERIODI_DASHBOARD),
    dal: z.iso.date(),
    attesi: z.number().int(),
    eseguiti: z.number().int(),
    mancati: z.number().int(),
    fuoriLimite: z.number().int(),
    ncAperte: z.array(z.object({ gravita: schemaGravita.nullable(), n: z.number().int() })),
    /** `null` se chi chiede non legge i documenti. */
    inScadenza: z.number().int().nullable(),
    /** `null` se chi chiede non legge la configurazione dei registri. */
    puntiIncompleti: z.number().int().nullable(),
  })
  .meta({ id: 'Dashboard' });
export type Dashboard = z.infer<typeof schemaDashboard>;
