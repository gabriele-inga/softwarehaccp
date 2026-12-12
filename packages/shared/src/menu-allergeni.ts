/**
 * Menu per il cartello e la scheda allergeni (F-320, corsia B): elenco di piatti (ricette) con le
 * sostituzioni scritte dall'operatore. Gli allergeni vengono sempre dalle ricette (F-303), mai
 * scritti a mano. Il contenuto canonico serve a calcolare l'impronta della versione stampata:
 * se cambia una ricetta o una scheda materia prima, il menu risulta «da ristampare».
 * Fonte: docs/ricerche/F-320-allergeni-comunicazione.md
 */
import { z } from 'zod';
import { allergeniRicetta, costruisciGrafo, type DatiGrafoRicette } from './allergeni.js';
import { CODICI_ALLERGENI } from './dati-normativi/allergeni-ue.js';

const testo = (max: number) => z.string().trim().max(max);
const codici = z.array(z.enum(CODICI_ALLERGENI));

/** Piatti massimi in un menu (limite tecnico di impaginazione, non un valore HACCP). */
export const VOCI_MAX_MENU = 150;

export const FORMATI_ALLERGENI_MENU = ['cartello', 'scheda'] as const;
export type FormatoAllergeniMenu = (typeof FORMATI_ALLERGENI_MENU)[number];

export const schemaVoceMenuDati = z.object({
  ricettaId: z.uuid(),
  /** Es. «senza glutine su richiesta: pasta di riso». Responsabilità dell'operatore. */
  sostituzioni: testo(300).nullable().optional(),
});

export const schemaDatiMenuAllergeni = z.object({
  nome: testo(120).min(1, { error: 'Campo obbligatorio' }),
  note: testo(1000).nullable().optional(),
  voci: z
    .array(schemaVoceMenuDati)
    .max(VOCI_MAX_MENU)
    .refine((v) => new Set(v.map((x) => x.ricettaId)).size === v.length, {
      error: 'Un piatto compare due volte',
    }),
});
export type DatiMenuAllergeni = z.input<typeof schemaDatiMenuAllergeni>;
export const schemaModificaMenuAllergeni = schemaDatiMenuAllergeni
  .partial()
  .extend({ attivo: z.boolean().optional() });
export type ModificaMenuAllergeni = z.input<typeof schemaModificaMenuAllergeni>;

const schemaPiatto = z.object({
  ricettaId: z.uuid(),
  nome: z.string(),
  sostituzioni: z.string().nullable(),
  contiene: codici,
  tracce: codici,
  completo: z.boolean(),
  /** Materie prime con i loro allergeni (per la scheda, art. 21 Reg. UE 1169/2011). */
  ingredienti: z.array(
    z.object({ nome: z.string(), allergeni: codici.nullable(), tracce: codici.nullable() }),
  ),
});
export type PiattoAllergeni = z.infer<typeof schemaPiatto>;

export const schemaMenuAllergeni = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    note: z.string().nullable(),
    attivo: z.boolean(),
    /** Ultima versione stampata (0 = mai stampato). */
    versione: z.number().int(),
    stampatoIl: z.string().nullable(),
    /** Il contenuto attuale differisce da quello dell'ultima stampa. */
    daRistampare: z.boolean(),
    piatti: z.array(schemaPiatto),
  })
  .meta({ id: 'MenuAllergeni' });
export type MenuAllergeni = z.infer<typeof schemaMenuAllergeni>;
export const schemaElencoMenuAllergeni = z
  .object({ menu: z.array(schemaMenuAllergeni) })
  .meta({ id: 'ElencoMenuAllergeni' });

/** Piatti del menu con allergeni e tracce calcolati dalle ricette, nell'ordine delle voci. */
export function piattiMenu(
  voci: readonly { ricettaId: string; sostituzioni: string | null }[],
  dati: DatiGrafoRicette,
): PiattoAllergeni[] {
  const g = costruisciGrafo(dati);
  return voci.map((v) => {
    const a = allergeniRicetta(v.ricettaId, g.ricette, g.materie);
    return {
      ricettaId: v.ricettaId,
      nome: g.ricette.get(v.ricettaId)?.nome ?? '',
      sostituzioni: v.sostituzioni,
      contiene: a.contiene,
      tracce: a.tracce,
      completo: a.completo,
      ingredienti: a.ingredienti.map((i) => ({
        nome: i.nome,
        allergeni: i.allergeni,
        tracce: i.tracce,
      })),
    };
  });
}

/**
 * Testo canonico del contenuto da stampare (nome del menu, note e piatti): la sua impronta
 * SHA-256 identifica la versione. Ordine delle chiavi fisso.
 */
export function testoImprontaMenu(
  menu: { nome: string; note: string | null },
  piatti: readonly PiattoAllergeni[],
): string {
  return JSON.stringify([
    menu.nome,
    menu.note,
    piatti.map((p) => [
      p.nome,
      p.sostituzioni,
      p.contiene,
      p.tracce,
      p.completo,
      p.ingredienti.map((i) => [i.nome, i.allergeni, i.tracce]),
    ]),
  ]);
}
