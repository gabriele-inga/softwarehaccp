/**
 * Revisioni del piano (F-064): snapshot del contenuto di una versione (congelato e firmato
 * all'approvazione) e confronto tra due versioni. Nello snapshot le relazioni usano nomi e
 * codici, non id, così due versioni copiate l'una dall'altra si confrontano voce per voce.
 */
import { z } from 'zod';
import { schemaPosizione } from './diagramma.js';
import { jsonCanonico } from './firme.js';
import { schemaDatiManuale } from './manuale-autocontrollo.js';

/**
 * F-330: schede dei prodotti finiti nel piano (descrizione del prodotto e uso previsto, passi
 * preliminari dell'HACCP). Stessa forma del capitolo «Descrizione dei prodotti» del manuale
 * (F-324): composte da `prodottiDelManuale`, congelate nello snapshot all'approvazione.
 */
export const schemaProdottiPiano = schemaDatiManuale.shape.prodotti;
export type ProdottoPiano = z.infer<typeof schemaProdottiPiano>[number];

export const schemaSnapshotPiano = z.object({
  pianoId: z.uuid(),
  titolo: z.string(),
  sedeId: z.uuid().nullable(),
  numero: z.number().int(),
  sezioni: z.array(
    z.object({
      chiave: z.string(),
      titolo: z.string(),
      contenuto: z.string(),
      riferimenti: z.array(z.string()),
    }),
  ),
  fasi: z.array(
    z.object({
      codice: z.string().nullable(),
      nome: z.string(),
      descrizione: z.string().nullable(),
      precedenti: z.array(z.string()),
      /** F-096: posizione nel diagramma (assente negli snapshot precedenti). */
      posizione: schemaPosizione.nullable().optional(),
    }),
  ),
  pericoli: z.array(
    z.object({
      fase: z.string(),
      categoria: z.string(),
      descrizione: z.string(),
      valutazione: z.record(z.string(), z.number()),
      significativo: z.boolean(),
      misureControllo: z.string().nullable(),
    }),
  ),
  puntiCritici: z.array(
    z.object({
      codice: z.string(),
      tipo: z.string(),
      fase: z.string(),
      pericolo: z.string().nullable(),
      limitiCritici: z.string().nullable(),
      monitoraggio: z.string().nullable(),
      azioniCorrettive: z.string().nullable(),
      verifiche: z.string().nullable(),
      responsabile: z.string().nullable(),
    }),
  ),
  diagrammaFileId: z.uuid().nullable(),
  /** F-330: schede dei prodotti finiti (assenti negli snapshot precedenti). */
  prodotti: schemaProdottiPiano.optional(),
});
export type SnapshotPiano = z.infer<typeof schemaSnapshotPiano>;

/** F-330: prodotti di una versione (`null` = versione congelata prima che il piano li includesse). */
export const schemaProdottiVersionePiano = z
  .object({ congelati: z.boolean(), prodotti: schemaProdottiPiano.nullable() })
  .meta({ id: 'ProdottiVersionePiano' });
export type ProdottiVersionePiano = z.infer<typeof schemaProdottiVersionePiano>;

const schemaDifferenze = z.object({
  aggiunte: z.array(z.string()),
  modificate: z.array(z.string()),
  rimosse: z.array(z.string()),
});
export const schemaConfrontoPiano = z
  .object({
    da: z.object({ id: z.uuid(), numero: z.number().int() }),
    a: z.object({ id: z.uuid(), numero: z.number().int() }),
    sezioni: schemaDifferenze,
    fasi: schemaDifferenze,
    pericoli: schemaDifferenze,
    puntiCritici: schemaDifferenze,
    prodotti: schemaDifferenze,
  })
  .meta({ id: 'ConfrontoPiano' });
export type ConfrontoPiano = z.infer<typeof schemaConfrontoPiano>;
export type Differenze = z.infer<typeof schemaDifferenze>;

/** Voci aggiunte, modificate e rimosse tra due elenchi, per chiave; etichette leggibili. */
function differenze<T>(
  prima: readonly T[],
  dopo: readonly T[],
  chiave: (x: T) => string,
  etichetta: (x: T) => string,
): Differenze {
  const mappa = (l: readonly T[]) => new Map(l.map((x) => [chiave(x), x]));
  const [a, b] = [mappa(prima), mappa(dopo)];
  return {
    aggiunte: [...b].filter(([k]) => !a.has(k)).map(([, x]) => etichetta(x)),
    modificate: [...b]
      .filter(([k, x]) => a.has(k) && jsonCanonico(a.get(k)) !== jsonCanonico(x))
      .map(([, x]) => etichetta(x)),
    rimosse: [...a].filter(([k]) => !b.has(k)).map(([, x]) => etichetta(x)),
  };
}

