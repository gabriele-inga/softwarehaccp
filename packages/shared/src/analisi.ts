/**
 * Analisi microbiologiche e di laboratorio (F-222): piano di campionamento della sede e registro
 * degli esiti. Ogni voce del piano indica la matrice (alimento, superficie/tampone, acqua,
 * ambiente), il prodotto o punto campionato, il **pericolo del piano HACCP** (F-062) che la
 * motiva e i parametri da ricercare, ciascuno con il proprio criterio. Criteri, frequenza e
 * preavviso li **configura l'azienda**: nessun valore predefinito (Reg. (CE) 2073/2005, art. 4:
 * la frequenza la stabilisce l'operatore nelle procedure HACCP; ricerca in
 * docs/ricerche/F-222-analisi-laboratorio.md). I criteri del Reg. 2073/2005 compaiono solo come
 * esempi con fonte (`analisi-esempi.ts`), mai attivi da soli.
 *
 * Gli esiti sono **neutri** ("soddisfacente", "accettabile", "non soddisfacente", "da valutare",
 * come l'allegato I, cap. 3 del regolamento): mai "conforme" o "a norma".
 */
import { z } from 'zod';
import { statoScadenza } from './documenti.js';
import { schemaFrequenzaManutenzione } from './manutenzioni.js';

/** Matrice campionata: alimento o prodotto, superficie (tampone), acqua, ambiente/aria. */
export const MATRICI_ANALISI = ['alimento', 'superficie', 'acqua', 'ambiente'] as const;
export type MatriceAnalisi = (typeof MATRICI_ANALISI)[number];

/** Esito di un parametro o di un campionamento. */
export const ESITI_ANALISI = [
  'soddisfacente',
  'accettabile',
  'non_soddisfacente',
  'da_valutare',
] as const;
export type EsitoAnalisi = (typeof ESITI_ANALISI)[number];

/** Esiti che si possono indicare a mano (dove il criterio manca o non basta). */
export const ESITI_MANUALI_ANALISI = ['soddisfacente', 'accettabile', 'non_soddisfacente'] as const;
export type EsitoManualeAnalisi = (typeof ESITI_MANUALI_ANALISI)[number];

/**
 * Stato della voce del piano: l'ultimo esito non soddisfacente o da valutare prevale sulla data;
 * poi il prossimo campionamento (scaduto, nel preavviso, in corso) o nessuno programmato.
 */
export const STATI_VOCE_ANALISI = [
  'non_soddisfacente',
  'da_valutare',
  'scaduto',
  'in_scadenza',
  'in_corso',
  'non_programmato',
] as const;
export type StatoVoceAnalisi = (typeof STATI_VOCE_ANALISI)[number];

/** Valore massimo di limiti e risultati: limite tecnico, non HACCP. */
const MASSIMO_VALORE = 1e12;
const valore = z.number().min(0).max(MASSIMO_VALORE);

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/**
 * Criterio di un parametro, configurato dall'azienda:
 * - `limite`: valore massimo `limite` (m) nell'unità indicata; con `limiteMassimo` (M) i valori
 *   tra m e M sono "accettabili" (piani a tre classi dell'all. I del Reg. 2073/2005);
 * - `assenza`: il microrganismo non deve essere rilevato (es. "in 25 g").
 */
export const schemaCriterioAnalisi = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('limite'),
    limite: valore,
    limiteMassimo: valore.nullable().optional(),
    unita: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(30),
  }),
  z.object({ tipo: z.literal('assenza'), quantita: facoltativo(40) }),
]);

/** Criterio salvato (risposte dell'api: senza trasformazioni). */
export const schemaCriterioAnalisiSalvato = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('limite'),
    limite: z.number(),
    limiteMassimo: z.number().nullable().optional(),
    unita: z.string(),
  }),
  z.object({ tipo: z.literal('assenza'), quantita: z.string().nullable().optional() }),
]);
export type CriterioAnalisi = z.infer<typeof schemaCriterioAnalisiSalvato>;

const criterioCoerente = (c: z.output<typeof schemaCriterioAnalisi> | null | undefined) =>
  !c || c.tipo !== 'limite' || c.limiteMassimo == null || c.limiteMassimo > c.limite;

