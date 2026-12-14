/**
 * F-172: accesso dell'organo di controllo (es. NAS, ASL) con un link/QR in sola lettura, senza
 * account. L'azienda sceglie a ogni generazione le sezioni da mostrare (Q-208, default in uso:
 * decide l'azienda, minimo indispensabile) e la durata; il link si revoca in ogni momento.
 */
import { z } from 'zod';
import { GIORNI_MAX_EXPORT_REGISTRI, STATI_EXPORT } from './export.js';
import { schemaIspezione } from './ispezione.js';
import { ESITI_VERIFICA_STRUMENTO, TIPI_STRUMENTO, TIPI_VERIFICA_STRUMENTO } from './strumenti.js';
import { schemaPlanimetriaLocale } from './planimetrie.js';

/** Sezioni che l'azienda può includere nel link. */
export const SEZIONI_ACCESSO_ISPETTORE = [
  'anagrafica',
  'manuale',
  'piano',
  'registri',
  'nc',
  'pulizie',
  /** F-222: esiti delle analisi di laboratorio del periodo, con i referti. */
  'analisi',
  /** F-253: procedure operative in vigore (F-231), aziendali e della sede. */
  'procedure',
  /** F-253: strumenti di misura attivi e verifiche del periodo con i rapporti (F-221). */
  'strumenti',
  'documenti',
  'attestati',
  'ddt',
  'pacchetto',
] as const;
export type SezioneAccessoIspettore = (typeof SEZIONI_ACCESSO_ISPETTORE)[number];

/**
 * Selezione proposta (Q-208, "minimo indispensabile"): solo sezioni senza dati personali
 * (niente titolare, niente nomi degli addetti). Scelta di prodotto, non un obbligo normativo:
 * l'azienda la cambia a ogni generazione.
 */
export const SEZIONI_ACCESSO_ISPETTORE_PREDEFINITE: readonly SezioneAccessoIspettore[] = [
  'manuale',
  'piano',
  'registri',
  'nc',
];

/** Sezioni con dati personali (titolare, nomi degli addetti): segnalate nell'interfaccia. */
export const SEZIONI_CON_DATI_PERSONALI: readonly SezioneAccessoIspettore[] = [
  'anagrafica',
  'pulizie',
  'attestati',
];

/** Durate proposte del link in ore: parametro tecnico di sicurezza, non un valore normativo. */
export const DURATE_ACCESSO_ISPETTORE_ORE = [2, 8, 24, 72, 168] as const;
/** Durata proposta (parametro tecnico): una giornata lavorativa. */
export const DURATA_ACCESSO_ISPETTORE_PREDEFINITA_ORE = 8;

/** Header con cui la pagina pubblica invia il token (mai nel percorso: finirebbe nei log). */
export const HEADER_TOKEN_ISPETTORE = 'x-accesso-ispettore';
/** Token opaco: 32 byte casuali in base64url. */
export const FORMATO_TOKEN_ISPETTORE = /^[A-Za-z0-9_-]{43}$/;
/** Pagina pubblica dell'app web; il token va nel frammento (`#…`), che il browser non invia. */
export const PERCORSO_PAGINA_ISPETTORE = '/ispettore';

const giorniTra = (dal: string, al: string) =>
  (Date.parse(`${al}T00:00:00Z`) - Date.parse(`${dal}T00:00:00Z`)) / 86_400_000;

export const schemaNuovoAccessoIspettore = z
  .object({
    sezioni: z
      .array(z.enum(SEZIONI_ACCESSO_ISPETTORE))
      .min(1, { error: 'Scegli almeno una sezione' })
      .max(SEZIONI_ACCESSO_ISPETTORE.length),
    durataOre: z
      .number()
      .int()
      .refine((n) => (DURATE_ACCESSO_ISPETTORE_ORE as readonly number[]).includes(n), {
        error: 'Durata non valida',
      }),
    /** Periodo dei registri; predefinito quello della modalità ispezione della sede. */
    dal: z.iso.date().optional(),
    al: z.iso.date().optional(),
  })
  .superRefine((r, c) => {
    if ((r.dal && !r.al) || (!r.dal && r.al))
      c.addIssue({ code: 'custom', path: ['al'], message: 'Indica entrambe le date' });
    if (r.dal && r.al) {
      const g = giorniTra(r.dal, r.al);
      if (g < 0) c.addIssue({ code: 'custom', path: ['al'], message: 'La fine precede l’inizio' });
      else if (g >= GIORNI_MAX_EXPORT_REGISTRI)
        c.addIssue({
          code: 'custom',
          path: ['al'],
          message: 'Periodo troppo lungo (massimo un anno)',
        });
    }
  });
export type NuovoAccessoIspettore = z.infer<typeof schemaNuovoAccessoIspettore>;

