/**
 * F-307 (corsia B): stampa delle etichette di prodotto (F-304) su fogli a più etichette o rotoli
 * (formati F-145), con registro delle stampe e ristampe. Il PDF lo genera il worker.
 */
import { z } from 'zod';
import { adattaEtichetta, formatoAdattabile, type EsitoAdattamento } from './adatta-etichetta.js';
import { FORMATI_ETICHETTA, type EtichettaComposta, type FormatoEtichetta } from './etichetta.js';
import { schemaExport, schemaParametriEtichetta } from './export.js';
import { schemaFormatoStampa, type MisureFormato } from './formati-stampa.js';
import { TIPI_CODICE_ETICHETTA } from './gs1.js';
import { MERCATI_VENDITA } from './dati-normativi/mercati-etichetta.js';
import { LINGUE_ETICHETTA } from './traduzioni-etichetta.js';

/**
 * Misure del riquadro di ogni formato F-305 in mm (le stesse dei modelli PDF in
 * `packages/pdf-templates/src/etichetta.ts`, controllate da un test del worker). Scelta di
 * impaginazione del software, non valori normativi: la norma fissa i contenuti e l'altezza minima
 * dei caratteri, che nella stampa su fogli e rotoli non si riduce mai. Per i formati adattabili
 * (F-336) sono solo le misure di partenza: valgono quelle del supporto.
 */
export const MISURE_FORMATO_ETICHETTA: Readonly<
  Record<FormatoEtichetta, { larghezzaMm: number; altezzaMm: number }>
> = {
  completo: { larghezzaMm: 105, altezzaMm: 148 },
  retro: { larghezzaMm: 100, altezzaMm: 70 },
  piccola: { larghezzaMm: 70, altezzaMm: 40 },
  minima: { larghezzaMm: 30, altezzaMm: 30 },
  sfuso: { larghezzaMm: 148, altezzaMm: 210 },
  peso_variabile: { larghezzaMm: 100, altezzaMm: 100 },
  su_misura: { larghezzaMm: 100, altezzaMm: 100 },
  ingredienti: { larghezzaMm: 70, altezzaMm: 50 },
  nutrizione: { larghezzaMm: 60, altezzaMm: 50 },
  lotto_data: { larghezzaMm: 50, altezzaMm: 25 },
};

/** Limiti tecnici della stampa (non normativi). */
export const LIMITI_STAMPA_ETICHETTE = { copieMax: 500, saltaMax: 799 } as const;

const TOLLERANZA_MM = 0.05;

type Posto = Pick<MisureFormato, 'etichettaLarghezzaMm' | 'etichettaAltezzaMm'>;

/**
 * Il riquadro del formato F-305 entra nel posto del formato di stampa? Quelli adattabili (F-336)
 * non hanno un riquadro proprio: decide il testo (`etichettaNelPosto`).
 */
export function etichettaEntra(formato: FormatoEtichetta, f: Posto): boolean {
  if (formatoAdattabile(formato)) return true;
  const m = MISURE_FORMATO_ETICHETTA[formato];
  return (
    f.etichettaLarghezzaMm + TOLLERANZA_MM >= m.larghezzaMm &&
    f.etichettaAltezzaMm + TOLLERANZA_MM >= m.altezzaMm
  );
}

/**
 * F-336: l'etichetta, con il suo testo, sta nel posto del formato di stampa? `null` se il posto è
 * più piccolo del riquadro del formato; altrimenti l'esito, con le indicazioni che resterebbero
 * fuori: in quel caso la stampa si rifiuta, non si taglia e non si scende sotto il minimo.
 */
export function etichettaNelPosto(
  e: EtichettaComposta,
  f: Posto,
  o: Parameters<typeof adattaEtichetta>[2] = {},
): EsitoAdattamento | null {
  if (!etichettaEntra(e.formato, f)) return null;
  return adattaEtichetta(
    e,
    { larghezzaMm: f.etichettaLarghezzaMm, altezzaMm: f.etichettaAltezzaMm },
    o,
  );
}

