/**
 * Riesame periodico documentato del piano HACCP e del manuale della sede (F-228).
 *
 * La scadenza del riesame si configura **sul piano** (aziendale o di sede): intervallo, data del
 * prossimo riesame e preavviso li decide l'azienda, **nessun valore predefinito** (né la legge né
 * le linee guida fissano una frequenza unica: vedi docs/PIANO-2-SETTIMANE.md §8 bis); senza
 * configurazione nulla scade. Il registro raccoglie data, esito, modifiche decise, partecipanti,
 * versioni del piano e del manuale riesaminate, proposte di aggiornamento (F-152) valutate,
 * allegati e la firma (F-058). Esiti con diciture neutre: mai "conforme".
 */
import { z } from 'zod';
import { statoScadenza } from './documenti.js';
import { schemaFrequenzaManutenzione, type FrequenzaManutenzione } from './manutenzioni.js';
import { schemaProposta } from './revisioni-piano.js';

export const ESITI_RIESAME = ['nessuna_modifica', 'modifiche_necessarie'] as const;
export type EsitoRiesame = (typeof ESITI_RIESAME)[number];

/** In `bozza` si modifica; `firmato` è definitivo. */
export const STATI_RIESAME = ['bozza', 'firmato'] as const;
export type StatoRiesame = (typeof STATI_RIESAME)[number];

/** Stato della scadenza del riesame del piano. */
export const STATI_SCADENZA_RIESAME = [
  'scaduto',
  'in_scadenza',
  'in_corso',
  'non_programmato',
] as const;
export type StatoScadenzaRiesame = (typeof STATI_SCADENZA_RIESAME)[number];

export type IntervalloRiesame = FrequenzaManutenzione;

/** Massimo di proposte collegabili e di allegati per riesame (limite tecnico). */
export const MAX_PROPOSTE_RIESAME = 100;
export const MAX_ALLEGATI_RIESAME = 5;

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** Configurazione della scadenza: tutti i campi facoltativi, nessun default. */
export const schemaConfigurazioneRiesame = z.object({
  /** Ogni quanto si riesamina il piano: lo decide l'azienda. */
  intervallo: schemaFrequenzaManutenzione.nullable().optional(),
  /** Data del prossimo riesame (impostabile a mano; dopo un riesame firmato la ricalcola). */
  prossimoIl: z.iso.date().nullable().optional(),
  /** Giorni prima della data in cui il riesame è "in scadenza" (vuoto: nessun preavviso). */
  preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
});
export type ConfigurazioneRiesame = z.input<typeof schemaConfigurazioneRiesame>;

export const schemaDatiRiesame = z
  .object({
    eseguitoIl: z.iso.date(),
    esito: z.enum(ESITI_RIESAME),
    /** Chi ha partecipato (responsabile, consulente…). */
    eseguitoDaTesto: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(300),
    /** Modifiche decise (obbligatorie con esito "modifiche necessarie"). */
    modifiche: facoltativo(4000),
    note: facoltativo(4000),
    pianoVersioneId: z.uuid().nullable().optional(),
    /** Versione del manuale HACCP (F-174) riesaminata. */
    manualeVersioneId: z.uuid().nullable().optional(),
    /** Proposte di aggiornamento aperte valutate nel riesame. */
    proposte: z.array(z.uuid()).max(MAX_PROPOSTE_RIESAME).optional(),
    /** Verbale o altri file (funzionalità piano). */
    allegati: z.array(z.uuid()).max(MAX_ALLEGATI_RIESAME).optional(),
  })
  .refine((v) => v.esito !== 'modifiche_necessarie' || (v.modifiche ?? '') !== '', {
    error: 'Descrivi le modifiche decise',
    path: ['modifiche'],
  });
export type DatiRiesame = z.input<typeof schemaDatiRiesame>;

export const schemaConfermaRiesame = z.object({ firmaId: z.uuid() });

