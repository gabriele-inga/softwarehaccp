/**
 * F-226: planimetria di un locale con attrezzature, punti di controllo, note e frecce di flusso
 * (materie prime, prodotti, rifiuti, sporco/pulito…). Riusa l'immagine della planimetria (F-042,
 * F-156) e i formati ammessi; nessun valore HACCP: è un disegno descrittivo dei locali.
 */
import { z } from 'zod';

/** Tipi di marcatore: un'attrezzatura (F-047), un punto di controllo (F-028) o una nota. */
export const TIPI_MARCATORE = ['attrezzatura', 'punto', 'nota'] as const;
export type TipoMarcatore = (typeof TIPI_MARCATORE)[number];

/**
 * Tipi di flusso proposti per le frecce (categorie descrittive, non obblighi normativi): ognuno
 * ha un colore nell'interfaccia e nel PDF; "altro" con un'etichetta libera.
 */
export const TIPI_FLUSSO = [
  'materie_prime',
  'prodotti',
  'rifiuti',
  'sporco',
  'pulito',
  'personale',
  'altro',
] as const;
export type TipoFlusso = (typeof TIPI_FLUSSO)[number];

/** Colori dei flussi (schermo e PDF), scelti per distinguerli anche in stampa. */
export const COLORI_FLUSSO: Readonly<Record<TipoFlusso, string>> = {
  materie_prime: '#1d4ed8',
  prodotti: '#15803d',
  rifiuti: '#92400e',
  sporco: '#b91c1c',
  pulito: '#0e7490',
  personale: '#7c3aed',
  altro: '#374151',
};

/** Limiti tecnici del disegno (dimensione dei dati, non valori HACCP). */
export const MAX_MARCATORI_PLANIMETRIA = 200;
export const MAX_FLUSSI_PLANIMETRIA = 40;
export const MAX_PUNTI_FLUSSO = 20;
/** Proporzione (altezza/larghezza) del foglio quando non c'è un'immagine. */
export const PROPORZIONE_FOGLIO = 0.7;

const coordinata = z.number().min(0).max(1);
const idElemento = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const testo = (max: number) => z.string().trim().max(max);

export const schemaPuntoPlanimetria = z.object({ x: coordinata, y: coordinata });
export type PuntoPlanimetria = z.infer<typeof schemaPuntoPlanimetria>;

export const schemaMarcatore = z
  .object({
    /** Identificativo nel disegno (generato dall'interfaccia). */
    id: idElemento,
    tipo: z.enum(TIPI_MARCATORE),
    /** Attrezzatura o punto di controllo della stessa sede; `null` per le note. */
    riferimentoId: z.uuid().nullable(),
    /** Testo della nota; per attrezzature e punti si usa il nome dell'anagrafica. */
    etichetta: testo(120).nullable(),
    x: coordinata,
    y: coordinata,
  })
  .superRefine((m, ctx) => {
    if (m.tipo === 'nota' && !m.etichetta)
      ctx.addIssue({ code: 'custom', path: ['etichetta'], message: 'Scrivi il testo della nota' });
    if (m.tipo !== 'nota' && !m.riferimentoId)
      ctx.addIssue({ code: 'custom', path: ['riferimentoId'], message: 'Scegli l’elemento' });
  });
export type Marcatore = z.infer<typeof schemaMarcatore>;

export const schemaFlusso = z.object({
  id: idElemento,
  tipo: z.enum(TIPI_FLUSSO),
  etichetta: testo(120).nullable(),
  /** Percorso della freccia: dal primo punto (origine) all'ultimo (punta). */
  punti: z.array(schemaPuntoPlanimetria).min(2).max(MAX_PUNTI_FLUSSO),
});
export type Flusso = z.infer<typeof schemaFlusso>;

/** Il disegno salvato: marcatori e flussi con identificativi unici. */
export const schemaDisegnoPlanimetria = z
  .object({
    marcatori: z.array(schemaMarcatore).max(MAX_MARCATORI_PLANIMETRIA),
    flussi: z.array(schemaFlusso).max(MAX_FLUSSI_PLANIMETRIA),
  })
  .refine(
    (d) => {
      const ids = [...d.marcatori.map((m) => m.id), ...d.flussi.map((f) => f.id)];
      return new Set(ids).size === ids.length;
    },
    { error: 'Elementi con lo stesso identificativo' },
  );
export type DisegnoPlanimetria = z.infer<typeof schemaDisegnoPlanimetria>;

/** Salvataggio della planimetria di un locale (sostituisce tutto il disegno). */
export const schemaSalvaPlanimetria = z
  .object({
    /** Immagine già caricata per la sede (PNG, JPEG o WebP); `null`: foglio bianco. */
    fileId: z.uuid().nullable(),
    /** Altezza/larghezza dell'immagine (dall'interfaccia, letta all'apertura dell'immagine). */
    proporzione: z.number().min(0.1).max(10),
    marcatori: schemaDisegnoPlanimetria.shape.marcatori,
    flussi: schemaDisegnoPlanimetria.shape.flussi,
    note: testo(2000).nullable(),
  })
  .refine(
    (d) => schemaDisegnoPlanimetria.safeParse({ marcatori: d.marcatori, flussi: d.flussi }).success,
    { error: 'Elementi con lo stesso identificativo', path: ['marcatori'] },
  )
  .meta({ id: 'SalvaPlanimetria' });