/** Posti per pagina (1 nel rotolo). */
export const postiPerPagina = (f: Pick<MisureFormato, 'tipo' | 'colonne' | 'righe'>) =>
  f.tipo === 'rotolo' ? 1 : f.colonne * f.righe;

export const schemaRichiestaStampaEtichette = z.object({
  formatoStampaId: z.uuid(),
  copie: z.number().int().min(1).max(LIMITI_STAMPA_ETICHETTE.copieMax),
  /** Posti già usati sul primo foglio (0 nel rotolo). */
  salta: z.number().int().min(0).max(LIMITI_STAMPA_ETICHETTE.saltaMax).default(0),
  lotto: z.string().trim().min(1).max(40).optional(),
  dataProduzione: z.iso.date().optional(),
  formato: z.enum(FORMATI_ETICHETTA).default('completo'),
  pesoNettoG: z.number().positive().max(100_000).optional(),
  prezzoKg: z.number().min(0).max(100_000).optional(),
  codice: z.enum(TIPI_CODICE_ETICHETTA).default('nessuno'),
  lingua: z.enum(LINGUE_ETICHETTA).default('it'),
  /** F-337: paese di vendita. */
  mercato: z.enum(MERCATI_VENDITA).default('ue'),
  /** F-336: superficie maggiore della confezione sotto 80 cm² (art. 13 par. 3). */
  confezionePiccola: z.boolean().default(false),
});
export type RichiestaStampaEtichette = z.input<typeof schemaRichiestaStampaEtichette>;

/** Ristampa: stessi dati dell'etichetta; copie, formato e posti saltati si possono cambiare. */
export const schemaRichiestaRistampaEtichette = z.object({
  copie: z.number().int().min(1).max(LIMITI_STAMPA_ETICHETTE.copieMax),
  formatoStampaId: z.uuid().optional(),
  salta: z.number().int().min(0).max(LIMITI_STAMPA_ETICHETTE.saltaMax).default(0),
});
export type RichiestaRistampaEtichette = z.input<typeof schemaRichiestaRistampaEtichette>;

/** Misure del formato di stampa salvate con la stampa (il formato può cambiare dopo). */
export const schemaFoglioStampa = schemaFormatoStampa.omit({ attivo: true }).extend({
  copie: z.number().int().min(1),
  salta: z.number().int().min(0),
});
export type FoglioStampa = z.infer<typeof schemaFoglioStampa>;

/** Parametri dell'esportazione: quelli dell'etichetta (F-304) più il foglio. */
export const schemaParametriStampaEtichette = schemaParametriEtichetta.extend({
  foglio: schemaFoglioStampa,
});

export const schemaStampaEtichette = z
  .object({
    id: z.uuid(),
    ricettaId: z.uuid(),
    formatoStampa: z.object({ id: z.uuid(), nome: z.string() }),
    formato: z.enum(FORMATI_ETICHETTA),
    copie: z.number().int(),
    salta: z.number().int(),
    lotto: z.string().nullable(),
    lingua: z.enum(LINGUE_ETICHETTA),
    mercato: z.enum(MERCATI_VENDITA),
    ristampaDi: z.uuid().nullable(),
    exportId: z.uuid().nullable(),
    operatore: z.string(),
    stampataIl: z.iso.datetime(),
  })
  .meta({ id: 'StampaEtichette' });
export type StampaEtichette = z.infer<typeof schemaStampaEtichette>;

export const schemaElencoStampeEtichette = z.object({ stampe: z.array(schemaStampaEtichette) });

/** Risposta della stampa: la riga del registro e l'esportazione da seguire. */
export const schemaEsitoStampaEtichette = z.object({
  stampa: schemaStampaEtichette,
  export: schemaExport,
});
export type EsitoStampaEtichette = z.infer<typeof schemaEsitoStampaEtichette>;
