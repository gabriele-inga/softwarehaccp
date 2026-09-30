/**
 * Registrazioni (F-030): compilazione di un controllo su un punto. Immutabili (Q-006); doppio
 * orario eseguita/ricevuta e "inserimento tardivo" oltre la soglia della sede (Q-007).
 */
import { z } from 'zod';

/** Tolleranza sull'orologio del dispositivo: `eseguitaIl` non può essere più avanti di così. */
export const TOLLERANZA_FUTURO_MINUTI = 5;

export const ESITI = ['conforme', 'non_conforme', 'non_applicabile'] as const;
export type Esito = (typeof ESITI)[number];

export const schemaNuovaRegistrazione = z.object({
  /** Generato dal client (uuid): ripetere l'invio non crea doppioni. */
  id: z.uuid(),
  puntoId: z.uuid(),
  eseguitaIl: z.iso.datetime({ offset: true }),
  valori: z.record(z.string(), z.unknown()),
  azioneCorrettiva: z.string().trim().min(1).max(500).nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  motivoRitardo: z.string().trim().min(1).max(500).nullable().optional(),
  offline: z.boolean().optional(),
});
export type NuovaRegistrazione = z.input<typeof schemaNuovaRegistrazione>;

export const schemaEsitoRegistrazione = z
  .object({
    id: z.uuid(),
    esito: z.enum(ESITI),
    fuoriLimite: z.array(z.string()),
    tardiva: z.boolean(),
    controlloAttesoId: z.uuid().nullable(),
    /** Non conformità aperta automaticamente (F-052). */
    ncId: z.uuid().nullable(),
  })
  .meta({ id: 'EsitoRegistrazione' });
export type EsitoRegistrazione = z.infer<typeof schemaEsitoRegistrazione>;

/** F-032: schermata "Oggi" di una sede (docs/07 W-01). */
const schemaControlloOggi = z.object({
  controlloId: z.uuid(),
  puntoId: z.uuid(),
  nome: z.string(),
  locale: z.string().nullable(),
  finestraInizio: z.iso.datetime({ offset: true }),
  finestraFine: z.iso.datetime({ offset: true }),
  /** La finestra è già aperta (da fare ora) oppure inizia più tardi. */
  inCorso: z.boolean(),
});

export const schemaOggi = z
  .object({
    data: z.iso.date(),
    daFare: z.array(schemaControlloOggi),
    mancati: z.array(schemaControlloOggi),
    fatti: z.array(
      z.object({
        registrazioneId: z.uuid(),
        puntoId: z.uuid(),
        nome: z.string(),
        eseguitaIl: z.iso.datetime({ offset: true }),
        esito: z.enum(ESITI),
        valori: z.record(z.string(), z.unknown()),
        tardiva: z.boolean(),
      }),
    ),
    aEvento: z.array(
      z.object({ puntoId: z.uuid(), nome: z.string(), locale: z.string().nullable() }),
    ),
  })
  .meta({ id: 'Oggi' });
export type Oggi = z.infer<typeof schemaOggi>;