export const schemaParametroAnalisi = z.object({
  id: z.uuid(),
  /** Microrganismo o analita (es. Listeria monocytogenes, conta batterica). */
  nome: z.string(),
  metodo: z.string().nullable(),
  /** Nessun criterio ⇒ l'esito si indica a mano. */
  criterio: schemaCriterioAnalisiSalvato.nullable(),
  /** Da dove viene il criterio (norma, linea guida, consulente). */
  fonte: z.string().nullable(),
});
export type ParametroAnalisi = z.infer<typeof schemaParametroAnalisi>;

export const schemaDatiParametroAnalisi = z
  .object({
    /** Assente per i parametri nuovi: l'id lo assegna il server. */
    id: z.uuid().optional(),
    nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
    metodo: facoltativo(120),
    criterio: schemaCriterioAnalisi.nullable().optional(),
    fonte: facoltativo(300),
  })
  .refine((p) => criterioCoerente(p.criterio), {
    error: 'Il limite massimo (M) deve essere maggiore del limite (m)',
    path: ['criterio'],
  });
export type DatiParametroAnalisi = z.input<typeof schemaDatiParametroAnalisi>;

export const MAX_PARAMETRI_ANALISI = 30;

const parametriUnici = (p: readonly { id?: string; nome: string }[]) => {
  const ids = p.flatMap((x) => (x.id ? [x.id] : []));
  return new Set(ids).size === ids.length;
};

export const schemaDatiVoceAnalisi = z.object({
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  matrice: z.enum(MATRICI_ANALISI),
  /** Prodotto, punto o area campionati. */
  oggetto: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
  /** Pericolo del piano HACCP (F-062) che motiva il campionamento: obbligatorio. */
  pericoloId: z.uuid(),
  motivazione: facoltativo(2000),
  parametri: z
    .array(schemaDatiParametroAnalisi)
    .min(1, { error: 'Indica almeno un parametro' })
    .max(MAX_PARAMETRI_ANALISI)
    .refine(parametriUnici, { error: 'Parametri ripetuti' }),
  laboratorio: facoltativo(200),
  /** Ogni quanto campionare: nessun default (lo decide l'azienda nel piano HACCP). */
  intervallo: schemaFrequenzaManutenzione.nullable().optional(),
  prossimoIl: z.iso.date().nullable().optional(),
  preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
});
export type DatiVoceAnalisi = z.input<typeof schemaDatiVoceAnalisi>;

export const schemaModificaVoceAnalisi = schemaDatiVoceAnalisi
  .partial()
  .extend({ attiva: z.boolean().optional() });
export type ModificaVoceAnalisi = z.input<typeof schemaModificaVoceAnalisi>;

export const schemaVoceAnalisi = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    nome: z.string(),
    matrice: z.enum(MATRICI_ANALISI),
    oggetto: z.string(),
    /** Vuoto se il pericolo non c'è più (eliminato dalla bozza del piano). */
    pericoloId: z.uuid().nullable(),
    /** Pericolo collegato com'era quando è stato scelto. */
    pericoloTesto: z.string(),
    /** Il pericolo è nella versione in uso del suo piano (altrimenti va ricollegato). */
    pericoloAttuale: z.boolean(),
    motivazione: z.string().nullable(),
    parametri: z.array(schemaParametroAnalisi),
    laboratorio: z.string().nullable(),
    intervallo: schemaFrequenzaManutenzione.nullable(),
    prossimoIl: z.iso.date().nullable(),
    preavvisoGiorni: z.number().int().nullable(),
    ultimoCampionamentoIl: z.iso.date().nullable(),
    ultimoEsito: z.enum(ESITI_ANALISI).nullable(),
    stato: z.enum(STATI_VOCE_ANALISI),
    attiva: z.boolean(),
  })
  .meta({ id: 'VoceAnalisi' });
export type VoceAnalisi = z.infer<typeof schemaVoceAnalisi>;

export const schemaElencoVociAnalisi = z.object({ voci: z.array(schemaVoceAnalisi) });

