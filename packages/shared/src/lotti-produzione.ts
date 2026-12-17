/**
 * Lotti di produzione con codice lotto da formato configurabile (F-204).
 *
 * Il formato del codice è scelto dall'azienda: nessun formato predefinito e nessun obbligo
 * normativo sulla sua struttura (il Reg. CE 178/2002 art. 18 chiede la rintracciabilità, la
 * Dir. 2011/91/UE che il lotto sia identificabile; la forma del codice la decide l'operatore).
 * Segnaposto disponibili in `SEGNAPOSTO_CODICE_LOTTO`; il resto del testo resta com'è.
 */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);

export const TIPI_FORMATO_CODICE_LOTTO = ['produzione', 'materia_prima'] as const;
export type TipoFormatoCodiceLotto = (typeof TIPI_FORMATO_CODICE_LOTTO)[number];

export const AZZERAMENTI_PROGRESSIVO = ['giorno', 'anno', 'mai'] as const;
export type AzzeramentoProgressivo = (typeof AZZERAMENTI_PROGRESSIVO)[number];

/** Segnaposto riconosciuti nel formato, tra graffe (`{N}`…`{NNNNNN}`: progressivo con zeri). */
export const SEGNAPOSTO_CODICE_LOTTO = [
  'AAAA',
  'AA',
  'MM',
  'GGG',
  'GG',
  'PROD',
  'N',
  'NN',
  'NNN',
  'NNNN',
  'NNNNN',
  'NNNNNN',
] as const;
export type SegnapostoCodiceLotto = (typeof SEGNAPOSTO_CODICE_LOTTO)[number];

const RE_SEGNAPOSTO = /\{([^{}]*)\}/g;
/** Caratteri ammessi fuori dai segnaposto (e nel codice finale). */
const RE_LETTERALE = /^[A-Za-z0-9._/-]*$/;
export const RE_CODICE_PRODOTTO = /^[A-Za-z0-9._-]{1,20}$/;
export const LUNGHEZZA_MASSIMA_CODICE_LOTTO = 60;

export type ErroreFormatoCodiceLotto =
  | 'vuoto'
  | 'troppo_lungo'
  | 'segnaposto_sconosciuto'
  | 'carattere_non_ammesso'
  | 'progressivo_assente'
  | 'progressivo_ripetuto'
  | 'manca_giorno'
  | 'manca_anno'
  | 'manca_prodotto';

export interface ConfigFormatoCodiceLotto {
  formato: string;
  azzeramento: AzzeramentoProgressivo;
  perProdotto: boolean;
}

function segnapostoDi(formato: string): string[] {
  return [...formato.matchAll(RE_SEGNAPOSTO)].map((m) => m[1] ?? '');
}

/**
 * Errori di un formato (vuoto se valido). Oltre alla sintassi, verifica che il codice contenga
 * gli elementi del periodo di azzeramento del progressivo: altrimenti due periodi diversi
 * genererebbero lo stesso codice.
 */
export function erroriFormatoCodiceLotto(c: ConfigFormatoCodiceLotto): ErroreFormatoCodiceLotto[] {
  const errori: ErroreFormatoCodiceLotto[] = [];
  const f = c.formato;
  if (f.trim() === '') return ['vuoto'];
  if (f.length > LUNGHEZZA_MASSIMA_CODICE_LOTTO) errori.push('troppo_lungo');
  const segnaposto = segnapostoDi(f);
  if (segnaposto.some((s) => !(SEGNAPOSTO_CODICE_LOTTO as readonly string[]).includes(s)))
    errori.push('segnaposto_sconosciuto');
  if (!RE_LETTERALE.test(f.replace(RE_SEGNAPOSTO, ''))) errori.push('carattere_non_ammesso');
  const progressivi = segnaposto.filter((s) => /^N{1,6}$/.test(s)).length;
  if (progressivi === 0) errori.push('progressivo_assente');
  if (progressivi > 1) errori.push('progressivo_ripetuto');
  const ha = (s: SegnapostoCodiceLotto) => segnaposto.includes(s);
  const anno = ha('AAAA') || ha('AA');
  if (c.azzeramento === 'giorno' && !(ha('GGG') || (ha('GG') && ha('MM'))))
    errori.push('manca_giorno');
  if (c.azzeramento !== 'mai' && !anno) errori.push('manca_anno');
  if (c.perProdotto && !ha('PROD')) errori.push('manca_prodotto');
  return errori;
}

const due = (n: number) => String(n).padStart(2, '0');

