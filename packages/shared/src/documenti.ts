/**
 * Archivio documenti (F-055…F-058). Categorie configurabili dall'azienda: preavviso di scadenza
 * e approvazione non hanno valori di default.
 */
import { z } from 'zod';

export const STATI_SCADENZA = ['nessuna', 'valido', 'in_scadenza', 'scaduto'] as const;
export type StatoScadenza = (typeof STATI_SCADENZA)[number];

const giorni = (data: string) => {
  const [a, m, g] = data.split('-').map(Number) as [number, number, number];
  return Date.UTC(a, m - 1, g) / 86_400_000;
};

/**
 * Stato della scadenza (date locali `YYYY-MM-DD`): valido fino al giorno di scadenza compreso;
 * "in scadenza" quando mancano al massimo `preavvisoGiorni` giorni (solo se il preavviso è
 * configurato); scaduto dal giorno dopo.
 */
export function statoScadenza(
  scadenza: string | null,
  preavvisoGiorni: number | null,
  oggi: string,
): StatoScadenza {
  if (!scadenza) return 'nessuna';
  const mancano = giorni(scadenza) - giorni(oggi);
  if (mancano < 0) return 'scaduto';
  if (preavvisoGiorni !== null && mancano <= preavvisoGiorni) return 'in_scadenza';
  return 'valido';
}

const testo = (max: number) => z.string().trim().max(max);

export const schemaCategoriaDocumento = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    richiedeApprovazione: z.boolean(),
    preavvisoScadenzaGiorni: z.number().int().nullable(),
    visibileDipendenti: z.boolean(),
    attiva: z.boolean(),
  })
  .meta({ id: 'CategoriaDocumento' });
export type CategoriaDocumento = z.infer<typeof schemaCategoriaDocumento>;

export const schemaDatiCategoria = z.object({
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  richiedeApprovazione: z.boolean().optional(),
  preavvisoScadenzaGiorni: z.number().int().min(1).max(365).nullable().optional(),
  visibileDipendenti: z.boolean().optional(),
  attiva: z.boolean().optional(),
});
export type DatiCategoria = z.input<typeof schemaDatiCategoria>;

export const schemaVersioneDocumento = z.object({
  id: z.uuid(),
  numero: z.number().int(),
  fileId: z.uuid(),
  nomeFile: z.string(),
  note: z.string().nullable(),
  caricataDa: z.object({ id: z.uuid(), nome: z.string() }),
  caricataIl: z.iso.datetime({ offset: true }),
  stato: z.enum(['bozza', 'approvata', 'rifiutata']),
  corrente: z.boolean(),
  /** F-058: chi ha approvato o rifiutato la bozza, quando, nota del rifiuto e firma. */
  approvataDa: z.object({ id: z.uuid(), nome: z.string() }).nullable(),
  approvataIl: z.iso.datetime({ offset: true }).nullable(),
  notaRifiuto: z.string().nullable(),
  firmaId: z.uuid().nullable(),
});
export type VersioneDocumento = z.infer<typeof schemaVersioneDocumento>;

/** F-058: approvazione o rifiuto di una bozza con la firma di chi decide. */
export const schemaEsitoVersione = z
  .object({
    esito: z.enum(['approvata', 'rifiutata']),
    firmaId: z.uuid(),
    /** Obbligatoria per il rifiuto. */
    nota: testo(1000).nullable().optional(),
  })
  .refine((v) => v.esito === 'approvata' || (v.nota ?? '').trim() !== '', {
    error: 'La nota è obbligatoria per il rifiuto',
    path: ['nota'],
  });
export type EsitoVersione = z.input<typeof schemaEsitoVersione>;

export const schemaDocumento = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid().nullable(),
    categoria: z.object({ id: z.uuid(), nome: z.string() }),
    titolo: z.string(),
    descrizione: z.string().nullable(),
    scadenza: z.iso.date().nullable(),
    statoScadenza: z.enum(STATI_SCADENZA),
    stato: z.enum(['attivo', 'archiviato']),
    versioneCorrente: schemaVersioneDocumento.nullable(),
    modificabile: z.boolean(),
    /** F-232: fornitore a cui si riferisce (scheda tecnica, dichiarazione allergeni…). */
    fornitore: z.object({ id: z.uuid(), nome: z.string() }).nullable().optional(),
  })
  .meta({ id: 'Documento' });
export type Documento = z.infer<typeof schemaDocumento>;

export const schemaDettaglioDocumento = z.object({
  documento: schemaDocumento,
  versioni: z.array(schemaVersioneDocumento),
  /** F-058: chi chiede può approvare o rifiutare le bozze (`documenti` con flag A). */
  approvabile: z.boolean(),
});

