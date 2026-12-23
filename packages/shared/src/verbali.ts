/**
 * F-436: verbale di visita (di solito del consulente) in una sede: presenti, punti verificati,
 * rilievi (uno può aprire una NC alla chiusura) e azioni concordate con chi le fa e una scadenza.
 * In bozza si modifica; chiuso non si cambia più, tranne il segno «fatta» delle azioni.
 * Ricerca: docs/ricerche/F-433-vista-consulente.md. Nessun valore normativo.
 */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);
const obbligatorio = (max: number) => testo(max).min(1, { error: 'Campo obbligatorio' });

export const STATI_VERBALE = ['bozza', 'chiuso'] as const;
export type StatoVerbale = (typeof STATI_VERBALE)[number];

/** Limiti di dimensione (parametri tecnici, non valori HACCP). */
export const MAX_RILIEVI_VERBALE = 100;
export const MAX_AZIONI_VERBALE = 100;

export const schemaRilievoInviato = z.object({
  /** Vuoto per un rilievo nuovo: lo assegna il server. */
  id: z.uuid().optional(),
  testo: obbligatorio(1000),
  /** Alla chiusura apre una NC collegata. */
  apriNc: z.boolean().optional(),
});
export const schemaAzioneInviata = z.object({
  id: z.uuid().optional(),
  descrizione: obbligatorio(1000),
  responsabile: obbligatorio(120),
  scadenza: z.iso.date(),
  /** Rilievo da cui nasce (id di un rilievo dello stesso verbale). */
  rilievoId: z.uuid().nullable().optional(),
});

/** Creazione e modifica della bozza (sostituisce tutti i campi). */
export const schemaDatiVerbale = z.object({
  dataVisita: z.iso.date(),
  presenti: testo(1000).nullable().optional(),
  puntiVerificati: testo(4000).nullable().optional(),
  rilievi: z.array(schemaRilievoInviato).max(MAX_RILIEVI_VERBALE).default([]),
  azioni: z.array(schemaAzioneInviata).max(MAX_AZIONI_VERBALE).default([]),
  note: testo(4000).nullable().optional(),
});
export type DatiVerbale = z.input<typeof schemaDatiVerbale>;

export const schemaSegnaAzione = z.object({ fatta: z.boolean() });

export const schemaRilievo = z.object({
  id: z.uuid(),
  testo: z.string(),
  apriNc: z.boolean(),
  ncId: z.uuid().nullable(),
});
export type Rilievo = z.infer<typeof schemaRilievo>;
export const schemaAzioneVerbale = z.object({
  id: z.uuid(),
  descrizione: z.string(),
  responsabile: z.string(),
  scadenza: z.iso.date(),
  rilievoId: z.uuid().nullable(),
  /** Giorno (locale) in cui l'azione è stata segnata come fatta. */
  fattaIl: z.iso.date().nullable(),
});
export type AzioneVerbale = z.infer<typeof schemaAzioneVerbale>;

export const schemaVerbale = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    dataVisita: z.iso.date(),
    presenti: z.string().nullable(),
    puntiVerificati: z.string().nullable(),
    rilievi: z.array(schemaRilievo),
    azioni: z.array(schemaAzioneVerbale),
    note: z.string().nullable(),
    stato: z.enum(STATI_VERBALE),
    redattoDa: z.string(),
    chiusoIl: z.iso.datetime({ offset: true }).nullable(),
    chiusoDa: z.string().nullable(),
  })
  .meta({ id: 'VerbaleVisita' });
export type Verbale = z.infer<typeof schemaVerbale>;
export const schemaElencoVerbali = z.object({ verbali: z.array(schemaVerbale) });

/** Azioni concordate ancora da fare (non segnate come fatte). */
export const azioniAperte = (azioni: readonly AzioneVerbale[]): AzioneVerbale[] =>
  azioni.filter((a) => a.fattaIl === null);
