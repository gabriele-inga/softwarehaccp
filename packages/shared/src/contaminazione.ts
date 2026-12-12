/**
 * Matrice della contaminazione crociata (F-321, corsia B): coppie sorgente → destinazione della
 * sede con le misure scritte dall'azienda (Reg. CE 852/2004 All. II cap. II punto 1, cap. IX
 * punti 3 e 9). Nessuna riga, frequenza o tempo precaricati.
 * Fonte: docs/ricerche/F-321-contaminazione-crociata.md
 */
import { schemaProdottoPulizia } from './prodotti-pulizia.js';
import { z } from 'zod';
import { CODICI_ALLERGENI } from './dati-normativi/allergeni-ue.js';
// Categorie del pericolo come nell'analisi dei pericoli (F-062).
import { CATEGORIE_PERICOLO } from './pericoli.js';

const testo = (max: number) => z.string().trim().max(max);

export const TIPI_CONTAMINAZIONE = ['crudo_cotto', 'allergene', 'utensile', 'altro'] as const;
export type TipoContaminazione = (typeof TIPI_CONTAMINAZIONE)[number];
export const MISURE_CONTAMINAZIONE = [
  'separazione_spaziale',
  'separazione_temporale',
  'utensili_dedicati',
  'contenitori_dedicati',
  'pulizia',
  'altro',
] as const;
export type MisuraContaminazione = (typeof MISURE_CONTAMINAZIONE)[number];

/**
 * Reg. CE 852/2004 All. II cap. IX punto 9 (Reg. UE 2021/382): attrezzature e contenitori usati
 * per gli allergeni non si usano per alimenti senza allergeni se non puliti e controllati. Con
 * il tipo `allergene` e senza utensili o contenitori dedicati serve quindi la pulizia.
 */
export function pulizieRichieste(tipo: TipoContaminazione, misure: readonly string[]): boolean {
  return (
    tipo === 'allergene' &&
    !misure.includes('utensili_dedicati') &&
    !misure.includes('contenitori_dedicati') &&
    !misure.includes('pulizia')
  );
}

const unici = <T extends string>(v: readonly T[]) => new Set(v).size === v.length;

const campi = {
  sorgente: testo(200).min(1, { error: 'Campo obbligatorio' }),
  destinazione: testo(200).min(1, { error: 'Campo obbligatorio' }),
  tipo: z.enum(TIPI_CONTAMINAZIONE),
  allergeni: z.array(z.enum(CODICI_ALLERGENI)).max(14).refine(unici).optional(),
  categoriaPericolo: z.enum(CATEGORIE_PERICOLO),
  misure: z
    .array(z.enum(MISURE_CONTAMINAZIONE))
    .min(1, { error: 'Indica almeno una misura' })
    .refine(unici),
  descrizioneMisure: testo(1000).nullable().optional(),
  responsabile: testo(200).nullable().optional(),
  vocePuliziaId: z.uuid().nullable().optional(),
  /** F-323: prodotto di pulizia (F-225) attivo dell'azienda. */
  prodottoPuliziaId: z.uuid().nullable().optional(),
};

const controllaPulizia = (
  r: { tipo?: TipoContaminazione | undefined; misure?: readonly string[] | undefined },
  c: z.RefinementCtx,
) => {
  if (r.tipo && r.misure && pulizieRichieste(r.tipo, r.misure))
    c.addIssue({
      code: 'custom',
      path: ['misure'],
      message:
        'Con attrezzature o contenitori condivisi per gli allergeni serve la pulizia con il controllo dei residui visibili',
    });
};

export const schemaDatiContaminazione = z.object(campi).superRefine(controllaPulizia);
export type DatiContaminazione = z.input<typeof schemaDatiContaminazione>;
export const schemaModificaContaminazione = z
  .object(campi)
  .partial()
  .extend({ attiva: z.boolean().optional() });
export type ModificaContaminazione = z.input<typeof schemaModificaContaminazione>;

export const schemaContaminazione = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    sorgente: z.string(),
    destinazione: z.string(),
    tipo: z.enum(TIPI_CONTAMINAZIONE),
    allergeni: z.array(z.enum(CODICI_ALLERGENI)),
    categoriaPericolo: z.enum(CATEGORIE_PERICOLO),
    misure: z.array(z.enum(MISURE_CONTAMINAZIONE)),
    descrizioneMisure: z.string().nullable(),
    responsabile: z.string().nullable(),
    vocePulizia: z.object({ id: z.uuid(), superficie: z.string() }).nullable(),
    /** F-323: prodotto collegato, con dosaggio, tempo di contatto e risciacquo dalla sua scheda. */
    prodottoPulizia: schemaProdottoPulizia
      .pick({
        id: true,
        nome: true,
        dosaggio: true,
        tempoContattoMinuti: true,
        risciacquo: true,
        attivo: true,
      })
      .nullable(),
    attiva: z.boolean(),
  })
  .meta({ id: 'ContaminazioneCrociata' });
export type Contaminazione = z.infer<typeof schemaContaminazione>;
export const schemaElencoContaminazioni = z
  .object({ righe: z.array(schemaContaminazione) })
  .meta({ id: 'ElencoContaminazioni' });