export const schemaNuovoDocumento = z.object({
  /** F-401: id deciso dal client: un invio ripetuto restituisce il documento già creato. */
  id: z.uuid().optional(),
  titolo: testo(200).min(1, { error: 'Campo obbligatorio' }),
  descrizione: testo(2000).nullable().optional(),
  categoriaId: z.uuid(),
  /** `null` = documento aziendale. */
  sedeId: z.uuid().nullable(),
  scadenza: z.iso.date().nullable().optional(),
  fileId: z.uuid(),
  note: testo(1000).nullable().optional(),
  /** F-232: documento di un fornitore dell'anagrafica. */
  fornitoreId: z.uuid().nullable().optional(),
});
export type NuovoDocumento = z.input<typeof schemaNuovoDocumento>;

/** F-056: nuova versione sullo stesso documento (eventualmente con la nuova scadenza). */
export const schemaNuovaVersioneDocumento = z.object({
  /** F-401: id deciso dal client: un invio ripetuto restituisce la versione già creata. */
  id: z.uuid().optional(),
  /**
   * F-401: ultima versione che chi salva ha visto (`null` = nessuna). Se intanto ne è nata
   * un'altra (es. da un'altra scheda) la nuova versione è rifiutata con 409.
   */
  dopoVersioneId: z.uuid().nullable().optional(),
  fileId: z.uuid(),
  note: testo(1000).nullable().optional(),
  /** Se presente aggiorna la scadenza del documento (`null` = nessuna scadenza). */
  scadenza: z.iso.date().nullable().optional(),
});
export type NuovaVersioneDocumento = z.input<typeof schemaNuovaVersioneDocumento>;

export const schemaModificaDocumento = z.object({
  titolo: testo(200).min(1).optional(),
  descrizione: testo(2000).nullable().optional(),
  categoriaId: z.uuid().optional(),
  scadenza: z.iso.date().nullable().optional(),
  stato: z.enum(['attivo', 'archiviato']).optional(),
});

export const schemaFiltriDocumenti = z.object({
  q: z.string().trim().max(100).optional(),
  categoria: z.uuid().optional(),
  /** `aziendali` oppure l'id di una sede (con i documenti aziendali). */
  sede: z.union([z.uuid(), z.literal('aziendali')]).optional(),
  scadenza: z.enum(STATI_SCADENZA).optional(),
  archiviati: z.stringbool().optional(),
  /** F-232: solo i documenti di un fornitore. */
  fornitore: z.uuid().optional(),
});
export type FiltriDocumenti = z.input<typeof schemaFiltriDocumenti>;

export const schemaElencoDocumenti = z.object({ documenti: z.array(schemaDocumento) });
export const schemaElencoCategorie = z.object({ categorie: z.array(schemaCategoriaDocumento) });

/** F-057: scadenze unificate (documenti; manutenzioni F-157; attestati di formazione F-059). */
/** F-221: `strumento` = prossima verifica di uno strumento di misura. */
/** F-228: `riesame` = prossimo riesame periodico di un piano HACCP (id = piano). */
/** F-222: `analisi` = prossimo campionamento di una voce del piano delle analisi. */
export const TIPI_SCADENZA = [
  'documento',
  'manutenzione',
  'formazione',
  'strumento',
  'riesame',
  'analisi',
] as const;
export const schemaScadenza = z.object({
  tipo: z.enum(TIPI_SCADENZA),
  /**
   * Documento, piano di manutenzione, attestato, strumento di misura (F-221), piano (F-228) o
   * voce del piano di campionamento (F-222).
   */
  id: z.uuid(),
  /** F-157: per le manutenzioni, l'attrezzatura (per aprirne la scheda). */
  attrezzaturaId: z.uuid().nullable().optional(),
  /** F-059: per la formazione, l'addetto. */
  addettoId: z.uuid().nullable().optional(),
  titolo: z.string(),
  sedeId: z.uuid().nullable(),
  scadenza: z.iso.date(),
  /** `valido` solo nel calendario (F-097): gli avvisi riportano in scadenza e scaduti. */
  stato: z.enum(['valido', 'in_scadenza', 'scaduto']),
});
export type Scadenza = z.infer<typeof schemaScadenza>;
export const schemaElencoScadenze = z
  .object({ scadenze: z.array(schemaScadenza) })
  .meta({ id: 'Scadenze' });
export const schemaFiltriScadenze = z.object({
  /** Sede (con gli elementi aziendali); senza, tutte quelle dell'ambito. */
  sede: z.uuid().optional(),
});