export type SalvaPlanimetria = z.input<typeof schemaSalvaPlanimetria>;

/** Marcatore in lettura: etichetta risolta (nome attuale di attrezzatura o punto). */
export const schemaMarcatoreLettura = z.object({
  id: z.string(),
  tipo: z.enum(TIPI_MARCATORE),
  riferimentoId: z.uuid().nullable(),
  etichetta: z.string(),
  x: z.number(),
  y: z.number(),
  /** Attrezzatura disattivata o punto non più attivo (resta sulla pianta, segnalato). */
  inattivo: z.boolean(),
});
export type MarcatoreLettura = z.infer<typeof schemaMarcatoreLettura>;

export const schemaPlanimetriaLocale = z
  .object({
    id: z.uuid(),
    localeId: z.uuid(),
    locale: z.string(),
    fileId: z.uuid().nullable(),
    proporzione: z.number(),
    marcatori: z.array(schemaMarcatoreLettura),
    flussi: z.array(schemaFlusso),
    note: z.string().nullable(),
    aggiornatoIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'PlanimetriaLocale' });
export type PlanimetriaLocale = z.infer<typeof schemaPlanimetriaLocale>;

/** Planimetria con l'URL firmato dell'immagine (a scadenza breve), per l'app. */
export const schemaPlanimetriaLocaleConUrl = schemaPlanimetriaLocale
  .extend({ url: z.string().nullable() })
  .meta({ id: 'PlanimetriaLocaleConUrl' });
export type PlanimetriaLocaleConUrl = z.infer<typeof schemaPlanimetriaLocaleConUrl>;

export const schemaElencoPlanimetrie = z
  .object({
    /** Planimetrie dei locali della sede (solo i locali che ne hanno una), nell'ordine dei locali. */
    planimetrie: z.array(schemaPlanimetriaLocaleConUrl),
    /** Planimetria della sede degli infestanti (F-042), riusabile come immagine di un locale. */
    planimetriaSedeFileId: z.uuid().nullable(),
    /** Chi chiede può modificare (`config_registri` gestione). */
    puoModificare: z.boolean(),
  })
  .meta({ id: 'ElencoPlanimetrie' });
export type ElencoPlanimetrie = z.infer<typeof schemaElencoPlanimetrie>;

/** Punti di una freccia in coordinate del disegno (larghezza 1000, altezza 1000 × proporzione). */
export function coordinateFlusso(punti: readonly PuntoPlanimetria[], proporzione: number): string {
  const h = 1000 * proporzione;
  return punti.map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * h).toFixed(1)}`).join(' ');
}

/** Attrezzatura o punto della sede a cui un marcatore può riferirsi (nome attuale e stato). */
export interface ElementoPlanimetria {
  tipo: 'attrezzatura' | 'punto';
  nome: string;
  attivo: boolean;
}

/**
 * Planimetria salvata nella forma pubblica: il disegno è riletto in modo tollerante (elementi
 * non validi scartati), le etichette di attrezzature e punti sono i nomi attuali e i
 * riferimenti non più trovati nella sede si scartano. Usata da api e worker.
 */
export function planimetriaPubblica(
  r: {
    id: string;
    localeId: string;
    locale: string;
    fileId: string | null;
    proporzione: number;
    marcatori: unknown;
    flussi: unknown;
    note: string | null;
    aggiornatoIl: Date;
  },
  elementi: ReadonlyMap<string, ElementoPlanimetria>,
): PlanimetriaLocale {
  const elenco = (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : []);
  const marcatori = elenco(r.marcatori).flatMap((x): MarcatoreLettura[] => {
    const p = schemaMarcatore.safeParse(x);
    if (!p.success) return [];
    const m = p.data;
    if (m.tipo === 'nota')
      return [{ ...m, riferimentoId: null, etichetta: m.etichetta ?? '', inattivo: false }];
    const e = m.riferimentoId ? elementi.get(m.riferimentoId) : undefined;
    if (e?.tipo !== m.tipo) return [];
    return [{ ...m, etichetta: e.nome, inattivo: !e.attivo }];
  });
  const flussi = elenco(r.flussi).flatMap((x) => {
    const p = schemaFlusso.safeParse(x);
    return p.success ? [p.data] : [];
  });
  return {
    id: r.id,
    localeId: r.localeId,
    locale: r.locale,
    fileId: r.fileId,
    proporzione: r.proporzione,
    marcatori,
    flussi,
    note: r.note,
    aggiornatoIl: r.aggiornatoIl.toISOString(),
  };
}
