/**
 * Forme delle risposte del servizio (docs/12-crm.md §4), allineate alle rotte di F-343 in
 * `apps/crm/src/server/`. Si valida solo ciò che la pagina usa: un campo in più non la rompe.
 */
// `zod/mini`: stesse verifiche, molto meno codice da scaricare nella pagina di accesso.
import * as z from 'zod/mini';
import { PIANI, STATI, STATI_COMMERCIALI } from '../pagine/clienti/ricerca.js';

const dataOra = z.iso.datetime({ offset: true });
/** Un giorno di Roma, `AAAA-MM-GG`, senza ora. */
const giorno = z.iso.date();
const conteggio = z.int().check(z.gte(0));

/** `GET /api/sessione`. */
export const schemaSessione = z.object({
  operatore: z.object({ id: z.string(), nome: z.string() }),
  /** Secondi che restano, contati dal servizio: la pagina non dipende dall'orologio del PC. */
  scadenze: z.object({
    inattivitaTraSecondi: z.number().check(z.gte(0)),
    assolutaTraSecondi: z.number().check(z.gte(0)),
  }),
  riepilogoCalcolatoIl: z.nullable(dataOra),
  riepilogoVecchio: z.boolean(),
  /** §6.8: l'email di avviso di questo accesso non è partita. */
  avvisoAccessoFallito: z.boolean(),
  /** P-002: codici di recupero non ancora usati. */
  codiciRecuperoRimasti: z.int().check(z.gte(0)),
  /** L'ultimo numero del registro: da qui parte il segnale delle novità (F-358). */
  novita: z.int().check(z.gte(0)),
});
export type Sessione = z.infer<typeof schemaSessione>;

/** `GET /api/novita`: solo quali parti rileggere, mai nomi, testi o chi ha cambiato. */
export const schemaNovita = z.object({
  numero: z.int().check(z.gte(0)),
  /** Non si sa che cosa è cambiato: si rilegge tutto ciò che si vede. */
  tutto: z.boolean(),
  parti: z.array(
    z.object({
      parte: z.enum(['scheda', 'note', 'promemoria', 'etichette']),
      aziendaId: z.nullable(z.string()),
    }),
  ),
});
export type Novita = z.infer<typeof schemaNovita>;

/** `GET /api/sessioni`. */
export const schemaSessioni = z.object({
  sessioni: z.array(
    z.object({
      id: z.string(),
      iniziataIl: dataOra,
      ultimaAttivitaIl: dataOra,
      indirizzo: z.nullable(z.string()),
      browser: z.nullable(z.string()),
      attuale: z.boolean(),
    }),
  ),
});
export type SessioneAttiva = z.infer<typeof schemaSessioni>['sessioni'][number];

/** Scopo di un collegamento di attivazione (§6.1), come `SCOPI` del servizio. */
export const SCOPI_ATTIVAZIONE = [
  'attivazione',
  'nuova_password',
  'nuovo_secondo_fattore',
] as const;
export type ScopoAttivazione = (typeof SCOPI_ATTIVAZIONE)[number];

/** `POST /api/attivazione/verifica`. */
export const schemaVerificaAttivazione = z.object({
  scopo: z.enum(SCOPI_ATTIVAZIONE),
  nome: z.string(),
});

/**
 * Nuovo secondo fattore da collegare: indirizzo `otpauth://`, chiave da copiare a mano e matrice
 * del QR, una riga di valori veri/falsi per riga di moduli (§6.3: il QR si disegna in SVG, niente
 * immagini `data:`).
 */
export const schemaSecondoFattore = z.object({
  otpauth: z.string(),
  chiave: z.string(),
  matrice: z.array(z.array(z.boolean())).check(z.minLength(1)),
});
export type SecondoFattore = z.infer<typeof schemaSecondoFattore>;

/**
 * `POST /api/attivazione/prepara`. `secondoFattore` è `null` con lo scopo `nuova_password`: la
 * password nuova vale già e la pagina manda all'accesso.
 */
export const schemaPreparaAttivazione = z.object({
  secondoFattore: z.nullable(schemaSecondoFattore),
});