export const schemaDatiRisultatoAnalisi = z.object({
  parametroId: z.uuid(),
  /** Valore quantitativo del referto, nell'unità del criterio. */
  valore: valore.nullable().optional(),
  /** Il referto riporta "< valore" (sotto il limite di rilevabilità o quantificazione). */
  minoreDi: z.boolean().optional(),
  /** Per i criteri di assenza: microrganismo rilevato (sì/no). */
  rilevato: z.boolean().nullable().optional(),
  /** Risultato come scritto nel referto (facoltativo). */
  testo: facoltativo(120),
  /** Esito indicato a mano: usato solo se il server non può calcolarlo dal criterio. */
  esito: z.enum(ESITI_MANUALI_ANALISI).optional(),
});
export type DatiRisultatoAnalisi = z.input<typeof schemaDatiRisultatoAnalisi>;

const risultatiUnici = (r: readonly { parametroId: string }[]) =>
  new Set(r.map((x) => x.parametroId)).size === r.length;

export const schemaNuovoEsitoAnalisi = z
  .object({
    campionatoIl: z.iso.date(),
    laboratorio: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
    numeroReferto: facoltativo(80),
    refertoIl: z.iso.date().nullable().optional(),
    /** Referto di laboratorio: file (funzionalità registri) della stessa sede. */
    referti: z.array(z.uuid()).max(10).optional(),
    risultati: z
      .array(schemaDatiRisultatoAnalisi)
      .min(1, { error: 'Indica almeno un risultato' })
      .max(MAX_PARAMETRI_ANALISI)
      .refine(risultatiUnici, { error: 'Risultati ripetuti' }),
    note: facoltativo(2000),
    /** Solo con esito non soddisfacente: apre una non conformità collegata. */
    apriNc: z.boolean().optional(),
  })
  .refine((v) => !v.refertoIl || v.refertoIl >= v.campionatoIl, {
    error: 'Il referto non può essere precedente al campionamento',
    path: ['refertoIl'],
  });
export type NuovoEsitoAnalisi = z.input<typeof schemaNuovoEsitoAnalisi>;

export const schemaRisultatoAnalisi = z.object({
  parametroId: z.uuid(),
  nome: z.string(),
  /** Criterio in vigore al momento della registrazione. */
  criterio: schemaCriterioAnalisiSalvato.nullable(),
  valore: z.number().nullable(),
  minoreDi: z.boolean(),
  rilevato: z.boolean().nullable(),
  testo: z.string().nullable(),
  esito: z.enum(ESITI_ANALISI),
  /** Esito indicato a mano (non calcolato dal criterio). */
  manuale: z.boolean(),
});
export type RisultatoAnalisi = z.infer<typeof schemaRisultatoAnalisi>;

export const schemaEsitoAnalisi = z
  .object({
    id: z.uuid(),
    voceId: z.uuid(),
    campionatoIl: z.iso.date(),
    laboratorio: z.string(),
    numeroReferto: z.string().nullable(),
    refertoIl: z.iso.date().nullable(),
    referti: z.array(z.uuid()),
    risultati: z.array(schemaRisultatoAnalisi),
    esito: z.enum(ESITI_ANALISI),
    note: z.string().nullable(),
    ncId: z.uuid().nullable(),
    /** Quando la valutazione di un esito "da valutare" è stata completata. */
    valutatoIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'EsitoAnalisi' });
export type EsitoAnalisiRegistrato = z.infer<typeof schemaEsitoAnalisi>;

export const schemaSchedaVoceAnalisi = schemaVoceAnalisi
  .extend({ esiti: z.array(schemaEsitoAnalisi) })
  .meta({ id: 'SchedaVoceAnalisi' });
export type SchedaVoceAnalisi = z.infer<typeof schemaSchedaVoceAnalisi>;

/** Completa la valutazione dei parametri "da valutare" di un esito. */
export const schemaValutazioneEsitoAnalisi = z.object({
  risultati: z
    .array(z.object({ parametroId: z.uuid(), esito: z.enum(ESITI_MANUALI_ANALISI) }))
    .min(1)
    .max(MAX_PARAMETRI_ANALISI)
    .refine(risultatiUnici, { error: 'Risultati ripetuti' }),
  apriNc: z.boolean().optional(),
});
export type ValutazioneEsitoAnalisi = z.input<typeof schemaValutazioneEsitoAnalisi>;