/** Giorno dell'anno (1–366) di una data `AAAA-MM-GG`, senza fusi orari. */
export function giornoDellAnno(data: string): number {
  const [a, m, g] = data.split('-').map(Number);
  const t = Date.UTC(a ?? 0, (m ?? 1) - 1, g ?? 1);
  return Math.round((t - Date.UTC(a ?? 0, 0, 1)) / 86_400_000) + 1;
}

/** Codice lotto dal formato (già valido), dalla data di produzione e dal progressivo. */
export function componiCodiceLotto(
  formato: string,
  v: { data: string; progressivo: number; codiceProdotto?: string | null },
): string {
  const [a = '', m = '', g = ''] = v.data.split('-');
  return formato.replace(RE_SEGNAPOSTO, (tutto, s: string) => {
    switch (s) {
      case 'AAAA':
        return a;
      case 'AA':
        return a.slice(-2);
      case 'MM':
        return m;
      case 'GG':
        return g;
      case 'GGG':
        return String(giornoDellAnno(v.data)).padStart(3, '0');
      case 'PROD':
        return v.codiceProdotto ?? '';
      default:
        return /^N{1,6}$/.test(s) ? String(v.progressivo).padStart(s.length, '0') : tutto;
    }
  });
}

/**
 * Chiave del contatore: periodo di azzeramento più, se richiesto, il prodotto (la ricetta per i
 * lotti di produzione, la materia prima per i lotti ricevuti, F-240).
 */
export function chiaveProgressivo(
  c: Pick<ConfigFormatoCodiceLotto, 'azzeramento' | 'perProdotto'>,
  data: string,
  prodottoId: string,
): string {
  const periodo =
    c.azzeramento === 'giorno' ? data : c.azzeramento === 'anno' ? data.slice(0, 4) : '';
  return c.perProdotto ? `${periodo}|${prodottoId}` : periodo;
}

export const formatoUsaProdotto = (formato: string) => segnapostoDi(formato).includes('PROD');

/** Data di scadenza (`AAAA-MM-GG`) a `giorni` dalla produzione. */
export function aggiungiGiorni(data: string, giorni: number): string {
  const [a, m, g] = data.split('-').map(Number);
  const d = new Date(Date.UTC(a ?? 0, (m ?? 1) - 1, (g ?? 1) + giorni));
  return `${String(d.getUTCFullYear())}-${due(d.getUTCMonth() + 1)}-${due(d.getUTCDate())}`;
}

// ── API ──

export const schemaDatiFormatoCodiceLotto = z
  .object({
    formato: testo(LUNGHEZZA_MASSIMA_CODICE_LOTTO).min(1, { error: 'Campo obbligatorio' }),
    azzeramento: z.enum(AZZERAMENTI_PROGRESSIVO),
    perProdotto: z.boolean().default(false),
  })
  .superRefine((v, ctx) => {
    for (const e of erroriFormatoCodiceLotto(v))
      ctx.addIssue({ code: 'custom', message: e, path: ['formato'] });
  });
export type DatiFormatoCodiceLotto = z.input<typeof schemaDatiFormatoCodiceLotto>;

export const schemaFormatoCodiceLotto = z
  .object({
    formato: z.string(),
    azzeramento: z.enum(AZZERAMENTI_PROGRESSIVO),
    perProdotto: z.boolean(),
    aggiornatoIl: z.iso.datetime(),
  })
  .meta({ id: 'FormatoCodiceLotto' });
export type FormatoCodiceLotto = z.infer<typeof schemaFormatoCodiceLotto>;

export const schemaCodiceProdottoLotto = z.object({
  ricettaId: z.uuid(),
  nome: z.string(),
  tipo: z.string(),
  codice: z.string().nullable(),
});
export type CodiceProdottoLotto = z.infer<typeof schemaCodiceProdottoLotto>;

export const schemaConfigCodiceLotto = z
  .object({
    formato: schemaFormatoCodiceLotto.nullable(),
    prodotti: z.array(schemaCodiceProdottoLotto),
  })
  .meta({ id: 'ConfigCodiceLotto' });
export type ConfigCodiceLotto = z.infer<typeof schemaConfigCodiceLotto>;

/** F-240: formato del codice lotto interno dei lotti ricevuti e codici delle materie prime. */
export const schemaCodiceMateriaLotto = z.object({
  materiaPrimaId: z.uuid(),
  nome: z.string(),
  codice: z.string().nullable(),
});
export type CodiceMateriaLotto = z.infer<typeof schemaCodiceMateriaLotto>;