/** Dieci codici di recupero, mostrati una volta sola (attivazione e impostazioni). */
export const schemaCodiciRecupero = z.object({
  codiciRecupero: z.array(z.string().check(z.minLength(1))).check(z.minLength(1)),
});

const etichetta = z.object({ id: z.string(), nome: z.string(), colore: z.string() });
export type Etichetta = z.infer<typeof etichetta>;

/** Un operatore o un'azienda: identificativo e nome da mostrare. */
const conNome = z.object({ id: z.string(), nome: z.string() });

/** `null`: non valutato (sospesa o disdetta). */
const indicatore = z.nullable(z.enum(['buono', 'da_seguire', 'a_rischio']));
const indicatoreNumeri = z.partial(
  z.object({
    giorniIscrizione: z.number(),
    giorniAccesso: z.number(),
    passi: z.number(),
    operazioni7: z.number(),
  }),
);

/** `GET /api/etichette` (F-350). */
export const schemaEtichette = z.object({ etichette: z.array(etichetta) });

/** `POST /api/aziende/cerca` (F-346): solo conteggi per azienda, mai chi è il singolo utente. */
export const schemaElencoAziende = z.object({
  aziende: z.array(
    z.object({
      id: z.string(),
      ragioneSociale: z.string(),
      piva: z.nullable(z.string()),
      comuni: z.array(z.string()),
      sediAttive: conteggio,
      stato: z.enum(STATI),
      piano: z.enum(PIANI),
      iscrittaIl: giorno,
      ultimoAccesso: z.nullable(giorno),
      utentiAttivi7: conteggio,
      utentiAttivi30: conteggio,
      operazioni7: conteggio,
      indicatore,
      indicatoreRegola: z.nullable(z.int()),
      indicatoreNumeri,
      fineProva: z.nullable(giorno),
      statoCommerciale: z.enum(STATI_COMMERCIALI),
      etichette: z.array(etichetta),
      /** Scadenza del promemoria aperto più vicino, di chiunque sia (F-357). */
      prossimoPromemoria: z.nullable(giorno),
    }),
  ),
  /** Righe con la vista e i filtri scelti. */
  totale: conteggio,
  /** Aziende di ogni vista, senza ricerca né filtri. */
  conteggi: z.object({ tutte: conteggio, inScadenza: conteggio, daRichiamare: conteggio }),
  oggi: giorno,
  calcolatoIl: z.nullable(dataOra),
  riepilogoVecchio: z.boolean(),
});
export type ElencoAziende = z.infer<typeof schemaElencoAziende>;
export type RigaAzienda = ElencoAziende['aziende'][number];

// ── Scheda dell'azienda (F-348) ──