/** Link della sede visto dall'azienda (mai il token, che si mostra solo alla generazione). */
export const schemaAccessoIspettore = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    sezioni: z.array(z.enum(SEZIONI_ACCESSO_ISPETTORE)),
    dal: z.iso.date(),
    al: z.iso.date(),
    creatoIl: z.iso.datetime({ offset: true }),
    scadeIl: z.iso.datetime({ offset: true }),
    scaduto: z.boolean(),
    /** Stato del pacchetto PDF, se incluso. */
    pacchetto: z.enum(STATI_EXPORT).nullable(),
  })
  .meta({ id: 'AccessoIspettore' });
export type AccessoIspettore = z.infer<typeof schemaAccessoIspettore>;

export const schemaStatoAccessoIspettore = z.object({ attivo: schemaAccessoIspettore.nullable() });

/** Risposta della generazione: l'unico momento in cui il token (nel link e nel QR) è visibile. */
export const schemaAccessoIspettoreCreato = schemaAccessoIspettore
  .extend({
    url: z.string(),
    /** QR del link in SVG. */
    qrSvg: z.string(),
  })
  .meta({ id: 'AccessoIspettoreCreato' });
export type AccessoIspettoreCreato = z.infer<typeof schemaAccessoIspettoreCreato>;

const sezioniIspezione = schemaIspezione.shape;

/**
 * Vista pubblica (senza account): ogni sezione è `null` se l'azienda non l'ha inclusa. I file
 * si scaricano con `GET /ispettore/file/:fileId`, solo se appartengono a una sezione inclusa.
 */
export const schemaVistaIspettore = z
  .object({
    ragioneSociale: z.string(),
    sede: z.string(),
    dal: z.iso.date(),
    al: z.iso.date(),
    scadeIl: z.iso.datetime({ offset: true }),
    sezioni: z.array(z.enum(SEZIONI_ACCESSO_ISPETTORE)),
    anagrafica: sezioniIspezione.anagrafica,
    manuale: sezioniIspezione.manuale,
    /**
     * F-226: planimetrie dei locali con attrezzature, punti e flussi, incluse con il manuale
     * (`null` se la sezione `manuale` non è inclusa). Le immagini si scaricano come gli altri file.
     */
    planimetrie: z.array(schemaPlanimetriaLocale).nullable().optional(),
    piani: sezioniIspezione.piani,
    registri: sezioniIspezione.registri,
    nc: sezioniIspezione.nc,
    /** F-173: pulizie e sanificazioni del periodo con l'addetto (al più `MAX_PULIZIE_ISPEZIONE`). */
    pulizie: sezioniIspezione.pulizie.unwrap().nullable(),
    /** F-222: esiti delle analisi di laboratorio campionate nel periodo, con i referti. */
    analisi: sezioniIspezione.analisi,
    /** F-253: procedure in vigore con il testo delle sezioni (senza nomi delle persone). */
    procedure: z
      .array(
        z.object({
          id: z.uuid(),
          titolo: z.string(),
          aziendale: z.boolean(),
          versione: z.number().int(),
          approvataIl: z.iso.datetime({ offset: true }),
          /** Sezioni compilate della versione in vigore (markdown semplice, mostrato come testo). */
          sezioni: z.array(z.object({ titolo: z.string(), testo: z.string() })),
        }),
      )
      .nullable(),
    /** F-253: strumenti attivi della sede e verifiche del periodo (senza chi le ha eseguite). */
    strumenti: z
      .object({
        strumenti: z.array(
          z.object({
            id: z.uuid(),
            nome: z.string(),
            tipo: z.enum(TIPI_STRUMENTO),
            codice: z.string().nullable(),
            attrezzatura: z.string().nullable(),
            ultimaVerificaIl: z.iso.date().nullable(),
            ultimoEsito: z.enum(ESITI_VERIFICA_STRUMENTO).nullable(),
            prossimaVerificaIl: z.iso.date().nullable(),
          }),
        ),
        verifiche: z.array(
          z.object({
            strumento: z.string(),
            codice: z.string().nullable(),
            tipo: z.enum(TIPI_VERIFICA_STRUMENTO),
            eseguitaIl: z.iso.date(),
            unitaMisura: z.string().nullable(),
            valoreRiferimento: z.number().nullable(),
            valoreLetto: z.number().nullable(),
            tolleranza: z.number().nullable(),
            esito: z.enum(ESITI_VERIFICA_STRUMENTO),
            note: z.string().nullable(),
            /** Rapporti allegati, scaricabili con il link (solo file caricati e non infetti). */
            rapporti: z.array(z.object({ fileId: z.uuid(), nome: z.string() })),
          }),
        ),
      })
      .nullable(),
    documenti: z
      .array(
        z.object({
          id: z.uuid(),
          titolo: z.string(),
          categoria: z.string(),
          aziendale: z.boolean(),
          scadenza: z.iso.date().nullable(),
          /** File della versione in vigore, se c'è. */
          fileId: z.uuid().nullable(),
        }),
      )
      .nullable(),
    attestati: sezioniIspezione.attestati,
    ddt: sezioniIspezione.ddt,
    /** Stato del pacchetto PDF (`null` se non incluso). */
    pacchetto: z.enum(STATI_EXPORT).nullable(),
  })
  .meta({ id: 'VistaIspettore' });
export type VistaIspettore = z.infer<typeof schemaVistaIspettore>;
