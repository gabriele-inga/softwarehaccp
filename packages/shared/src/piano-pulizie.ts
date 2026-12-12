/**
 * Piano pulizie (F-041): voci per locale (superficie o attrezzatura, prodotto, metodo), ognuna
 * collegata a un punto di controllo dal template "pulizia". La frequenza la decide il consulente
 * sul punto: nessun valore predefinito.
 */
import { z } from 'zod';
import { schemaProdottoPulizia } from './prodotti-pulizia.js';
import { schemaFrequenza } from './punti.js';

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** F-168: pulizia e sanificazione sono attività distinte, con registri distinti. */
export const ATTIVITA_PULIZIE = ['pulizia', 'sanificazione'] as const;
export type AttivitaPulizie = (typeof ATTIVITA_PULIZIE)[number];

export const schemaNuovaVocePulizie = z.object({
  /** Template del punto collegato: "pulizia" oppure "sanificazione". */
  attivita: z.enum(ATTIVITA_PULIZIE).default('pulizia'),
  superficie: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  localeId: z.uuid().nullable().optional(),
  prodotto: facoltativo(200),
  /** F-225: prodotto dell'anagrafica (attivo). */
  prodottoId: z.uuid().nullable().optional(),
  metodo: facoltativo(1000),
  /** F-225: come si verifica l'efficacia (deciso dall'azienda). */
  verifica: facoltativo(500),
  /** Facoltativa: senza, il punto resta da configurare. */
  frequenza: schemaFrequenza.nullable().optional(),
  /** La frequenza è un valore di esempio (dati demo), segnalato in compilazione. */
  valoriEsempio: z.boolean().optional(),
});
export type NuovaVocePulizie = z.input<typeof schemaNuovaVocePulizie>;

/** Modifica di una voce (F-155): solo i campi presenti cambiano; la frequenza resta sul punto. */
export const schemaModificaVocePulizie = z.object({
  superficie: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120).optional(),
  localeId: z.uuid().nullable().optional(),
  prodotto: facoltativo(200),
  prodottoId: z.uuid().nullable().optional(),
  metodo: facoltativo(1000),
  verifica: facoltativo(500),
});
export type ModificaVocePulizie = z.input<typeof schemaModificaVocePulizie>;

export const schemaParametriVocePulizie = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  voceId: z.uuid(),
});

export const schemaVocePulizie = z
  .object({
    id: z.uuid(),
    attivita: z.enum(ATTIVITA_PULIZIE),
    superficie: z.string(),
    localeId: z.uuid().nullable(),
    locale: z.string().nullable(),
    prodotto: z.string().nullable(),
    /** F-225: prodotto dell'anagrafica con dosaggio, tempo di contatto e risciacquo. */
    prodottoId: z.uuid().nullable(),
    prodottoAnagrafica: schemaProdottoPulizia.nullable(),
    metodo: z.string().nullable(),
    verifica: z.string().nullable(),
    puntoId: z.uuid(),
    attivo: z.boolean(),
    configurato: z.boolean(),
  })
  .meta({ id: 'VocePulizie' });
export type VocePulizie = z.infer<typeof schemaVocePulizie>;

export const schemaPianoPulizie = z.object({ voci: z.array(schemaVocePulizie) });

/**
 * F-173: filtri dello storico delle pulizie e sanificazioni (periodo in giorni locali
 * Europe/Rome, estremi inclusi; locale e addetto per id).
 */
export const schemaFiltriStoricoPulizie = z.object({
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
  locale: z.uuid().optional(),
  addetto: z.uuid().optional(),
  attivita: z.enum(ATTIVITA_PULIZIE).optional(),
  /** Cursore opaco restituito dalla pagina precedente. */
  cursore: z.string().max(200).optional(),
  limite: z.coerce.number().int().min(1).max(100).optional(),
});
export type FiltriStoricoPulizie = z.input<typeof schemaFiltriStoricoPulizie>;

/** F-173: un'esecuzione di una voce del piano (versione corrente della registrazione). */
export const schemaEsecuzionePulizia = z.object({
  /** Registrazione (apribile nello storico dei registri). */
  id: z.uuid(),
  voceId: z.uuid(),
  attivita: z.enum(ATTIVITA_PULIZIE),
  superficie: z.string(),
  localeId: z.uuid().nullable(),
  locale: z.string().nullable(),
  /** F-225: prodotto della voce (anagrafica, altrimenti il testo libero). */
  prodotto: z.string().nullable(),
  eseguitaIl: z.iso.datetime({ offset: true }),
  /** Addetto che ha registrato la versione corrente. */
  addettoId: z.uuid(),
  addetto: z.string(),
  /** Inserimento tardivo (F-030) e motivo indicato. */
  tardiva: z.boolean(),
  motivoRitardo: z.string().nullable(),
  /** > 1 ⇒ registrazione corretta. */
  versione: z.number().int(),
});
export type EsecuzionePulizia = z.infer<typeof schemaEsecuzionePulizia>;

export const schemaStoricoPulizie = z
  .object({
    voci: z.array(schemaEsecuzionePulizia),
    /** Totale delle esecuzioni con i filtri dati (tutte le pagine). */
    totale: z.number().int(),
    cursore: z.string().nullable(),
    /** Opzioni dei filtri: addetti che hanno registrato e locali del piano. */
    addetti: z.array(z.object({ id: z.uuid(), nome: z.string() })),
    locali: z.array(z.object({ id: z.uuid(), nome: z.string() })),
  })
  .meta({ id: 'StoricoPulizie' });
export type StoricoPulizie = z.infer<typeof schemaStoricoPulizie>;
