/**
 * F-106: conservazione dei dati per categoria (docs/ricerche/F-106-conservazione-dati.md).
 * Nessuna norma fissa una durata per registri, NC, documenti e tracciabilità: la durata la decide
 * l'azienda, vuota (= illimitata) di default. Serve al report dei dati "oltre il periodo": il
 * software non cancella nulla in automatico.
 */
import { z } from 'zod';

export * from './dati-normativi/esempi-conservazione.js';

/** Categorie di dati, con le tabelle e la data usata per il report. */
export const CATEGORIE_CONSERVAZIONE = [
  'registrazioni',
  'non_conformita',
  'tracciabilita',
  'documenti',
  'formazione',
  'audit',
] as const;
export type CategoriaConservazione = (typeof CATEGORIE_CONSERVAZIONE)[number];

/** Tabelle contate nel report per ogni categoria (in quest'ordine). */
export const TABELLE_CONSERVAZIONE: Record<CategoriaConservazione, readonly string[]> = {
  registrazioni: ['registrazione'],
  non_conformita: ['non_conformita'],
  tracciabilita: ['lotto', 'ddt', 'preparazione'],
  documenti: ['documento_versione'],
  formazione: ['attestato_formazione'],
  audit: ['audit_log'],
};

export const MAX_MESI_CONSERVAZIONE = 1200;

export const schemaRegolaConservazione = z.object({
  /** Mesi di conservazione; `null` = illimitata. */
  mesi: z.number().int().min(1).max(MAX_MESI_CONSERVAZIONE).nullable(),
});
export type DatiRegolaConservazione = z.input<typeof schemaRegolaConservazione>;

/**
 * Il registro delle attività documenta tutte le altre categorie: non può essere conservato meno
 * della più lunga (con una illimitata, deve esserlo anche lui). `null` se le regole vanno bene.
 */
export function erroreRegoleConservazione(
  regole: Partial<Record<CategoriaConservazione, number | null>>,
): 'AUDIT_TROPPO_BREVE' | null {
  const audit = regole.audit ?? null;
  if (audit === null) return null;
  for (const c of CATEGORIE_CONSERVAZIONE) {
    if (c === 'audit') continue;
    const mesi = regole[c] ?? null;
    if (mesi === null || mesi > audit) return 'AUDIT_TROPPO_BREVE';
  }
  return null;
}

/** Data limite: i dati con data di riferimento precedente sono "oltre il periodo". */
export function limiteConservazione(mesi: number, oggi: Date = new Date()): Date {
  const d = new Date(oggi);
  d.setUTCMonth(d.getUTCMonth() - mesi);
  return d;
}

export const schemaVoceConservazione = z.object({
  categoria: z.enum(CATEGORIE_CONSERVAZIONE),
  mesi: z.number().int().nullable(),
  aggiornataIl: z.iso.datetime({ offset: true }).nullable(),
  /** Data limite del periodo (ISO), `null` se la conservazione è illimitata. */
  limite: z.iso.datetime({ offset: true }).nullable(),
  /** Righe oltre il periodo per tabella; vuoto se illimitata. */
  oltre: z.array(z.object({ tabella: z.string(), righe: z.number().int() })),
});
export type VoceConservazione = z.infer<typeof schemaVoceConservazione>;

export const schemaConservazione = z
  .object({
    categorie: z.array(schemaVoceConservazione),
    /** Solo l'Amministratore cambia le durate. */
    puoModificare: z.boolean(),
  })
  .meta({ id: 'Conservazione' });
export type Conservazione = z.infer<typeof schemaConservazione>;
