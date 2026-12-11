/**
 * Firma elettronica semplice (F-035, Q-016): utente autenticato che conferma con la password,
 * orario, SHA-256 del JSON canonico del contenuto ed eventuale firma disegnata a schermo.
 * Mai "firma digitale" o "qualificata" nei testi.
 */
import { z } from 'zod';

export const AZIONI_FIRMA = ['approva', 'rifiuta', 'chiude', 'conferma'] as const;
export type AzioneFirma = (typeof AZIONI_FIRMA)[number];
/** F-228: anche il riesame periodico del piano (`conferma`); F-231: le procedure (`approva`). */
export const ENTITA_FIRMABILI = [
  'non_conformita',
  'documento_versione',
  'piano_versione',
  'riesame_piano',
  'procedura',
] as const;
export type EntitaFirmabile = (typeof ENTITA_FIRMABILI)[number];

/** JSON canonico: chiavi ordinate a ogni livello, nessuno spazio; `undefined` omesso. */
export function jsonCanonico(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v))
    return `[${v.map((x) => (x === undefined ? 'null' : jsonCanonico(x))).join(',')}]`;
  const voci = Object.entries(v as Record<string, unknown>)
    .filter(([, x]) => x !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${voci.map(([k, x]) => `${JSON.stringify(k)}:${jsonCanonico(x)}`).join(',')}}`;
}

export const schemaNuovaFirma = z.object({
  entitaTipo: z.enum(ENTITA_FIRMABILI),
  entitaId: z.uuid(),
  azione: z.enum(AZIONI_FIRMA),
  /** Ri-autenticazione: la password dell'utente. */
  password: z.string().min(1).max(200),
  /** Firma disegnata (PNG già caricato), facoltativa. */
  immagineFileId: z.uuid().nullable().optional(),
});
export type NuovaFirma = z.input<typeof schemaNuovaFirma>;

export const schemaFirma = z
  .object({
    id: z.uuid(),
    entitaTipo: z.enum(ENTITA_FIRMABILI),
    entitaId: z.uuid(),
    azione: z.enum(AZIONI_FIRMA),
    utente: z.object({ id: z.uuid(), nome: z.string() }),
    firmataIl: z.iso.datetime({ offset: true }),
    metodo: z.enum(['conferma_autenticata', 'grafometrica']),
    hashContenuto: z.string(),
    immagineFileId: z.uuid().nullable(),
  })
  .meta({ id: 'Firma' });
export type Firma = z.infer<typeof schemaFirma>;

export const schemaVerificaFirma = z.object({
  /** Il contenuto attuale ha lo stesso hash di quello firmato. */
  valida: z.boolean(),
  hashFirmato: z.string(),
  hashAttuale: z.string(),
});
