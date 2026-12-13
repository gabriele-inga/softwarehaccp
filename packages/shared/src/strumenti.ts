/**
 * Strumenti di misura (F-221): anagrafica per sede (termometri, sonde, bilance…), collegabili a
 * un'attrezzatura (F-047), con tarature e verifiche registrate. Tolleranza, intervallo tra le
 * verifiche e preavviso sono **configurati dall'azienda** per ogni strumento: nessun valore
 * predefinito: dipendono dallo strumento, dal suo uso e dalle indicazioni del fabbricante o del
 * laboratorio, quindi il campo resta vuoto finché l'azienda non lo compila (regole normative di
 * CLAUDE.md). Gli unici valori nel codice sono esempi dimostrativi marcati nei test e nella demo.
 */
import { z } from 'zod';
import { statoScadenza } from './documenti.js';
import { schemaFrequenzaManutenzione, type FrequenzaManutenzione } from './manutenzioni.js';

export const TIPI_STRUMENTO = ['termometro', 'sonda', 'registratore', 'bilancia', 'altro'] as const;
export type TipoStrumento = (typeof TIPI_STRUMENTO)[number];

/** Taratura (di solito esterna, con certificato) o verifica interna (es. confronto). */
export const TIPI_VERIFICA_STRUMENTO = ['taratura', 'verifica'] as const;
export type TipoVerificaStrumento = (typeof TIPI_VERIFICA_STRUMENTO)[number];

export const ESITI_VERIFICA_STRUMENTO = ['entro_tolleranza', 'fuori_tolleranza'] as const;
export type EsitoVerificaStrumento = (typeof ESITI_VERIFICA_STRUMENTO)[number];

/**
 * Stato dello strumento: l'ultima verifica fuori tolleranza prevale sulla data; poi la prossima
 * verifica (scaduta, nel preavviso, in corso) oppure nessuna verifica programmata.
 */
export const STATI_STRUMENTO = [
  'fuori_tolleranza',
  'scaduto',
  'in_scadenza',
  'in_corso',
  'non_programmato',
] as const;
export type StatoStrumento = (typeof STATI_STRUMENTO)[number];

/** Valore massimo (in valore assoluto) di misure e tolleranze: limite tecnico, non HACCP. */
const MASSIMO_VALORE = 1_000_000;
const misura = z.number().min(-MASSIMO_VALORE).max(MASSIMO_VALORE);
const tolleranza = z.number().min(0).max(MASSIMO_VALORE);

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaDatiStrumento = z.object({
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  tipo: z.enum(TIPI_STRUMENTO),
  attrezzaturaId: z.uuid().nullable().optional(),
  codice: facoltativo(80),
  marcaModello: facoltativo(120),
  unitaMisura: facoltativo(20),
  /** Scostamento massimo ammesso (±), nell'unità dello strumento: lo decide l'azienda. */
  tolleranza: tolleranza.nullable().optional(),
  /** Intervallo tra le verifiche: nessun default. */
  intervallo: schemaFrequenzaManutenzione.nullable().optional(),
  prossimaVerificaIl: z.iso.date().nullable().optional(),
  /** Giorni prima della scadenza in cui lo strumento è "in scadenza" (vuoto: nessun preavviso). */
  preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
});
export type DatiStrumento = z.input<typeof schemaDatiStrumento>;

export const schemaModificaStrumento = schemaDatiStrumento
  .partial()
  .extend({ attivo: z.boolean().optional() });
export type ModificaStrumento = z.input<typeof schemaModificaStrumento>;

export const schemaStrumento = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    attrezzaturaId: z.uuid().nullable(),
    attrezzatura: z.string().nullable(),
    nome: z.string(),
    tipo: z.enum(TIPI_STRUMENTO),
    codice: z.string().nullable(),
    marcaModello: z.string().nullable(),
    unitaMisura: z.string().nullable(),
    tolleranza: z.number().nullable(),
    intervallo: schemaFrequenzaManutenzione.nullable(),
    prossimaVerificaIl: z.iso.date().nullable(),
    preavvisoGiorni: z.number().int().nullable(),
    ultimaVerificaIl: z.iso.date().nullable(),
    ultimoEsito: z.enum(ESITI_VERIFICA_STRUMENTO).nullable(),
    stato: z.enum(STATI_STRUMENTO),
    attivo: z.boolean(),
  })
  .meta({ id: 'StrumentoMisura' });
export type Strumento = z.infer<typeof schemaStrumento>;

export const schemaElencoStrumenti = z.object({ strumenti: z.array(schemaStrumento) });
export const schemaFiltriStrumenti = z.object({ attrezzatura: z.uuid().optional() });