/** Che cosa sappiamo dell'azienda, riletto all'apertura; `riepilogo` è fermo all'ultimo calcolo. */
export const schemaScheda = z.object({
  azienda: z.object({
    id: z.string(),
    ragioneSociale: z.string(),
    /** Il testo da scrivere per confermare un cambio, già ripulito dal servizio (F-353). */
    nomeConferma: z.string(),
    piva: z.nullable(z.string()),
    /** Testo libero scritto dal cliente. */
    tipologiaAttivita: z.nullable(z.string()),
    stato: z.enum(STATI),
    piano: z.enum(PIANI),
    eccezioni: z.record(z.string(), z.boolean()),
    iscrittaIl: giorno,
    sedi: z.array(
      z.object({
        nome: z.string(),
        comune: z.nullable(z.string()),
        provincia: z.nullable(z.string()),
        archiviata: z.boolean(),
      }),
    ),
  }),
  /** `null`: azienda nata dopo l'ultimo calcolo. */
  riepilogo: z.nullable(
    z.object({
      ultimoAccesso: z.nullable(giorno),
      ultimaOperazione: z.nullable(giorno),
      utentiAttivi7: conteggio,
      utentiAttivi30: conteggio,
      utentiTotali: conteggio,
      operazioni7: conteggio,
      operazioni30: conteggio,
      spazioByte: z.number().check(z.gte(0)),
      indicatore,
      indicatoreRegola: z.nullable(z.int()),
      indicatoreNumeri,
      /** Il giorno in cui è stato fatto, o `null`. */
      passi: z.object({
        sede: z.nullable(giorno),
        invito: z.nullable(giorno),
        giro: z.nullable(giorno),
        registrazione: z.nullable(giorno),
      }),
    }),
  ),
  commerciale: z.object({
    statoCommerciale: z.enum(STATI_COMMERCIALI),
    fineProva: z.nullable(giorno),
    /** Può non essere più attivo: il nome si mostra lo stesso. */
    assegnatario: z.nullable(z.object({ id: z.string(), nome: z.string(), attivo: z.boolean() })),
  }),
  /** Il principale per primo. */
  referenti: z.array(
    z.object({
      id: z.string(),
      nome: z.string(),
      ruolo: z.nullable(z.string()),
      telefono: z.nullable(z.string()),
      email: z.nullable(z.string()),
      principale: z.boolean(),
      /** Cresce a ogni cambio: si rimanda per non coprire quello di un altro (F-356). */
      versione: z.int(),
    }),
  ),
  etichette: z.array(etichetta),
  oggi: giorno,
  calcolatoIl: z.nullable(dataOra),
  riepilogoVecchio: z.boolean(),
});
export type SchedaAzienda = z.infer<typeof schemaScheda>;
export type Referente = SchedaAzienda['referenti'][number];

/** I moduli sono testo: uno nuovo nel servizio non rompe la pagina, si mostra come «Altro». */
const voceModulo = z.object({ modulo: z.string(), operazioni: conteggio });

export const schemaUtilizzo = z.object({
  perModulo: z.array(voceModulo),
  totale: conteggio,
  /** Dal lunedì, dalla più vecchia; l'ultima è quella in corso. */
  settimane: z.array(z.object({ dal: giorno, operazioni: conteggio, utentiAttivi: conteggio })),
  calcolatoIl: z.nullable(dataOra),
});
export type Utilizzo = z.infer<typeof schemaUtilizzo>;

export const schemaAttivita = z.object({
  dal: giorno,
  al: giorno,
  giorni: z.array(z.object({ giorno, operazioni: conteggio, voci: z.array(voceModulo) })),
  /** Ultimo giorno con operazioni prima di `dal`, o `null`. */
  precedente: z.nullable(giorno),
});
export type Attivita = z.infer<typeof schemaAttivita>;

/** `attivo: false` anche per chi non ha completato l'attivazione. */
export const schemaOperatori = z.object({
  operatori: z.array(z.object({ id: z.string(), nome: z.string(), attivo: z.boolean() })),
});

// ── Registro (F-348) ──

/** Senza nome: l'azienda non c'è più nel programma, resta solo il suo identificativo. */
const aziendaCitata = z.object({ id: z.string(), nome: z.nullable(z.string()) });

/** Azione, attore ed esito sono testo: un valore nuovo si mostra con una frase generica. */
export const schemaRegistro = z.object({
  righe: z.array(
    z.object({
      progressivo: z.int(),
      il: dataOra,
      attore: z.string(),
      operatore: z.nullable(conNome),
      azione: z.string(),
      esito: z.string(),
      azienda: z.nullable(aziendaCitata),
      dettagli: z.nullable(z.record(z.string(), z.unknown())),
      indirizzo: z.nullable(z.string()),
      browser: z.nullable(z.string()),
    }),
  ),
  altre: z.boolean(),
  /** Solo con il filtro per azienda. */
  azienda: z.optional(aziendaCitata),
});
export type Registro = z.infer<typeof schemaRegistro>;
export type RigaRegistro = Registro['righe'][number];

export const schemaVerificaRegistro = z.object({
  integra: z.boolean(),
  righe: conteggio,
  primoAnelloRotto: z.nullable(z.int()),
  motivo: z.nullable(z.string()),
  confronto: z.string(),
});
export type VerificaRegistro = z.infer<typeof schemaVerificaRegistro>;
