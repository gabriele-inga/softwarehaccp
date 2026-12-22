/**
 * Non conformità (F-050…F-052). Gravità definite dall'azienda (Q-019): nessun elenco imposto,
 * solo nome, ordine e colore (giallo/rosso, sempre accompagnato da testo e simbolo in UI).
 */
import { z } from 'zod';

export const COLORI_GRAVITA = ['giallo', 'rosso'] as const;
export type ColoreGravita = (typeof COLORI_GRAVITA)[number];

export const schemaGravita = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    ordine: z.number().int(),
    colore: z.enum(COLORI_GRAVITA),
  })
  .meta({ id: 'GravitaNc' });
export type Gravita = z.infer<typeof schemaGravita>;

export const schemaElencoGravita = z.object({ gravita: z.array(schemaGravita) });

/** Elenco completo in ordine: voci con `id` aggiornate, nuove inserite, assenti disattivate. */
export const schemaModificaGravita = z.object({
  gravita: z
    .array(
      z.object({
        id: z.uuid().optional(),
        nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(40),
        colore: z.enum(COLORI_GRAVITA),
      }),
    )
    .max(10)
    .refine((v) => new Set(v.map((g) => g.nome.toLowerCase())).size === v.length, {
      error: 'Nomi ripetuti',
    })
    .refine(
      (v) => new Set(v.flatMap((g) => (g.id ? [g.id] : []))).size === v.filter((g) => g.id).length,
      {
        error: 'Voci ripetute',
      },
    ),
});
export type ModificaGravita = z.input<typeof schemaModificaGravita>;

/** F-051: stati della NC e macchina a stati (docs/05, Q-019). */
export const STATI_NC = ['aperta', 'in_trattamento', 'in_verifica', 'chiusa', 'annullata'] as const;
export type StatoNc = (typeof STATI_NC)[number];
export const ORIGINI_NC = ['automatica', 'manuale', 'audit'] as const;
export type OrigineNc = (typeof ORIGINI_NC)[number];

const TRANSIZIONI: Record<StatoNc, readonly StatoNc[]> = {
  aperta: ['in_trattamento', 'annullata'],
  in_trattamento: ['in_verifica', 'annullata'],
  // Verifica non efficace ⇒ si torna al trattamento.
  in_verifica: ['chiusa', 'in_trattamento', 'annullata'],
  chiusa: [],
  annullata: [],
};

/** Stati raggiungibili da `da` (vuoto per gli stati finali). */
export const transizioniDa = (da: StatoNc): readonly StatoNc[] => TRANSIZIONI[da];
export const transizioneValida = (da: StatoNc, a: StatoNc): boolean => TRANSIZIONI[da].includes(a);
/** Chiusa o annullata: la NC non si modifica più. */
export const ncFinale = (s: StatoNc): boolean => TRANSIZIONI[s].length === 0;

/** Chiusura e annullamento richiedono il flag `A` (docs/08). */
export const transizioneDaApprovare = (a: StatoNc): boolean => a === 'chiusa' || a === 'annullata';

/** Codice progressivo per tenant e anno: `NC-2026-0042`. */
export const codiceNc = (anno: number, numero: number): string =>
  `NC-${String(anno)}-${String(numero).padStart(4, '0')}`;

const testo = (max: number) => z.string().trim().max(max);

export const schemaNuovaNc = z.object({
  /**
   * F-401: id deciso dal client, lo stesso per ogni nuovo tentativo dello stesso modulo: un invio
   * ripetuto (doppio tocco, risposta persa) restituisce la NC già creata invece di un doppione.
   */
  id: z.uuid().optional(),
  titolo: testo(200).min(1, { error: 'Campo obbligatorio' }),
  descrizione: testo(2000).nullable().optional(),
  gravitaId: z.uuid().nullable().optional(),
  azioneImmediata: testo(1000).nullable().optional(),
  puntoId: z.uuid().nullable().optional(),
  /** Quando è stata rilevata (default: adesso). */
  rilevataIl: z.iso.datetime({ offset: true }).optional(),
});
export type NuovaNc = z.input<typeof schemaNuovaNc>;

export const schemaModificaNc = z.object({
  titolo: testo(200).min(1, { error: 'Campo obbligatorio' }).optional(),
  descrizione: testo(2000).nullable().optional(),
  gravitaId: z.uuid().nullable().optional(),
  azioneImmediata: testo(1000).nullable().optional(),
  responsabileId: z.uuid().nullable().optional(),
  causa: testo(2000).nullable().optional(),
  azioneCorrettiva: testo(2000).nullable().optional(),
  scadenzaAzione: z.iso.date().nullable().optional(),
  /**
   * F-401: valore letto da chi modifica, per ogni campo che cambia. Se intanto quel campo è stato
   * cambiato da un'altra scheda o persona la modifica è rifiutata con 409 invece di cancellare il
   * lavoro altrui; i campi non inviati restano come sono.
   */
  prima: z
    .object({
      titolo: z.string(),
      descrizione: z.string().nullable(),
      gravitaId: z.uuid().nullable(),
      azioneImmediata: z.string().nullable(),
      responsabileId: z.uuid().nullable(),
      causa: z.string().nullable(),
      azioneCorrettiva: z.string().nullable(),
      scadenzaAzione: z.iso.date().nullable(),
    })
    .partial()
    .optional(),
});
export type ModificaNc = z.input<typeof schemaModificaNc>;