export const schemaNuovaVerificaStrumento = z
  .object({
    tipo: z.enum(TIPI_VERIFICA_STRUMENTO),
    eseguitaIl: z.iso.date(),
    /** Laboratorio, ditta o persona che ha eseguito la verifica. */
    eseguitaDaTesto: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
    valoreRiferimento: misura.nullable().optional(),
    valoreLetto: misura.nullable().optional(),
    /**
     * Esito dichiarato (es. dal certificato). Con riferimento, lettura e tolleranza dello
     * strumento lo calcola il server e questo viene ignorato.
     */
    esito: z.enum(ESITI_VERIFICA_STRUMENTO).optional(),
    note: facoltativo(2000),
    /** Certificato o rapporto: file (funzionalità manutenzioni) della stessa sede. */
    certificati: z.array(z.uuid()).max(10).optional(),
    /** Solo fuori tolleranza: apre una non conformità collegata. */
    apriNc: z.boolean().optional(),
  })
  .refine((v) => (v.valoreRiferimento == null) === (v.valoreLetto == null), {
    error: 'Indica sia il valore di riferimento sia quello letto, oppure nessuno dei due',
    path: ['valoreLetto'],
  });
export type NuovaVerificaStrumento = z.input<typeof schemaNuovaVerificaStrumento>;

export const schemaVerificaStrumento = z
  .object({
    id: z.uuid(),
    strumentoId: z.uuid(),
    tipo: z.enum(TIPI_VERIFICA_STRUMENTO),
    eseguitaIl: z.iso.date(),
    eseguitaDaTesto: z.string(),
    valoreRiferimento: z.number().nullable(),
    valoreLetto: z.number().nullable(),
    scostamento: z.number().nullable(),
    /** Tolleranza dello strumento al momento della verifica. */
    tolleranza: z.number().nullable(),
    esito: z.enum(ESITI_VERIFICA_STRUMENTO),
    note: z.string().nullable(),
    certificati: z.array(z.uuid()),
    ncId: z.uuid().nullable(),
  })
  .meta({ id: 'VerificaStrumento' });
export type VerificaStrumento = z.infer<typeof schemaVerificaStrumento>;

export const schemaSchedaStrumento = schemaStrumento
  .extend({ verifiche: z.array(schemaVerificaStrumento) })
  .meta({ id: 'SchedaStrumento' });
export type SchedaStrumento = z.infer<typeof schemaSchedaStrumento>;

export const schemaParametriStrumento = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  strumentoId: z.uuid(),
});

/** Strumento proposto nella compilazione di un controllo (F-221). */
export const schemaStrumentoCompilazione = z.object({
  id: z.uuid(),
  nome: z.string(),
  stato: z.enum(STATI_STRUMENTO),
});
export type StrumentoCompilazione = z.infer<typeof schemaStrumentoCompilazione>;

/** Arrotonda alla sesta cifra decimale (evita residui come 0.30000000000000004). */
const arrotonda = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Scostamento ed esito di una verifica: lettura − riferimento, entro tolleranza se in valore
 * assoluto non supera la tolleranza dello strumento. Senza uno dei tre valori l'esito resta da
 * indicare a mano (`null`).
 */
export function valutaVerifica(
  valoreRiferimento: number | null | undefined,
  valoreLetto: number | null | undefined,
  tolleranzaStrumento: number | null | undefined,
): { scostamento: number | null; esito: EsitoVerificaStrumento | null } {
  if (valoreRiferimento == null || valoreLetto == null) return { scostamento: null, esito: null };
  const scostamento = arrotonda(valoreLetto - valoreRiferimento);
  if (tolleranzaStrumento == null) return { scostamento, esito: null };
  return {
    scostamento,
    esito:
      Math.abs(scostamento) <= arrotonda(tolleranzaStrumento)
        ? 'entro_tolleranza'
        : 'fuori_tolleranza',
  };
}

/** Stato dello strumento oggi (`oggi` AAAA-MM-GG, fuso dell'app). */
export function statoStrumento(
  s: {
    prossimaVerificaIl: string | null;
    preavvisoGiorni: number | null;
    ultimoEsito: string | null;
  },
  oggi: string,
): StatoStrumento {
  if (s.ultimoEsito === 'fuori_tolleranza') return 'fuori_tolleranza';
  const stato = statoScadenza(s.prossimaVerificaIl, s.preavvisoGiorni, oggi);
  if (stato === 'nessuna') return 'non_programmato';
  return stato === 'valido' ? 'in_corso' : stato;
}

/** Lo strumento richiede attenzione (avviso nella compilazione e nell'elenco). */
export const strumentoDaVerificare = (stato: StatoStrumento) =>
  stato === 'fuori_tolleranza' || stato === 'scaduto';

export type IntervalloVerifica = FrequenzaManutenzione;
