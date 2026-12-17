/**
 * Registrazioni (F-030): compilazione di un controllo su un punto. Immutabili (Q-006); doppio
 * orario eseguita/ricevuta e "inserimento tardivo" oltre la soglia della sede (Q-007).
 */
import { z } from 'zod';
import { schemaLimiti } from './punti.js';
import { AZIONI_RICEVIMENTO, STATI_QUALIFICA } from './qualifica-fornitori.js';
import { ORIGINI_LOTTO, schemaCampo } from './registri.js';
import { schemaStrumentoCompilazione } from './strumenti.js';

/** Tolleranza sull'orologio del dispositivo: `eseguitaIl` non può essere più avanti di così. */
export const TOLLERANZA_FUTURO_MINUTI = 5;

/** F-274: `senza_limite` = nessun valore confrontato con un limite (solo registrazioni nuove). */
export const ESITI = ['conforme', 'non_conforme', 'senza_limite', 'non_applicabile'] as const;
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
  /** F-037: quando è stata salvata sul dispositivo (coda offline), per l'inserimento tardivo. */
  salvataIl: z.iso.datetime({ offset: true }).optional(),
  /** F-221: strumento di misura usato (della stessa sede), facoltativo salvo configurazione. */
  strumentoId: z.uuid().nullable().optional(),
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

/** F-037: invio in blocco della coda offline (stesse regole dell'invio singolo). */
export const MASSIMO_SYNC = 50;
export const schemaSyncRegistrazioni = z.object({
  registrazioni: z.array(schemaNuovaRegistrazione).min(1).max(MASSIMO_SYNC),
});
export const schemaEsitoSync = z
  .object({
    risultati: z.array(
      z.object({
        id: z.string(),
        /** `salvata` (nuova), `gia_presente` (invio ripetuto) o `errore` (resta in coda). */
        stato: z.enum(['salvata', 'gia_presente', 'errore']),
        esito: schemaEsitoRegistrazione.nullable(),
        errore: z.object({ codice: z.string(), messaggio: z.string() }).nullable(),
      }),
    ),
  })
  .meta({ id: 'EsitoSync' });
export type EsitoSync = z.infer<typeof schemaEsitoSync>;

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

/** F-223: lotto o preparazione della sede proposto in un campo `lotto`. */
export const schemaLottoCompilazione = z.object({
  id: z.uuid(),
  origine: z.enum(ORIGINI_LOTTO),
  codice: z.string(),
  nome: z.string(),
});
export type LottoCompilazione = z.infer<typeof schemaLottoCompilazione>;

/**
 * F-033: dati per compilare un punto (docs/07 W-02): campi della versione corrente del modello,
 * limiti e azioni correttive definiti dal consulente. Leggibile da chi registra i controlli.
 */
export const schemaCompilazione = z
  .object({
    puntoId: z.uuid(),
    sedeId: z.uuid(),
    nome: z.string(),
    locale: z.string().nullable(),
    attivo: z.boolean(),
    configurato: z.boolean(),
    valoriEsempio: z.boolean(),
    apreNcAuto: z.boolean(),
    campi: z.array(schemaCampo),
    limiti: schemaLimiti,
    azioniCorrettive: z.array(z.string()),
    /** F-038: fornitori attivi da scegliere (vuoto se il modello non ha campi fornitore). */
    fornitori: z.array(
      z.object({
        id: z.uuid(),
        nome: z.string(),
        /** F-232: stato di qualifica (assente o nullo se l'azienda non usa la qualifica). */
        statoQualifica: z.enum(STATI_QUALIFICA).nullable().optional(),
        /** F-232: al ricevimento un avviso o un blocco superabile con motivazione. */
        azioneQualifica: z.enum(AZIONI_RICEVIMENTO).nullable().optional(),
        /** F-232: documenti richiesti dall'azienda mancanti o scaduti. */
        documentiDaVerificare: z.number().int().optional(),
      }),
    ),
    /** F-156: template di sistema da cui viene il modello (es. `infestanti`), se c'è. */
    template: z.string().nullable().optional(),
    /**
     * F-169 (Q-007): minuti dopo i quali una registrazione è un inserimento tardivo con motivo
     * obbligatorio (soglia della sede; `null` = nessuna soglia).
     */
    sogliaTardivaMinuti: z.number().int().nullable().optional(),
    /** F-221: strumenti attivi della sede da indicare (solo se il modello ha campi numerici). */
    strumenti: z.array(schemaStrumentoCompilazione).optional(),
    /** F-221: il punto richiede di indicare lo strumento usato. */
    strumentoObbligatorio: z.boolean().optional(),
    /**
     * F-223: lotti in giacenza e preparazioni recenti della sede da collegare (solo se il modello
     * ha campi `lotto`).
     */
    lotti: z.array(schemaLottoCompilazione).optional(),
  })
  .meta({ id: 'Compilazione' });
export type Compilazione = z.infer<typeof schemaCompilazione>;

/**
 * F-095: dati di compilazione di tutti i punti attivi di una sede, tenuti sul dispositivo per
 * compilare senza rete; `versione` (impronta del contenuto) cambia quando cambia qualcosa.
 */
