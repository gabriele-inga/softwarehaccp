/**
 * Modelli di documento (F-164…F-167): schede tecniche, procedure e moduli con testo a sezioni e
 * campi da compilare. I modelli della piattaforma sono solo strutturali e marcati "esempio"
 * (Q-115): nessun valore, limite o tempo di conservazione; il consulente li copia nell'azienda
 * e li completa.
 */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);

export const TIPI_CAMPO_DOCUMENTO = [
  'testo',
  'testo_lungo',
  'data',
  'numero',
  'si_no',
  'scelta',
  'tabella',
] as const;
export type TipoCampoDocumento = (typeof TIPI_CAMPO_DOCUMENTO)[number];

export const schemaCampoDocumento = z
  .object({
    /** Identificativo stabile del campo (chiave dei valori compilati). */
    id: z.string().regex(/^[a-z0-9_-]{1,40}$/),
    etichetta: testo(200).min(1, { error: 'Campo obbligatorio' }),
    tipo: z.enum(TIPI_CAMPO_DOCUMENTO),
    obbligatorio: z.boolean().default(false),
    /** Solo `scelta`. */
    opzioni: z.array(testo(120).min(1)).max(30).optional(),
    /** Solo `tabella`: intestazioni delle colonne. */
    colonne: z.array(testo(80).min(1)).max(12).optional(),
    aiuto: testo(300).nullable().optional(),
  })
  .superRefine((c, ctx) => {
    if (c.tipo === 'scelta' && !c.opzioni?.length)
      ctx.addIssue({ code: 'custom', path: ['opzioni'], message: 'Indica le opzioni' });
    if (c.tipo === 'tabella' && !c.colonne?.length)
      ctx.addIssue({ code: 'custom', path: ['colonne'], message: 'Indica le colonne' });
  });
export type CampoDocumento = z.output<typeof schemaCampoDocumento>;

export const schemaSezioneDocumento = z.object({
  titolo: testo(200).min(1, { error: 'Campo obbligatorio' }),
  /** Testo descrittivo della sezione (paragrafi separati da righe vuote). */
  testo: testo(10_000).nullable().optional(),
  campi: z.array(schemaCampoDocumento).max(50).default([]),
});
export type SezioneDocumento = z.output<typeof schemaSezioneDocumento>;

/** Sezioni di un modello: almeno una, id dei campi unici nel modello. */
export const schemaSezioniDocumento = z
  .array(schemaSezioneDocumento)
  .min(1, { error: 'Almeno una sezione' })
  .max(30)
  .refine(
    (sezioni) => {
      const ids = sezioni.flatMap((s) => s.campi.map((c) => c.id));
      return new Set(ids).size === ids.length;
    },
    { error: 'Campi con lo stesso identificativo' },
  );

export const schemaDatiModelloDocumento = z.object({
  titolo: testo(200).min(1, { error: 'Campo obbligatorio' }),
  descrizione: testo(1000).nullable().optional(),
  categoriaId: z.uuid().nullable().optional(),
  sezioni: schemaSezioniDocumento,
});
export type DatiModelloDocumento = z.input<typeof schemaDatiModelloDocumento>;
export const schemaModificaModelloDocumento = schemaDatiModelloDocumento
  .partial()
  .extend({ attivo: z.boolean().optional() });
export type ModificaModelloDocumento = z.input<typeof schemaModificaModelloDocumento>;

export const schemaModelloDocumento = z
  .object({
    /** Uuid per i modelli dell'azienda, codice per quelli della piattaforma. */
    id: z.string(),
    origine: z.enum(['piattaforma', 'azienda']),
    /** Codice del modello della piattaforma da cui è stato copiato. */
    daModello: z.string().nullable(),
    titolo: z.string(),
    descrizione: z.string().nullable(),
    categoriaId: z.uuid().nullable(),
    /** Solo piattaforma: categoria proposta alla copia. */
    categoriaSuggerita: z.string().nullable(),
    sezioni: z.array(schemaSezioneDocumento),
    attivo: z.boolean(),
  })
  .meta({ id: 'ModelloDocumento' });
export type ModelloDocumento = z.infer<typeof schemaModelloDocumento>;
export const schemaElencoModelliDocumento = z.object({ modelli: z.array(schemaModelloDocumento) });

interface ModelloPiattaforma {
  codice: string;
  titolo: string;
  descrizione: string;
  categoriaSuggerita: string;
  sezioni: SezioneDocumento[];
}

const campo = (
  id: string,
  etichetta: string,
  tipo: TipoCampoDocumento,
  altro: Partial<CampoDocumento> = {},
): CampoDocumento => ({ id, etichetta, tipo, obbligatorio: false, ...altro });

/**
 * ESEMPIO – da definire dal consulente HACCP (Q-115): modelli solo strutturali, con campi vuoti
 * da compilare; nessun valore, limite, frequenza o tempo di conservazione.
 */
