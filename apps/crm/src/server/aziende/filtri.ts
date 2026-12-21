/**
 * F-346: filtri dell'elenco, uguali per ricerca ed esportazione (docs/12-crm.md §4, S-33, S-34).
 * Ogni scelta viene da un elenco chiuso; le chiavi sconosciute sono rifiutate.
 */
import { PIANI, STATI_TENANT } from '@haccp/shared';
import { z } from 'zod';

export const VISTE = ['in_scadenza', 'da_richiamare'] as const;
export const ORDINAMENTI = [
  'nome',
  'iscrizione',
  'ultimo_accesso',
  'indicatore',
  'fine_prova',
] as const;
export const INDICATORI = ['buono', 'da_seguire', 'a_rischio', 'non_valutato'] as const;
export const STATI_COMMERCIALI = [
  'nuovo',
  'contattato',
  'in_trattativa',
  'cliente',
  'da_richiamare',
  'perso',
] as const;

export const CERCA_MASSIMO = 100;
export const PER_PAGINA = { predefinito: 50, massimo: 100 } as const;

const campi = {
  // Senza caratteri di controllo: PostgreSQL rifiuta lo zero e sarebbe un errore interno.
  cerca: z
    .string()
    .max(CERCA_MASSIMO)
    .refine((t) => !/\p{Cc}/u.test(t))
    .transform((t) => t.trim())
    .optional(),
  stato: z.enum(STATI_TENANT).optional(),
  piano: z.enum(PIANI).optional(),
  indicatore: z.enum(INDICATORI).optional(),
  statoCommerciale: z.enum(STATI_COMMERCIALI).optional(),
  etichetta: z.uuid().optional(),
  vista: z.enum(VISTE).optional(),
  ordina: z.enum(ORDINAMENTI).optional(),
  direzione: z.enum(['asc', 'desc']).optional(),
};

export const schemaFiltri = z.strictObject(campi);
export type Filtri = z.output<typeof schemaFiltri>;

export const schemaCerca = z.strictObject({
  ...campi,
  pagina: z.int().min(1).max(100_000).default(1),
  perPagina: z.int().min(1).max(PER_PAGINA.massimo).default(PER_PAGINA.predefinito),
});

/**
 * Filtri come vanno nel registro: del testo cercato solo se c'era. Mai il testo, la lunghezza o
 * un'impronta: può contenere dati di persone (S-34).
 */
export function filtriPerRegistro(f: Filtri): Record<string, string | boolean> {
  const { cerca, ...altri } = f;
  const scelti = Object.entries(altri).filter((x): x is [string, string] => x[1] !== undefined);
  return { ...Object.fromEntries(scelti), ricerca: Boolean(cerca) };
}
