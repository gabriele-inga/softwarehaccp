/**
 * F-106: durata di conservazione dei dati per categoria, decisa dall'azienda
 * (docs/ricerche/F-106-conservazione-dati.md). Nessuna norma generale fissa le durate dei
 * registri HACCP (Reg. CE 852/2004, art. 5: «periodo adeguato»): **nessun default**, durata
 * vuota = conservazione illimitata. La durata non cancella nulla: alimenta solo il report
 * «oltre il periodo di conservazione».
 */
import { z } from 'zod';

/** Categorie di dati con una durata configurabile (ordine della pagina). */
export const CATEGORIE_CONSERVAZIONE = [
  'registrazioni',
  'non_conformita',
  'piano',
  'tracciabilita',
  'documenti',
  'formazione',
  'audit',
] as const;
export type CategoriaConservazione = (typeof CATEGORIE_CONSERVAZIONE)[number];

/** Durata massima accettata (100 anni): oltre si lascia vuoto (illimitato). */
export const MESI_MASSIMI_CONSERVAZIONE = 1200;

const mesi = z
  .number({ error: 'Numero di mesi non valido' })
  .int({ error: 'Numero di mesi non valido' })
  .min(1, { error: 'Almeno 1 mese' })
  .max(MESI_MASSIMI_CONSERVAZIONE, {
    error: `Al massimo ${String(MESI_MASSIMI_CONSERVAZIONE)} mesi`,
  })
  .nullable();

export const schemaModificaConservazione = z.object({
  regole: z
    .array(z.object({ categoria: z.enum(CATEGORIE_CONSERVAZIONE), mesi }))
    .min(1)
    .max(CATEGORIE_CONSERVAZIONE.length)
    .refine((r) => new Set(r.map((x) => x.categoria)).size === r.length, {
      error: 'Categoria ripetuta',
    }),
});
export type ModificaConservazione = z.infer<typeof schemaModificaConservazione>;

export const schemaVoceConservazione = z.object({
  categoria: z.enum(CATEGORIE_CONSERVAZIONE),
  /** Durata in mesi; `null` = illimitata. */
  mesi: z.number().int().nullable(),
  aggiornatoIl: z.string().nullable(),
  /** Data prima della quale i dati sono oltre il periodo; `null` con durata illimitata. */
  limite: z.iso.date().nullable(),
  /** Quanti dati della categoria sono oltre il periodo (`null` con durata illimitata). */
  oltre: z.number().int().nullable(),
  /** Data del dato più vecchio della categoria (`null` se non ce ne sono). */
  piuVecchio: z.iso.date().nullable(),
});
export type VoceConservazione = z.infer<typeof schemaVoceConservazione>;

export const schemaConservazione = z.object({
  voci: z.array(schemaVoceConservazione),
  /** Giorno di riferimento del report (oggi, fuso Europe/Rome). */
  calcolatoIl: z.iso.date(),
});
export type Conservazione = z.infer<typeof schemaConservazione>;

/**
 * Data limite (`YYYY-MM-DD`) di una durata in mesi contata all'indietro da `oggi`: i dati
 * con data **precedente** sono oltre il periodo. Fine mese: 31 marzo − 1 mese = 28/29 febbraio.
 */
export function limiteConservazione(oggi: string, mesiDurata: number): string {
  const [a, m, g] = oggi.split('-').map(Number) as [number, number, number];
  const totale = a * 12 + (m - 1) - mesiDurata;
  const anno = Math.floor(totale / 12);
  const mese = (totale % 12) + 1;
  const ultimo = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  const giorno = Math.min(g, ultimo);
  return `${String(anno).padStart(4, '0')}-${String(mese).padStart(2, '0')}-${String(giorno).padStart(2, '0')}`;
}

/**
 * L'audit log documenta le modifiche ai registri: se ha una durata non può essere più corta
 * di quella di nessun'altra categoria, né limitata se un'altra è illimitata
 * (docs/ricerche/F-106, "Audit log"). Restituisce le categorie che lo impediscono.
 */
export function categoriePiuLungheDellAudit(
  regole: readonly { categoria: CategoriaConservazione; mesi: number | null }[],
): CategoriaConservazione[] {
  const durata = new Map(regole.map((r) => [r.categoria, r.mesi]));
  const audit = durata.get('audit') ?? null;
  if (audit === null) return [];
  return CATEGORIE_CONSERVAZIONE.filter((c) => {
    if (c === 'audit') return false;
    const d = durata.get(c) ?? null;
    return d === null || d > audit;
  });
}