export const schemaTransizioneNc = z.object({
  a: z.enum(STATI_NC),
  nota: testo(1000).nullable().optional(),
  /** F-053: per chiudere, la firma (F-035) apposta da chi chiude sulla NC con azione `chiude`. */
  firmaId: z.uuid().optional(),
});

/** F-053: esito della verifica di efficacia (solo in `in_verifica`). */
export const ESITI_VERIFICA = ['efficace', 'non_efficace'] as const;
export const schemaVerificaNc = z.object({
  esito: z.enum(ESITI_VERIFICA),
  nota: testo(1000).nullable().optional(),
});
export type VerificaNc = z.input<typeof schemaVerificaNc>;
export type TransizioneNc = z.input<typeof schemaTransizioneNc>;

const persona = z.object({ id: z.uuid(), nome: z.string() });

export const schemaNc = z
  .object({
    id: z.uuid(),
    codice: z.string(),
    sedeId: z.uuid(),
    origine: z.enum(ORIGINI_NC),
    registrazioneId: z.uuid().nullable(),
    punto: z.object({ id: z.uuid(), nome: z.string() }).nullable(),
    titolo: z.string(),
    descrizione: z.string().nullable(),
    rilevataIl: z.iso.datetime({ offset: true }),
    rilevataDa: persona,
    gravita: schemaGravita.nullable(),
    responsabile: persona.nullable(),
    stato: z.enum(STATI_NC),
    azioneImmediata: z.string().nullable(),
    causa: z.string().nullable(),
    azioneCorrettiva: z.string().nullable(),
    scadenzaAzione: z.iso.date().nullable(),
    chiusaIl: z.iso.datetime({ offset: true }).nullable(),
    /** F-053: verifica di efficacia e firma di chiusura. */
    esitoVerifica: z.enum(ESITI_VERIFICA).nullable(),
    verificataDa: persona.nullable(),
    verificataIl: z.iso.datetime({ offset: true }).nullable(),
    firmaChiusuraId: z.uuid().nullable(),
    /** F-401: ultima modifica (per capire se la NC è cambiata dopo un salvataggio). */
    aggiornataIl: z.iso.datetime({ offset: true }),
    /** Cosa può fare chi chiede: modificare i campi e verso quali stati portarla. */
    permessi: z.object({
      modifica: z.boolean(),
      transizioni: z.array(z.enum(STATI_NC)),
      /** Può registrare la verifica di efficacia (gestione o flag `A`, stato `in_verifica`). */
      verifica: z.boolean(),
    }),
  })
  .meta({ id: 'NonConformita' });
export type NonConformita = z.infer<typeof schemaNc>;

export const TIPI_EVENTO_NC = [
  'creata',
  'stato',
  'assegnata',
  'modificata',
  'commento',
  'allegato',
] as const;

export const schemaEventoNc = z.object({
  id: z.number().int(),
  tipo: z.enum(TIPI_EVENTO_NC),
  dati: z.record(z.string(), z.unknown()),
  utente: persona.nullable(),
  il: z.iso.datetime({ offset: true }),
});
export type EventoNc = z.infer<typeof schemaEventoNc>;

export const schemaDettaglioNc = z
  .object({ nc: schemaNc, eventi: z.array(schemaEventoNc) })
  .meta({ id: 'DettaglioNonConformita' });
export type DettaglioNc = z.infer<typeof schemaDettaglioNc>;

export const schemaFiltriNc = z.object({
  /** `attive` = non chiuse né annullate. */
  stato: z.union([z.enum(STATI_NC), z.literal('attive')]).optional(),
  /** F-054: gravità e periodo di rilevazione (giorni locali Europe/Rome, estremi inclusi). */
  gravita: z.uuid().optional(),
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
});

/** F-054: commento e allegato (file già caricato con funzionalità `nc` sulla sede della NC). */
export const schemaCommentoNc = z.object({
  testo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(2000),
  /** F-401: chiave decisa dal client: lo stesso commento inviato due volte si salva una volta. */
  chiave: z.uuid().optional(),
});
export const schemaAllegatoNc = z.object({ fileId: z.uuid() });

export const schemaElencoNc = z.object({ nc: z.array(schemaNc) });
