/**
 * Scheda del prodotto finito (F-322, corsia B) per il piano HACCP e il manuale: descrizione e
 * uso previsto (Comunicazione 2022/C 355/01, All. II punti 4.2–4.3). I testi li scrive
 * l'operatore; composizione e allergeni vengono dalle ricette (F-300, F-303), durata,
 * conservazione e istruzioni dall'etichetta (F-304). Nessun valore predefinito.
 * Fonte: docs/ricerche/F-322-scheda-prodotto.md
 */
import { z } from 'zod';
import { allergeniRicetta, costruisciGrafo, type DatiGrafoRicette } from './allergeni.js';
import { CODICI_ALLERGENI } from './dati-normativi/allergeni-ue.js';
import { TIPI_DATA_ETICHETTA, type DatiEtichetta } from './etichetta.js';

const testo = z.string().trim().max(2000).nullable().optional();
const codici = z.array(z.enum(CODICI_ALLERGENI));

/** Campi della scheda nell'ordine del punto 4.2–4.3. */
export const CAMPI_SCHEDA_PRODOTTO = [
  'origineMaterie',
  'caratteristiche',
  'trasformazione',
  'confezionamento',
  'distribuzione',
  'criteri',
  'usoPrevisto',
  'consumatori',
] as const;
export type CampoSchedaProdotto = (typeof CAMPI_SCHEDA_PRODOTTO)[number];

export const schemaDatiSchedaProdotto = z.object({
  origineMaterie: testo,
  caratteristiche: testo,
  trasformazione: testo,
  confezionamento: testo,
  distribuzione: testo,
  criteri: testo,
  usoPrevisto: testo,
  consumatori: testo,
});
export type DatiSchedaProdotto = z.input<typeof schemaDatiSchedaProdotto>;
export type CampiSchedaProdotto = Record<CampoSchedaProdotto, string | null>;

export const schemaSchedaProdotto = z
  .object({
    ricettaId: z.uuid(),
    nome: z.string(),
    campi: z.object(
      Object.fromEntries(CAMPI_SCHEDA_PRODOTTO.map((c) => [c, z.string().nullable()])) as Record<
        CampoSchedaProdotto,
        z.ZodNullable<z.ZodString>
      >,
    ),
    /** Materie prime della composizione (con i semilavorati attraversati). */
    ingredienti: z.array(z.object({ nome: z.string(), via: z.array(z.string()) })),
    contiene: codici,
    tracce: codici,
    completo: z.boolean(),
    /** Dall'etichetta del prodotto (F-304), `null` se non compilata. */
    etichetta: z
      .object({
        tipoData: z.enum(TIPI_DATA_ETICHETTA).nullable(),
        giorniDurata: z.number().int().nullable(),
        conservazione: z.string().nullable(),
        istruzioniUso: z.string().nullable(),
      })
      .nullable(),
    /** Ultima modifica della scheda (`null` = mai compilata). */
    aggiornatoIl: z.string().nullable(),
  })
  .meta({ id: 'SchedaProdotto' });
export type SchedaProdotto = z.infer<typeof schemaSchedaProdotto>;

export const SCHEDA_PRODOTTO_VUOTA: CampiSchedaProdotto = {
  origineMaterie: null,
  caratteristiche: null,
  trasformazione: null,
  confezionamento: null,
  distribuzione: null,
  criteri: null,
  usoPrevisto: null,
  consumatori: null,
};

/** Scheda completa: testi dell'operatore + composizione, allergeni ed etichetta. */
export function componiSchedaProdotto(
  ricettaId: string,
  dati: DatiGrafoRicette,
  campi: CampiSchedaProdotto | null,
  etichetta: Pick<
    DatiEtichetta,
    'tipoData' | 'giorniDurata' | 'conservazione' | 'istruzioniUso'
  > | null,
  aggiornatoIl: Date | null,
): SchedaProdotto {
  const g = costruisciGrafo(dati);
  const a = allergeniRicetta(ricettaId, g.ricette, g.materie);
  return {
    ricettaId,
    nome: g.ricette.get(ricettaId)?.nome ?? '',
    campi: campi ?? SCHEDA_PRODOTTO_VUOTA,
    ingredienti: a.ingredienti.map((i) => ({ nome: i.nome, via: i.via })),
    contiene: a.contiene,
    tracce: a.tracce,
    completo: a.completo,
    etichetta: etichetta
      ? {
          tipoData: etichetta.tipoData,
          giorniDurata: etichetta.giorniDurata,
          conservazione: etichetta.conservazione,
          istruzioniUso: etichetta.istruzioniUso,
        }
      : null,
    aggiornatoIl: aggiornatoIl?.toISOString() ?? null,
  };
}
