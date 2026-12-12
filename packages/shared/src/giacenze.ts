/**
 * F-146 (corsia B): alimenti etichettati in giacenza nella sede. Una giacenza per
 * preparazione, aperta dalla stampa dell'etichetta interna (F-103/F-144) con la scadenza
 * stampata e chiusa con «consumata» o «eliminata». L'anticipo dell'avviso «in scadenza» lo
 * decide l'azienda: nessun valore predefinito (senza anticipo si avvisa solo lo scaduto).
 */
import { z } from 'zod';
import { STATI_SCADENZA, statoScadenza, type StatoScadenza } from './documenti.js';
import { dataLocale } from './pianificazione.js';

export const STATI_GIACENZA = ['in_giacenza', 'consumata', 'eliminata'] as const;
export type StatoGiacenza = (typeof STATI_GIACENZA)[number];
export const ESITI_GIACENZA = ['consumata', 'eliminata'] as const;
export type EsitoGiacenza = (typeof ESITI_GIACENZA)[number];

/** Anticipo massimo ammesso (giorni), come per documenti e attestati. */
export const PREAVVISO_GIACENZE_MAX = 365;

/**
 * Stato della scadenza di una giacenza all'istante `adesso`, contando i giorni di calendario
 * nel fuso Europe/Rome: valida fino al giorno di scadenza compreso, poi scaduta; «in scadenza»
 * solo con un anticipo configurato.
 */
export function statoGiacenza(
  scadenza: string | null,
  preavvisoGiorni: number | null,
  adesso: Date,
): StatoScadenza {
  return statoScadenza(scadenza, preavvisoGiorni, dataLocale(adesso));
}

const data = z.iso.date();

export const schemaGiacenza = z
  .object({
    id: z.uuid(),
    preparazioneId: z.uuid(),
    nome: z.string(),
    lottoInterno: z.string(),
    preparataIl: z.iso.datetime({ offset: true }),
    scadenza: data.nullable(),
    conservazione: z.string().nullable(),
    stato: z.enum(STATI_GIACENZA),
    statoScadenza: z.enum(STATI_SCADENZA),
    nota: z.string().nullable(),
    chiusaIl: z.iso.datetime({ offset: true }).nullable(),
    chiusaDa: z.string().nullable(),
  })
  .meta({ id: 'GiacenzaEtichettata' });
export type Giacenza = z.infer<typeof schemaGiacenza>;

export const schemaFiltriGiacenze = z.object({
  /** `aperte` (in giacenza, per scadenza) o `chiuse` (consumate/eliminate, più recenti prima). */
  stato: z.enum(['aperte', 'chiuse']).default('aperte'),
});

export const schemaElencoGiacenze = z.object({
  /** Data locale (Europe/Rome) usata per il calcolo dello stato. */
  oggi: data,
  preavvisoGiorni: z.number().int().nullable(),
  giacenze: z.array(schemaGiacenza),
});
export type ElencoGiacenze = z.infer<typeof schemaElencoGiacenze>;

export const schemaEsitoGiacenza = z.object({
  esito: z.enum(ESITI_GIACENZA),
  nota: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
});
export type DatiEsitoGiacenza = z.input<typeof schemaEsitoGiacenza>;

export const schemaImpostazioniGiacenze = z
  .object({
    preavvisoGiorni: z.number().int().min(0).max(PREAVVISO_GIACENZE_MAX).nullable(),
  })
  .meta({ id: 'ImpostazioniGiacenze' });
export type ImpostazioniGiacenze = z.infer<typeof schemaImpostazioniGiacenze>;
