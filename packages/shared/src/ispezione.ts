/** F-148: vista unica della sede per un'ispezione, in sola lettura. */
import { z } from 'zod';
import { schemaAnalisiIspezione } from './analisi.js';
import { schemaAnagraficaIspezione } from './dati-legali.js';
import { STATI_NC } from './nc.js';
import { schemaEsecuzionePulizia } from './piano-pulizie.js';
import { schemaRiepilogoRiesame } from './riesame.js';

/** Giorni proposti quando la sede non ne ha configurati (preferenza dell'app, non normativa). */
export const GIORNI_ISPEZIONE_PREDEFINITI = 30;

export const schemaPeriodoIspezione = z
  .object({ dal: z.iso.date().optional(), al: z.iso.date().optional() })
  .refine((p) => !p.dal || !p.al || p.dal <= p.al, { error: 'Periodo non valido' });

/** F-173: esecuzioni di pulizie e sanificazioni mostrate al massimo nella vista ispezione. */
export const MAX_PULIZIE_ISPEZIONE = 200;

/** Ogni sezione è `null` quando chi guarda non ha il permesso di lettura su quella funzione. */
export const schemaIspezione = z
  .object({
    sedeId: z.uuid(),
    dal: z.iso.date(),
    al: z.iso.date(),
    piani: z
      .array(
        z.object({
          id: z.uuid(),
          titolo: z.string(),
          aziendale: z.boolean(),
          versione: z.number().int(),
          approvataIl: z.iso.datetime({ offset: true }).nullable(),
          /** F-228: ultimo riesame firmato e prossima scadenza. */
          riesame: schemaRiepilogoRiesame.optional(),
        }),
      )
      .nullable(),
    /**
     * F-231: procedure operative in vigore della sede e aziendali (versione approvata). Assente o
     * `null` senza `piano` in lettura.
     */
    procedure: z
      .array(
        z.object({
          id: z.uuid(),
          titolo: z.string(),
          aziendale: z.boolean(),
          versione: z.number().int(),
          approvataIl: z.iso.datetime({ offset: true }),
        }),
      )
      .nullable()
      .optional(),
    registri: z
      .array(
        z.object({
          puntoId: z.uuid(),
          punto: z.string(),
          registro: z.string(),
          numero: z.number().int(),
          nonConformi: z.number().int(),
          ultima: z.iso.datetime({ offset: true }),
        }),
      )
      .nullable(),
    nc: z
      .array(
        z.object({
          id: z.uuid(),
          codice: z.string(),
          titolo: z.string(),
          stato: z.enum(STATI_NC),
          rilevataIl: z.iso.datetime({ offset: true }),
        }),
      )
      .nullable(),
    documenti: z
      .array(
        z.object({
          id: z.uuid(),
          titolo: z.string(),
          categoria: z.string(),
          aziendale: z.boolean(),
          scadenza: z.iso.date().nullable(),
        }),
      )
      .nullable(),
    attestati: z
      .array(
        z.object({
          id: z.uuid(),
          addetto: z.string(),
          tipo: z.string(),
          scadeIl: z.string().nullable(),
        }),
      )
      .nullable(),
    ddt: z
      .array(
        z.object({
          id: z.uuid(),
          numero: z.string(),
          data: z.iso.date(),
          fornitore: z.string().nullable(),
        }),
      )
      .nullable(),
    lottiInGiacenza: z.number().int().nullable(),
    /**
     * F-174: manuale HACCP della sede in evidenza (versione in vigore). Assente o `null` senza
     * `documenti` in lettura; `versione` nulla se nessuna versione è ancora approvata.
     */
    manuale: z
      .object({
        documentoId: z.uuid(),
        titolo: z.string(),
        versione: z
          .object({
            numero: z.number().int(),
            fileId: z.uuid(),
            nomeFile: z.string(),
            approvataIl: z.iso.datetime({ offset: true }).nullable(),
          })
          .nullable(),
      })
      .nullable()
      .optional(),
    /**
     * F-173: pulizie e sanificazioni del piano eseguite nel periodo, dalla più recente (al più
     * `MAX_PULIZIE_ISPEZIONE`; `totale` le conta tutte, il resto si consulta nello storico).
     */
    pulizie: z
      .object({ voci: z.array(schemaEsecuzionePulizia), totale: z.number().int() })
      .optional(),
    /**
     * F-171: ragione sociale, titolare, sede legale, REA, PEC e visura dell'azienda; SCIA e
     * riconoscimento della sede con la ricevuta. Assente o `null` senza `anagrafica` in lettura.
     */
    anagrafica: schemaAnagraficaIspezione.nullable().optional(),
    /**
     * F-222: esiti delle analisi di laboratorio campionate nel periodo, dal più recente. Assente
     * o `null` senza `registri` in lettura.
     */
    analisi: z.array(schemaAnalisiIspezione).nullable().optional(),
    /** F-163: audit interni del periodo (pianificati o eseguiti), non annullati. */
    verifiche: z
      .array(
        z.object({
          id: z.uuid(),
          titolo: z.string(),
          pianificataIl: z.iso.date(),
          stato: z.enum(['pianificata', 'completata']),
          eseguitaIl: z.iso.datetime({ offset: true }).nullable(),
          nonConformi: z.number().int(),
        }),
      )
      .nullable(),
  })
  .meta({ id: 'Ispezione' });
export type Ispezione = z.infer<typeof schemaIspezione>;