/** Pericoli dei piani della sede (e aziendali) che si possono collegare a una voce. */
export const schemaPericoloCollegabile = z.object({
  id: z.uuid(),
  descrizione: z.string(),
  categoria: z.string(),
  fase: z.string(),
  piano: z.string(),
  aziendale: z.boolean(),
});
export type PericoloCollegabile = z.infer<typeof schemaPericoloCollegabile>;
export const schemaElencoPericoliCollegabili = z.object({
  pericoli: z.array(schemaPericoloCollegabile),
});

export const schemaParametriVoceAnalisi = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  voceId: z.uuid(),
});
export const schemaParametriEsitoAnalisi = schemaParametriVoceAnalisi.extend({ esitoId: z.uuid() });

/** Sezione della vista ispezione e del link per l'organo di controllo (F-148, F-172). */
export const schemaAnalisiIspezione = z.object({
  voce: z.string(),
  matrice: z.enum(MATRICI_ANALISI),
  oggetto: z.string(),
  campionatoIl: z.iso.date(),
  laboratorio: z.string(),
  numeroReferto: z.string().nullable(),
  esito: z.enum(ESITI_ANALISI),
  referti: z.array(z.uuid()),
});
export type AnalisiIspezione = z.infer<typeof schemaAnalisiIspezione>;

/** Arrotonda alla sesta cifra decimale (evita residui di virgola mobile). */
const arrotonda = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Esito di un parametro sul criterio configurato; `null` se non si può calcolare (nessun
 * criterio, valore mancante, "< valore" sopra il limite).
 */
export function valutaRisultatoAnalisi(
  criterio: CriterioAnalisi | null | undefined,
  r: { valore?: number | null; minoreDi?: boolean; rilevato?: boolean | null },
): EsitoManualeAnalisi | null {
  if (!criterio) return null;
  if (criterio.tipo === 'assenza') {
    if (r.rilevato == null) return null;
    return r.rilevato ? 'non_soddisfacente' : 'soddisfacente';
  }
  if (r.valore == null) return null;
  const v = arrotonda(r.valore);
  const m = arrotonda(criterio.limite);
  if (v <= m) return 'soddisfacente';
  // "< v" con v sopra il limite: il valore vero non si conosce, si valuta a mano.
  if (r.minoreDi) return null;
  if (criterio.limiteMassimo != null && v <= arrotonda(criterio.limiteMassimo)) {
    return 'accettabile';
  }
  return 'non_soddisfacente';
}

const GRAVITA: Record<EsitoAnalisi, number> = {
  soddisfacente: 0,
  accettabile: 1,
  da_valutare: 2,
  non_soddisfacente: 3,
};

/** Esito del campionamento: il peggiore dei parametri (non soddisfacente > da valutare > …). */
export function esitoComplessivoAnalisi(esiti: readonly EsitoAnalisi[]): EsitoAnalisi {
  return esiti.reduce<EsitoAnalisi>(
    (peggiore, e) => (GRAVITA[e] > GRAVITA[peggiore] ? e : peggiore),
    'soddisfacente',
  );
}

/** Stato della voce oggi (`oggi` AAAA-MM-GG, fuso dell'app). */
export function statoVoceAnalisi(
  v: { prossimoIl: string | null; preavvisoGiorni: number | null; ultimoEsito: string | null },
  oggi: string,
): StatoVoceAnalisi {
  if (v.ultimoEsito === 'non_soddisfacente') return 'non_soddisfacente';
  if (v.ultimoEsito === 'da_valutare') return 'da_valutare';
  const stato = statoScadenza(v.prossimoIl, v.preavvisoGiorni, oggi);
  if (stato === 'nessuna') return 'non_programmato';
  return stato === 'valido' ? 'in_corso' : stato;
}

/** La voce richiede attenzione (esito da gestire o campionamento scaduto). */
export const voceAnalisiDaGuardare = (s: StatoVoceAnalisi) =>
  s === 'non_soddisfacente' || s === 'da_valutare' || s === 'scaduto';
