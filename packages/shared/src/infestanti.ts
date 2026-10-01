/**
 * Controllo infestanti (F-042): le postazioni sono punti di controllo dal template
 * "infestanti"; la planimetria con le postazioni è un'immagine allegata alla sede.
 */
import { z } from 'zod';

export const schemaPlanimetria = z
  .object({ fileId: z.uuid().nullable() })
  .meta({ id: 'PlanimetriaInfestanti' });
export type Planimetria = z.infer<typeof schemaPlanimetria>;

/** In lettura anche l'URL firmato a scadenza breve: basta `registri` in lettura per vederla. */
export const schemaPlanimetriaLettura = z
  .object({
    fileId: z.uuid().nullable(),
    url: z.string().nullable(),
    scadeIl: z.string().nullable(),
  })
  .meta({ id: 'PlanimetriaInfestantiLettura' });
export type PlanimetriaLettura = z.infer<typeof schemaPlanimetriaLettura>;

/** Formati accettati per la planimetria (immagini). */
export const TIPI_PLANIMETRIA = ['image/jpeg', 'image/png', 'image/webp'] as const;
