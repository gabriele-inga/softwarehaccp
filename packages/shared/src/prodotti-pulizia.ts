/**
 * Prodotti di pulizia e sanificazione (F-225, corsia B): anagrafica aziendale collegata alle
 * voci del piano pulizie (F-041). Dosaggio, tempo di contatto e risciacquo si copiano dalla
 * scheda tecnica del prodotto: nel codice nessun valore predefinito.
 */
import { z } from 'zod';

export const TIPI_PRODOTTO_PULIZIA = [
  'detergente',
  'sanificante',
  'detergente_sanificante',
] as const;
export type TipoProdottoPulizia = (typeof TIPI_PRODOTTO_PULIZIA)[number];

/** Tempo di contatto: da 0 a 24 ore, in minuti (limite tecnico del campo, non normativo). */
export const TEMPO_CONTATTO_MAX_MINUTI = 1440;

const testo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const campiProdotto = {
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  tipo: z.enum(TIPI_PRODOTTO_PULIZIA),
  dosaggio: testo(200),
  tempoContattoMinuti: z.number().int().min(0).max(TEMPO_CONTATTO_MAX_MINUTI).nullable().optional(),
  /** `null` = non indicato sulla scheda. */
  risciacquo: z.boolean().nullable().optional(),
  schedaFileId: z.uuid().nullable().optional(),
  note: testo(1000),
};

export const schemaNuovoProdottoPulizia = z.object(campiProdotto);
export type NuovoProdottoPulizia = z.input<typeof schemaNuovoProdottoPulizia>;

export const schemaModificaProdottoPulizia = z.object({
  ...campiProdotto,
  nome: campiProdotto.nome.optional(),
  tipo: campiProdotto.tipo.optional(),
  attivo: z.boolean().optional(),
});
export type ModificaProdottoPulizia = z.input<typeof schemaModificaProdottoPulizia>;

export const schemaParametriProdottoPulizia = z.object({
  tenantId: z.uuid(),
  prodottoId: z.uuid(),
});

export const schemaProdottoPulizia = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    tipo: z.enum(TIPI_PRODOTTO_PULIZIA),
    dosaggio: z.string().nullable(),
    tempoContattoMinuti: z.number().int().nullable(),
    risciacquo: z.boolean().nullable(),
    schedaFileId: z.uuid().nullable(),
    note: z.string().nullable(),
    attivo: z.boolean(),
  })
  .meta({ id: 'ProdottoPulizia' });
export type ProdottoPulizia = z.infer<typeof schemaProdottoPulizia>;

export const schemaElencoProdottiPulizia = z.object({
  prodotti: z.array(schemaProdottoPulizia),
});
