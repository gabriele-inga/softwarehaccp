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
});
export type Sessione = z.infer<typeof schemaSessione>;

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
      /** `null`: non valutato (sospesa o disdetta). */
      indicatore: z.nullable(z.enum(['buono', 'da_seguire', 'a_rischio'])),
      indicatoreRegola: z.nullable(z.int()),
      indicatoreNumeri: z.partial(
        z.object({
          giorniIscrizione: z.number(),
          giorniAccesso: z.number(),
          passi: z.number(),
          operazioni7: z.number(),
        }),
      ),
      fineProva: z.nullable(giorno),
      statoCommerciale: z.enum(STATI_COMMERCIALI),
      etichette: z.array(etichetta),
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
