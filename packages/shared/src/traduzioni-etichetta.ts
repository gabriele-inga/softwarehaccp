/**
 * Etichette multilingua (F-311, corsia B): traduzioni a cura dell'operatore dei testi propri
 * dell'azienda (denominazione, conservazione, istruzioni, nomi di materie prime e semilavorati);
 * le diciture di legge vengono dalle versioni linguistiche ufficiali del Reg. (UE) 1169/2011
 * (`dati-normativi/diciture-etichetta.ts`). L'italiano resta il testo delle schede.
 * Fonte: docs/ricerche/F-311-etichette-multilingua.md
 */
import { z } from 'zod';

export const LINGUE_ETICHETTA = ['it', 'en', 'de', 'fr', 'es'] as const;
export type LinguaEtichetta = (typeof LINGUE_ETICHETTA)[number];
/** Lingue con traduzioni salvate (l'italiano è il testo base). */
export const LINGUE_TRADUZIONE = ['en', 'de', 'fr', 'es'] as const;
export type LinguaTraduzione = (typeof LINGUE_TRADUZIONE)[number];

const testo = (max: number) => z.string().trim().max(max).nullable();
/** Testi propri della ricetta; nome = denominazione in etichetta (o nome del semilavorato). */
export const schemaTestiRicettaTradotti = z.object({
  nome: testo(200),
  conservazione: testo(500),
  istruzioniUso: testo(500),
});
export type TestiRicettaTradotti = z.infer<typeof schemaTestiRicettaTradotti>;

const schemaVoceTraduzione = z.object({
  id: z.uuid(),
  tipo: z.enum(['materia', 'semilavorato']),
  /** Nome italiano (scheda), sola lettura. */
  nomeIt: z.string(),
  nome: z.string().nullable(),
});

export const schemaTraduzioniProdotto = z
  .object({
    lingua: z.enum(LINGUE_TRADUZIONE),
    /** Testi italiani di riferimento (dati dell'etichetta UE). */
    testiIt: schemaTestiRicettaTradotti,
    ricetta: schemaTestiRicettaTradotti,
    /** Materie prime e semilavorati dell'albero della ricetta, in ordine di visita. */
    voci: z.array(schemaVoceTraduzione),
  })
  .meta({ id: 'TraduzioniProdotto' });
export type TraduzioniProdotto = z.infer<typeof schemaTraduzioniProdotto>;

/** Limite tecnico delle voci salvate in una richiesta (non normativo). */
export const VOCI_TRADUZIONE_MAX = 500;
export const schemaSalvaTraduzioni = z.object({
  ricetta: schemaTestiRicettaTradotti,
  voci: z
    .array(
      z.object({
        id: z.uuid(),
        tipo: z.enum(['materia', 'semilavorato']),
        nome: testo(200),
      }),
    )
    .max(VOCI_TRADUZIONE_MAX),
});
export type SalvaTraduzioni = z.infer<typeof schemaSalvaTraduzioni>;

/** Traduzioni di una lingua per la composizione dell'etichetta. */
export interface TraduzioniEtichetta {
  lingua: LinguaTraduzione;
  ricette: ReadonlyMap<string, TestiRicettaTradotti>;
  materie: ReadonlyMap<string, string | null>;
}

/** Testo non vuoto o `null`. */
export const pieno = (s: string | null | undefined): string | null =>
  s && s.trim() !== '' ? s.trim() : null;

/**
 * Grafo con i nomi tradotti; dove manca la traduzione resta il nome italiano e l'id finisce in
 * `mancanti` (l'etichetta lo segnala solo per le voci che usa).
 */
export function traduciGrafo<R extends { nome: string }, M extends { nome: string }>(
  ricette: ReadonlyMap<string, R>,
  materie: ReadonlyMap<string, M>,
  t: TraduzioniEtichetta,
): { ricette: Map<string, R>; materie: Map<string, M>; mancanti: Set<string> } {
  const mancanti = new Set<string>();
  const r = new Map<string, R>();
  for (const [id, x] of ricette) {
    const nome = pieno(t.ricette.get(id)?.nome);
    if (!nome) mancanti.add(id);
    r.set(id, { ...x, nome: nome ?? x.nome });
  }
  const m = new Map<string, M>();
  for (const [id, x] of materie) {
    const nome = pieno(t.materie.get(id));
    if (!nome) mancanti.add(id);
    m.set(id, { ...x, nome: nome ?? x.nome });
  }
  return { ricette: r, materie: m, mancanti };
}

/** Righe salvate (forma del DB) → traduzioni per la composizione. */
export function traduzioniDaRighe(
  lingua: LinguaTraduzione,
  righe: readonly {
    ricettaId: string | null;
    materiaPrimaId: string | null;
    nome: string | null;
    conservazione: string | null;
    istruzioniUso: string | null;
  }[],
): TraduzioniEtichetta {
  const ricette = new Map<string, TestiRicettaTradotti>();
  const materie = new Map<string, string | null>();
  for (const r of righe) {
    if (r.ricettaId)
      ricette.set(r.ricettaId, {
        nome: r.nome,
        conservazione: r.conservazione,
        istruzioniUso: r.istruzioniUso,
      });
    else if (r.materiaPrimaId) materie.set(r.materiaPrimaId, r.nome);
  }
  return { lingua, ricette, materie };
}