const senzaPosizione = (f: SnapshotPiano['fasi'][number]) => ({
  codice: f.codice,
  nome: f.nome,
  descrizione: f.descrizione,
  precedenti: f.precedenti,
});

const senzaData = (p: ProdottoPiano) => ({ ...p, aggiornatoIl: null });

export function confrontaSnapshot(
  a: SnapshotPiano,
  b: SnapshotPiano,
): Omit<ConfrontoPiano, 'da' | 'a'> {
  return {
    sezioni: differenze(
      a.sezioni,
      b.sezioni,
      (s) => s.chiave,
      (s) => s.titolo,
    ),
    // F-096: spostare una fase nel diagramma non è una modifica del contenuto.
    fasi: differenze(
      a.fasi.map(senzaPosizione),
      b.fasi.map(senzaPosizione),
      (f) => f.nome,
      (f) => f.nome,
    ),
    pericoli: differenze(
      a.pericoli,
      b.pericoli,
      (p) => `${p.fase}\u0000${p.descrizione}`,
      (p) => `${p.fase}: ${p.descrizione}`,
    ),
    puntiCritici: differenze(
      a.puntiCritici,
      b.puntiCritici,
      (c) => c.codice,
      (c) => c.codice,
    ),
    // F-330: gli snapshot precedenti non hanno i prodotti; la data della scheda non è contenuto.
    prodotti: differenze(
      (a.prodotti ?? []).map(senzaData),
      (b.prodotti ?? []).map(senzaData),
      (p) => p.nome,
      (p) => p.nome,
    ),
  };
}

export const schemaVoceVersionePiano = z
  .object({
    id: z.uuid(),
    numero: z.number().int(),
    stato: z.enum(['bozza', 'in_approvazione', 'approvata', 'superata', 'rifiutata']),
    noteRevisione: z.string().nullable(),
    notaRifiuto: z.string().nullable(),
    inviataIl: z.iso.datetime({ offset: true }).nullable(),
    approvataIl: z.iso.datetime({ offset: true }).nullable(),
    approvataDa: z.string().nullable(),
    hashSnapshot: z.string().nullable(),
  })
  .meta({ id: 'VoceVersionePiano' });
export type VoceVersionePiano = z.infer<typeof schemaVoceVersionePiano>;
export const schemaVersioniPiano = z.object({ versioni: z.array(schemaVoceVersionePiano) });

export const schemaNuovaRevisione = z.object({
  note: z
    .string()
    .trim()
    .max(1000)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
});
export const schemaEsitoPiano = z
  .object({
    esito: z.enum(['approvata', 'rifiutata']),
    firmaId: z.uuid(),
    nota: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.esito !== 'rifiutata' || (v.nota ?? '') !== '', {
    error: 'Indica il motivo del rifiuto',
    path: ['nota'],
  });
export type EsitoPiano = z.input<typeof schemaEsitoPiano>;

/**
 * F-152: modifiche della configurazione che propongono di rivedere il piano, con le sezioni di
 * partenza da guardare (suggerimento, non obbligo).
 */
export const EVENTI_PROPOSTA = {
  punto_controllo: ['punti_critici', 'registrazioni'],
  attrezzatura: ['prerequisiti', 'processo'],
  modello_registro: ['registrazioni'],
  fornitore: ['prerequisiti', 'prodotti'],
  /** F-228: modifiche decise in un riesame periodico (le sezioni le indica la descrizione). */
  riesame: [],
} as const satisfies Record<string, readonly string[]>;
export type EventoProposta = keyof typeof EVENTI_PROPOSTA;

export const schemaProposta = z
  .object({
    id: z.uuid(),
    evento: z.enum(['punto_controllo', 'attrezzatura', 'modello_registro', 'fornitore', 'riesame']),
    entitaId: z.uuid(),
    descrizione: z.string(),
    sezioni: z.array(z.string()),
    creataIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'PropostaPiano' });
export type Proposta = z.infer<typeof schemaProposta>;
export const schemaElencoProposte = z.object({ proposte: z.array(schemaProposta) });
export const schemaPreparaRevisione = z.object({
  proposte: z.array(z.uuid()).min(1).max(100),
});