export const schemaConfigCodiceLottoMateria = z
  .object({
    formato: schemaFormatoCodiceLotto.nullable(),
    materie: z.array(schemaCodiceMateriaLotto),
  })
  .meta({ id: 'ConfigCodiceLottoMateria' });
export type ConfigCodiceLottoMateria = z.infer<typeof schemaConfigCodiceLottoMateria>;

export const schemaDatiCodiceProdotto = z.object({
  codice: z
    .string()
    .trim()
    .regex(RE_CODICE_PRODOTTO, { error: 'Solo lettere, cifre, punto, trattino (max 20)' })
    .nullable(),
});

export const UNITA_LOTTO_PRODUZIONE = ['kg', 'g', 'l', 'ml', 'pz', 'cartoni'] as const;
export type UnitaLottoProduzione = (typeof UNITA_LOTTO_PRODUZIONE)[number];

export const STATI_LOTTO_PRODUZIONE = [
  'aperto',
  'rilasciato',
  'bloccato',
  'richiamato',
  'esaurito',
] as const;
export type StatoLottoProduzione = (typeof STATI_LOTTO_PRODUZIONE)[number];
/** Stati scelti alla creazione (richiamato ed esaurito arrivano dopo). */
export const STATI_INIZIALI_LOTTO = ['aperto', 'rilasciato', 'bloccato'] as const;

/** Stato mostrato: «esaurito» anche quando il residuo è finito. */
export function statoEffettivoLotto(
  stato: StatoLottoProduzione,
  residuo: number,
): StatoLottoProduzione {
  return (stato === 'aperto' || stato === 'rilasciato') && residuo <= 0 ? 'esaurito' : stato;
}

/** Un lotto si usa in un'altra produzione solo se aperto o rilasciato e con residuo. */
export const lottoUtilizzabile = (stato: StatoLottoProduzione, residuo: number) =>
  statoEffettivoLotto(stato, residuo) === 'aperto' ||
  statoEffettivoLotto(stato, residuo) === 'rilasciato';

/**
 * F-273: lotto da indicare in una produzione già registrata: anche uno segnato «esaurito» dopo,
 * se ha ancora un residuo. Bloccati e richiamati no.
 */
export const lottoConsumabileDopo = (stato: StatoLottoProduzione, residuo: number) =>
  residuo > 0 && stato !== 'bloccato' && stato !== 'richiamato';

const quantita = z.number().positive().max(1_000_000);

export const schemaConsumoLotto = z.union([
  z.object({ lottoId: z.uuid(), quantita }),
  z.object({ lottoProduzioneId: z.uuid(), quantita }),
]);
export type ConsumoLotto = z.input<typeof schemaConsumoLotto>;

/** F-273: lotti consumati aggiunti dopo a un lotto di produzione già registrato. */
export const schemaAggiuntaConsumi = z.object({
  consumi: z.array(schemaConsumoLotto).min(1).max(100),
});

export const schemaDatiLottoProduzione = z.object({
  ricettaId: z.uuid(),
  prodottoIl: z.iso.date(),
  quantita,
  unita: z.enum(UNITA_LOTTO_PRODUZIONE),
  /** Vuoto: generato dal formato dell'azienda. */
  codice: testo(LUNGHEZZA_MASSIMA_CODICE_LOTTO)
    .regex(/^[A-Za-z0-9._/-]+$/, { error: 'Solo lettere, cifre, punto, barra e trattino' })
    .nullable()
    .optional(),
  /** Vuota: dalla durata del prodotto (dati di etichetta), se indicata. */
  scadenza: z.iso.date().nullable().optional(),
  tipoScadenza: z.enum(['scadenza', 'tmc']).nullable().optional(),
  confezioni: z.number().int().positive().max(1_000_000).nullable().optional(),
  linea: testo(60).nullable().optional(),
  stato: z.enum(STATI_INIZIALI_LOTTO).default('aperto'),
  note: testo(500).nullable().optional(),
  consumi: z.array(schemaConsumoLotto).max(100).default([]),
});
export type DatiLottoProduzione = z.input<typeof schemaDatiLottoProduzione>;

export const schemaConsumoLottoProduzione = z.object({
  lottoId: z.uuid().nullable(),
  lottoProduzioneId: z.uuid().nullable(),
  codice: z.string(),
  /** Materia prima o prodotto del lotto consumato. */
  nome: z.string(),
  fornitore: z.string().nullable(),
  scadenza: z.iso.date().nullable(),
  quantita: z.number(),
  unita: z.string().nullable(),
});
export type ConsumoLottoProduzione = z.infer<typeof schemaConsumoLottoProduzione>;

