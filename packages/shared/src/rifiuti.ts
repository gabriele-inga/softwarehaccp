/**
 * Gestione dei rifiuti (F-224, corsia B; Reg. CE 852/2004, all. II, cap. VI, ricerca in
 * docs/ricerche/F-224-rifiuti.md): contenitori della sede, ciascuno con il suo punto di
 * controllo dal template "rifiuti". Il regolamento non fissa una frequenza di svuotamento
 * («al più presto»): la decide l'azienda sul punto, nessun valore predefinito.
 */
import { z } from 'zod';
import { schemaFrequenza } from './punti.js';

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const campi = {
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  localeId: z.uuid().nullable().optional(),
  tipoRifiuto: facoltativo(120),
  deposito: facoltativo(200),
  /** `null` = non indicato. */
  chiudibile: z.boolean().nullable().optional(),
  note: facoltativo(1000),
};

export const schemaNuovoContenitoreRifiuti = z.object({
  ...campi,
  /** Facoltativa: senza, il punto resta da configurare. */
  frequenza: schemaFrequenza.nullable().optional(),
  /** La frequenza è un valore di esempio (dati demo), segnalato in compilazione. */
  valoriEsempio: z.boolean().optional(),
});
export type NuovoContenitoreRifiuti = z.input<typeof schemaNuovoContenitoreRifiuti>;

/** Modifica: solo i campi presenti cambiano; la frequenza resta sul punto. */
export const schemaModificaContenitoreRifiuti = z.object({
  ...campi,
  nome: campi.nome.optional(),
});
export type ModificaContenitoreRifiuti = z.input<typeof schemaModificaContenitoreRifiuti>;

export const schemaParametriContenitoreRifiuti = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  contenitoreId: z.uuid(),
});

export const schemaContenitoreRifiuti = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    localeId: z.uuid().nullable(),
    locale: z.string().nullable(),
    tipoRifiuto: z.string().nullable(),
    deposito: z.string().nullable(),
    chiudibile: z.boolean().nullable(),
    note: z.string().nullable(),
    puntoId: z.uuid(),
    attivo: z.boolean(),
    configurato: z.boolean(),
  })
  .meta({ id: 'ContenitoreRifiuti' });
export type ContenitoreRifiuti = z.infer<typeof schemaContenitoreRifiuti>;

export const schemaElencoContenitoriRifiuti = z.object({
  contenitori: z.array(schemaContenitoreRifiuti),
});