export const schemaPacchettoCompilazioni = z
  .object({ versione: z.string(), compilazioni: z.array(schemaCompilazione) })
  .meta({ id: 'PacchettoCompilazioni' });
export type PacchettoCompilazioni = z.infer<typeof schemaPacchettoCompilazioni>;

/**
 * F-031 (Q-006): correzione = nuova versione con motivo obbligatorio; l'originale resta. Si
 * reinviano tutti i valori (stessa versione del modello compilata dall'originale).
 */
export const schemaCorrezione = z.object({
  /** Id della nuova versione, generato dal client (idempotenza). */
  id: z.uuid(),
  valori: z.record(z.string(), z.unknown()),
  azioneCorrettiva: z.string().trim().min(1).max(500).nullable().optional(),
  note: z.string().trim().max(1000).nullable().optional(),
  motivo: z.string().trim().min(1, { error: 'Indica il motivo della correzione' }).max(500),
  /** F-221: strumento usato; assente = quello della versione corretta, `null` = nessuno. */
  strumentoId: z.uuid().nullable().optional(),
});
export type DatiCorrezione = z.input<typeof schemaCorrezione>;

/** Una versione di una registrazione (storico e catena delle correzioni). */
export const schemaVersioneRegistrazione = z
  .object({
    id: z.uuid(),
    versione: z.number().int(),
    sostituisceId: z.uuid().nullable(),
    /** Esiste una versione più recente che la corregge. */
    sostituita: z.boolean(),
    puntoId: z.uuid(),
    sedeId: z.uuid(),
    eseguitaIl: z.iso.datetime({ offset: true }),
    ricevutaIl: z.iso.datetime({ offset: true }),
    eseguitaDa: z.object({ id: z.uuid(), nome: z.string() }),
    valori: z.record(z.string(), z.unknown()),
    esito: z.enum(ESITI),
    fuoriLimite: z.array(z.string()),
    azioneCorrettiva: z.string().nullable(),
    note: z.string().nullable(),
    tardiva: z.boolean(),
    motivoRitardo: z.string().nullable(),
    offline: z.boolean(),
    motivoCorrezione: z.string().nullable(),
    hash: z.string(),
    /** F-221: strumento di misura usato. */
    strumento: z.object({ id: z.uuid(), nome: z.string() }).nullable().optional(),
  })
  .meta({ id: 'VersioneRegistrazione' });
export type VersioneRegistrazione = z.infer<typeof schemaVersioneRegistrazione>;

export const schemaVersioni = z.object({
  /** Campi della versione del modello compilata (per mostrare etichette e unità). */
  campi: z.array(schemaCampo),
  puntoNome: z.string(),
  versioni: z.array(schemaVersioneRegistrazione),
  /** Chi chiede può correggere l'ultima versione ora (finestra, proprietà, flag `A`). */
  correggibile: z.boolean(),
  /** F-052: non conformità aperta da una versione della registrazione. */
  nc: z.object({ id: z.uuid(), codice: z.string() }).nullable(),
});
export type Versioni = z.infer<typeof schemaVersioni>;

/** F-049: filtri dello storico (periodo in giorni locali Europe/Rome, estremi inclusi). */
export const schemaFiltriStorico = z.object({
  punto: z.uuid().optional(),
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
  esito: z.enum(ESITI).optional(),
  tardive: z.stringbool().optional(),
  offline: z.stringbool().optional(),
  /** Cursore opaco restituito dalla pagina precedente. */
  cursore: z.string().max(200).optional(),
  limite: z.coerce.number().int().min(1).max(100).optional(),
});
export type FiltriStorico = z.input<typeof schemaFiltriStorico>;

export const schemaVoceStorico = z.object({
  id: z.uuid(),
  puntoId: z.uuid(),
  puntoNome: z.string(),
  locale: z.string().nullable(),
  eseguitaIl: z.iso.datetime({ offset: true }),
  eseguitaDa: z.string(),
  esito: z.enum(ESITI),
  valori: z.record(z.string(), z.unknown()),
  /** Chiave in `campi` della risposta: versione del modello compilata. */
  modello: z.string(),
  fuoriLimite: z.array(z.string()),
  azioneCorrettiva: z.string().nullable(),
  /** > 1 ⇒ corretta (si mostra la versione più recente). */
  versione: z.number().int(),
  tardiva: z.boolean(),
  offline: z.boolean(),
  /** F-221: nome dello strumento di misura usato. */
  strumento: z.string().nullable().optional(),
});
export type VoceStorico = z.infer<typeof schemaVoceStorico>;

export const schemaStorico = z
  .object({
    voci: z.array(schemaVoceStorico),
    /** Campi di ogni versione di modello presente nella pagina (etichette, unità). */
    campi: z.record(z.string(), z.array(schemaCampo)),
    cursore: z.string().nullable(),
  })
  .meta({ id: 'StoricoRegistrazioni' });
export type Storico = z.infer<typeof schemaStorico>;
