/**
 * F-083: informazioni legali pubbliche. L'elenco dei sub-responsabili del trattamento si configura
 * per installazione (`SUB_RESPONSABILI` dell'api); i testi di privacy e termini sono segnaposto
 * da validare con un legale.
 */
import { z } from 'zod';

export const schemaSubResponsabile = z.object({
  nome: z.string().trim().min(1).max(200),
  servizio: z.string().trim().min(1).max(300),
  paese: z.string().trim().min(1).max(100),
});
export type SubResponsabile = z.infer<typeof schemaSubResponsabile>;

export const schemaInfoLegali = z
  .object({ subResponsabili: z.array(schemaSubResponsabile).max(100) })
  .meta({ id: 'InfoLegali' });
export type InfoLegali = z.infer<typeof schemaInfoLegali>;