export const schemaRiesame = z
  .object({
    id: z.uuid(),
    pianoId: z.uuid(),
    stato: z.enum(STATI_RIESAME),
    eseguitoIl: z.iso.date(),
    esito: z.enum(ESITI_RIESAME),
    eseguitoDaTesto: z.string(),
    modifiche: z.string().nullable(),
    note: z.string().nullable(),
    pianoVersione: z.object({ id: z.uuid(), numero: z.number().int() }).nullable(),
    manualeVersione: z
      .object({
        id: z.uuid(),
        documentoId: z.uuid(),
        titolo: z.string(),
        numero: z.number().int(),
      })
      .nullable(),
    /** Proposte valutate con il loro stato attuale. */
    proposte: z.array(z.object({ id: z.uuid(), descrizione: z.string(), stato: z.string() })),
    /** Proposta creata alla firma con esito "modifiche necessarie". */
    propostaId: z.uuid().nullable(),
    allegati: z.array(z.uuid()),
    registratoDa: z.string(),
    firma: z
      .object({
        id: z.uuid(),
        utente: z.string(),
        firmataIl: z.iso.datetime({ offset: true }),
        metodo: z.enum(['conferma_autenticata', 'grafometrica']),
      })
      .nullable(),
  })
  .meta({ id: 'RiesamePiano' });
export type Riesame = z.infer<typeof schemaRiesame>;

/** Versione del manuale selezionabile nel riesame (manuali delle sedi del piano). */
export const schemaManualeRiesame = z.object({
  versioneId: z.uuid(),
  documentoId: z.uuid(),
  titolo: z.string(),
  sedeId: z.uuid(),
  numero: z.number().int(),
  stato: z.string(),
  inVigore: z.boolean(),
});
export type ManualeRiesame = z.infer<typeof schemaManualeRiesame>;

export const schemaRegistroRiesame = z
  .object({
    piano: z.object({ id: z.uuid(), titolo: z.string(), sedeId: z.uuid().nullable() }),
    configurazione: z.object({
      intervallo: schemaFrequenzaManutenzione.nullable(),
      prossimoIl: z.iso.date().nullable(),
      preavvisoGiorni: z.number().int().nullable(),
    }),
    stato: z.enum(STATI_SCADENZA_RIESAME),
    puoScrivere: z.boolean(),
    puoConfigurare: z.boolean(),
    puoFirmare: z.boolean(),
    riesami: z.array(schemaRiesame),
    proposteAperte: z.array(schemaProposta),
    versioniPiano: z.array(z.object({ id: z.uuid(), numero: z.number().int(), stato: z.string() })),
    manuali: z.array(schemaManualeRiesame),
  })
  .meta({ id: 'RegistroRiesame' });
export type RegistroRiesame = z.infer<typeof schemaRegistroRiesame>;

export const schemaParametriRiesame = z.object({ tenantId: z.uuid(), riesameId: z.uuid() });

/** Stato della scadenza del riesame oggi (`oggi` AAAA-MM-GG, fuso dell'app). */
export function statoScadenzaRiesame(
  c: { prossimoIl: string | null; preavvisoGiorni: number | null },
  oggi: string,
): StatoScadenzaRiesame {
  const s = statoScadenza(c.prossimoIl, c.preavvisoGiorni, oggi);
  if (s === 'nessuna') return 'non_programmato';
  return s === 'valido' ? 'in_corso' : s;
}

/**
 * Riepilogo per la modalità ispezione e la preparazione al controllo (F-229): ultimo riesame
 * firmato e prossima scadenza del piano.
 */
export const schemaRiepilogoRiesame = z.object({
  ultimoIl: z.iso.date().nullable(),
  esito: z.enum(ESITI_RIESAME).nullable(),
  prossimoIl: z.iso.date().nullable(),
  stato: z.enum(STATI_SCADENZA_RIESAME),
});
export type RiepilogoRiesame = z.infer<typeof schemaRiepilogoRiesame>;