export const schemaVoceLottoProduzione = z.object({
  id: z.uuid(),
  sedeId: z.uuid(),
  ricettaId: z.uuid(),
  prodotto: z.string(),
  codiceProdotto: z.string().nullable(),
  codice: z.string(),
  prodottoIl: z.iso.date(),
  scadenza: z.iso.date().nullable(),
  tipoScadenza: z.enum(['scadenza', 'tmc']).nullable(),
  quantita: z.number(),
  residuo: z.number(),
  unita: z.enum(UNITA_LOTTO_PRODUZIONE),
  confezioni: z.number().nullable(),
  linea: z.string().nullable(),
  stato: z.enum(STATI_LOTTO_PRODUZIONE),
  statoEffettivo: z.enum(STATI_LOTTO_PRODUZIONE),
  note: z.string().nullable(),
  operatore: z.string(),
  /** F-273: registrato senza lotti consumati, la tracciabilità a monte è da completare. */
  daCompletare: z.boolean(),
  /** Altri lotti di produzione che lo hanno consumato (impedisce l'eliminazione). */
  riusi: z.number(),
  /** F-205: spedizioni che contengono il lotto (impediscono l'eliminazione). */
  numeroSpedizioni: z.number(),
});
export type VoceLottoProduzione = z.infer<typeof schemaVoceLottoProduzione>;

/** F-205: spedizione di un lotto di produzione (a valle), nel dettaglio del lotto. */
export const schemaSpedizioneDelLotto = z.object({
  spedizioneId: z.uuid(),
  clienteId: z.uuid(),
  cliente: z.string(),
  citta: z.string().nullable(),
  speditaIl: z.iso.date(),
  documento: z.string().nullable(),
  quantita: z.number(),
});
export type SpedizioneDelLotto = z.infer<typeof schemaSpedizioneDelLotto>;

export const schemaLottoProduzione = schemaVoceLottoProduzione
  .extend({
    consumi: z.array(schemaConsumoLottoProduzione),
    spedizioni: z.array(schemaSpedizioneDelLotto),
    /**
     * F-207: costo effettivo in euro per unità del lotto (consumi × costo dei lotti consumati);
     * `null` se un costo manca, assente senza `anagrafica` in lettura.
     */
    costoEffettivo: z.number().nullable().optional(),
  })
  .meta({ id: 'LottoProduzione' });
export type LottoProduzione = z.infer<typeof schemaLottoProduzione>;

export const schemaElencoLottiProduzione = z.object({
  lotti: z.array(schemaVoceLottoProduzione),
});

/** F-273: oltre agli stati, l'elenco si restringe ai lotti senza lotti consumati. */
export const FILTRI_STATO_LOTTO = [...STATI_LOTTO_PRODUZIONE, 'da_completare'] as const;
export type FiltroStatoLotto = (typeof FILTRI_STATO_LOTTO)[number];

export const schemaFiltriLottiProduzione = z.object({
  stato: z.enum(FILTRI_STATO_LOTTO).optional(),
  cerca: z.string().trim().min(1).max(80).optional(),
});

/** F-273: `per` = lotto di produzione da completare; valgono i lotti che c'erano quel giorno. */
export const schemaFiltriLottiUtilizzabili = z.object({ per: z.uuid().optional() });

export const schemaLottiUtilizzabili = z.object({
  materiePrime: z.array(
    z.object({
      id: z.uuid(),
      materiaPrimaId: z.uuid(),
      materia: z.string(),
      codice: z.string(),
      scadenza: z.iso.date().nullable(),
      /** `null`: quantità ricevuta non indicata (nessun controllo del residuo). */
      residuo: z.number().nullable(),
      unita: z.string().nullable(),
    }),
  ),
  produzioni: z.array(
    z.object({
      id: z.uuid(),
      ricettaId: z.uuid(),
      prodotto: z.string(),
      codice: z.string(),
      scadenza: z.iso.date().nullable(),
      residuo: z.number(),
      unita: z.enum(UNITA_LOTTO_PRODUZIONE),
    }),
  ),
});
export type LottiUtilizzabili = z.infer<typeof schemaLottiUtilizzabili>;

export const schemaCambioStatoLotto = z.object({
  stato: z.enum(STATI_LOTTO_PRODUZIONE),
  nota: testo(500).nullable().optional(),
});