export const MODELLI_DOCUMENTO_PIATTAFORMA: readonly ModelloPiattaforma[] = [
  {
    codice: 'scheda-tecnica-prodotto',
    titolo: 'Scheda tecnica di prodotto (esempio)',
    descrizione:
      'Struttura di esempio da completare e far validare dal consulente: i contenuti dipendono dal prodotto e dalla normativa applicabile.',
    categoriaSuggerita: 'Schede tecniche',
    sezioni: [
      {
        titolo: 'Identificazione del prodotto',
        testo: null,
        campi: [
          campo('denominazione', 'Denominazione', 'testo', { obbligatorio: true }),
          campo('codice', 'Codice interno', 'testo'),
          campo('produttore', 'Produttore o fornitore', 'testo'),
        ],
      },
      {
        titolo: 'Composizione',
        testo: null,
        campi: [
          campo('ingredienti', 'Ingredienti', 'testo_lungo'),
          campo('allergeni', 'Allergeni presenti', 'testo_lungo'),
        ],
      },
      {
        titolo: 'Conservazione e uso',
        testo: null,
        campi: [
          campo('conservazione', 'Modalità di conservazione', 'testo_lungo'),
          campo('durata', 'Durata (indicata dal produttore o dal consulente)', 'testo'),
          campo('uso', 'Modalità d’uso', 'testo_lungo'),
        ],
      },
      {
        titolo: 'Confezionamento',
        testo: null,
        campi: [
          campo('imballo', 'Tipo di imballo', 'testo'),
          campo('quantita', 'Quantità per confezione', 'testo'),
        ],
      },
      {
        titolo: 'Redazione',
        testo: null,
        campi: [
          campo('redatta_da', 'Redatta da', 'testo'),
          campo('data', 'Data', 'data'),
          campo('note', 'Note', 'testo_lungo'),
        ],
      },
    ],
  },
  {
    codice: 'procedura-operativa',
    titolo: 'Procedura operativa (esempio)',
    descrizione:
      'Struttura di esempio per una procedura scritta: scopo, responsabilità, descrizione delle attività e registrazioni collegate.',
    categoriaSuggerita: 'Procedure',
    sezioni: [
      {
        titolo: 'Scopo e campo di applicazione',
        testo: null,
        campi: [
          campo('scopo', 'Scopo', 'testo_lungo', { obbligatorio: true }),
          campo('applicazione', 'Campo di applicazione', 'testo_lungo'),
        ],
      },
      {
        titolo: 'Responsabilità',
        testo: null,
        campi: [
          campo('responsabili', 'Chi fa che cosa', 'tabella', { colonne: ['Ruolo', 'Compito'] }),
        ],
      },
      {
        titolo: 'Descrizione delle attività',
        testo: null,
        campi: [campo('attivita', 'Attività', 'testo_lungo')],
      },
      {
        titolo: 'Registrazioni e revisione',
        testo: null,
        campi: [
          campo('registrazioni', 'Registrazioni collegate', 'testo_lungo'),
          campo('revisione', 'Revisione', 'testo'),
          campo('data', 'Data di emissione', 'data'),
          campo('approvata_da', 'Approvata da', 'testo'),
        ],
      },
    ],
  },
  {
    codice: 'scheda-detergente',
    titolo: 'Scheda prodotto per pulizia e sanificazione (esempio)',
    descrizione:
      'Struttura di esempio: dosi, tempi di contatto e modalità vanno ripresi dalla scheda del produttore.',
    categoriaSuggerita: 'Schede tecniche',
    sezioni: [
      {
        titolo: 'Prodotto',
        testo: null,
        campi: [
          campo('nome', 'Nome commerciale', 'testo', { obbligatorio: true }),
          campo('produttore', 'Produttore', 'testo'),
          campo('tipo', 'Tipo di prodotto', 'scelta', {
            opzioni: ['Detergente', 'Sanificante', 'Detergente e sanificante'],
          }),
        ],
      },
      {
        titolo: 'Uso',
        testo: null,
        campi: [
          campo('superfici', 'Superfici e attrezzature', 'testo_lungo'),
          campo('diluizione', 'Diluizione (dalla scheda del produttore)', 'testo'),
          campo('contatto', 'Tempo di contatto (dalla scheda del produttore)', 'testo'),
          campo('risciacquo', 'Risciacquo necessario', 'si_no'),
          campo('dpi', 'Dispositivi di protezione', 'testo'),
          campo('sds', 'Scheda di sicurezza disponibile', 'si_no'),
        ],
      },
    ],
  },
  {
    codice: 'elenco-fornitori',
    titolo: 'Elenco dei fornitori (esempio)',
    descrizione: 'Struttura di esempio per l’elenco dei fornitori con i prodotti forniti.',
    categoriaSuggerita: 'Fornitori',
    sezioni: [
      {
        titolo: 'Fornitori',
        testo: null,
        campi: [
          campo('fornitori', 'Fornitori', 'tabella', {
            colonne: ['Ragione sociale', 'Prodotti', 'Contatti', 'Note'],
          }),
          campo('aggiornato_il', 'Aggiornato il', 'data'),
        ],
      },
    ],
  },
];

/** Modello della piattaforma nella forma pubblica. */
export function modelloPiattaforma(m: ModelloPiattaforma): ModelloDocumento {
  return {
    id: m.codice,
    origine: 'piattaforma',
    daModello: null,
    titolo: m.titolo,
    descrizione: m.descrizione,
    categoriaId: null,
    categoriaSuggerita: m.categoriaSuggerita,
    sezioni: m.sezioni,
    attivo: true,
  };
}
