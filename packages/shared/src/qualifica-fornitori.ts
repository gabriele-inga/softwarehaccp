/**
 * Qualifica fornitori (F-232, sblocca F-101). Ricerca: docs/ricerche/F-232-qualifica-fornitori.md.
 *
 * La qualifica è uno **strumento di gestione facoltativo** dell'azienda, non un'attestazione: la
 * legge chiede di sapere chi ha fornito ogni alimento (Reg. CE 178/2002 art. 18) e di non
 * accettare materie prime contaminate (Reg. CE 852/2004 all. II cap. IX), non una procedura di
 * qualifica. Per questo:
 * - si attiva dall'azienda (spenta di default) e criteri, tipi di fornitore, soglia NC,
 *   intervallo di rivalutazione e preavviso restano **vuoti** finché non li decide l'azienda;
 * - ogni cambio di stato è una valutazione con motivazione obbligatoria (storico + audit);
 * - al ricevimento un fornitore sospeso o non qualificato dà un **avviso** (default) o, se
 *   configurato, un **blocco superabile con una motivazione**.
 * Mai diciture come "conforme", "certificato" o "a norma".
 */
import { z } from 'zod';
import { STATI_NC } from './nc.js';
import { schemaFrequenzaManutenzione, prossimaData } from './manutenzioni.js';
import { STATI_SCADENZA, type StatoScadenza } from './documenti.js';

export const STATI_QUALIFICA = [
  'da_valutare',
  'qualificato',
  'qualificato_con_riserva',
  'sospeso',
  'non_qualificato',
] as const;
export type StatoQualifica = (typeof STATI_QUALIFICA)[number];

/** Stati per cui il ricevimento avvisa (o blocca, se configurato). */
export const STATI_QUALIFICA_CRITICI: readonly StatoQualifica[] = ['sospeso', 'non_qualificato'];

export const TIPI_RISPOSTA_CRITERIO = ['si_no', 'punteggio', 'documento'] as const;
export type TipoRispostaCriterio = (typeof TIPI_RISPOSTA_CRITERIO)[number];

export const AZIONI_RICEVIMENTO = ['avviso', 'blocco'] as const;
export type AzioneRicevimento = (typeof AZIONI_RICEVIMENTO)[number];

/** Esito di un criterio "documento": calcolato dai documenti del fornitore. */
export const STATI_DOCUMENTO_RICHIESTO = [
  'presente',
  'in_scadenza',
  'scaduto',
  'mancante',
] as const;
export type StatoDocumentoRichiesto = (typeof STATI_DOCUMENTO_RICHIESTO)[number];

/** Limiti tecnici (non valori HACCP). */
export const MAX_CRITERI_QUALIFICA = 100;
export const MAX_TIPI_FORNITORE = 50;

const testo = (max: number) => z.string().trim().max(max);
const facoltativo = (max: number) =>
  testo(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();
const elencoTipi = z
  .array(testo(80).min(1))
  .max(MAX_TIPI_FORNITORE)
  .transform((v) => [...new Set(v)]);

// ── Configurazione ──

export const schemaConfigurazioneQualifica = z
  .object({
    attiva: z.boolean(),
    tipiFornitore: z.array(z.string()),
    conRiserva: z.boolean(),
    azioneRicevimento: z.enum(AZIONI_RICEVIMENTO),
    sogliaNcRiesame: z.number().int().nullable(),
    rivalutazioneIntervallo: schemaFrequenzaManutenzione.nullable(),
    preavvisoRivalutazioneGiorni: z.number().int().nullable(),
  })
  .meta({ id: 'ConfigurazioneQualificaFornitori' });
export type ConfigurazioneQualifica = z.infer<typeof schemaConfigurazioneQualifica>;

/** Senza configurazione: qualifica spenta, nessun valore predefinito. */
export const CONFIGURAZIONE_QUALIFICA_VUOTA: ConfigurazioneQualifica = {
  attiva: false,
  tipiFornitore: [],
  conRiserva: true,
  azioneRicevimento: 'avviso',
  sogliaNcRiesame: null,
  rivalutazioneIntervallo: null,
  preavvisoRivalutazioneGiorni: null,
};

export const schemaDatiConfigurazioneQualifica = z.object({
  attiva: z.boolean().optional(),
  tipiFornitore: elencoTipi.optional(),
  conRiserva: z.boolean().optional(),
  azioneRicevimento: z.enum(AZIONI_RICEVIMENTO).optional(),
  sogliaNcRiesame: z.number().int().min(1).max(1000).nullable().optional(),
  rivalutazioneIntervallo: schemaFrequenzaManutenzione.nullable().optional(),
  preavvisoRivalutazioneGiorni: z.number().int().min(1).max(365).nullable().optional(),
});
export type DatiConfigurazioneQualifica = z.input<typeof schemaDatiConfigurazioneQualifica>;

// ── Criteri ──

export const schemaCriterioQualifica = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    descrizione: z.string().nullable(),
    tipoRisposta: z.enum(TIPI_RISPOSTA_CRITERIO),
    punteggioMax: z.number().int().nullable(),
    categoriaDocumento: z.object({ id: z.uuid(), nome: z.string() }).nullable(),
    obbligatorio: z.boolean(),
    tipiFornitore: z.array(z.string()),
    fonte: z.string().nullable(),
    esempio: z.boolean(),
    attivo: z.boolean(),
    ordine: z.number().int(),
  })
  .meta({ id: 'CriterioQualifica' });
export type CriterioQualifica = z.infer<typeof schemaCriterioQualifica>;

const campiCriterio = {
  nome: testo(200).min(1, { error: 'Campo obbligatorio' }),
  descrizione: facoltativo(2000),
  tipoRisposta: z.enum(TIPI_RISPOSTA_CRITERIO),
  /** Scala del punteggio (0…max): la decide l'azienda, nessun default. */
  punteggioMax: z.number().int().min(1).max(100).nullable().optional(),
  categoriaDocumentoId: z.uuid().nullable().optional(),
  obbligatorio: z.boolean().optional(),
  tipiFornitore: elencoTipi.optional(),
  fonte: facoltativo(500),
  attivo: z.boolean().optional(),
  ordine: z.number().int().min(0).max(10_000).optional(),
};

/** Problema di coerenza di un criterio (tipo di risposta e campi collegati), o `null`. */
export function problemaCriterio(c: {
  tipoRisposta: TipoRispostaCriterio;
  punteggioMax?: number | null | undefined;
  categoriaDocumentoId?: string | null | undefined;
}): 'punteggio_max' | 'categoria' | null {
  if ((c.tipoRisposta === 'punteggio') !== (c.punteggioMax != null)) return 'punteggio_max';
  if (c.tipoRisposta === 'documento' && !c.categoriaDocumentoId) return 'categoria';
  return null;
}

export const schemaDatiCriterio = z.object(campiCriterio).superRefine((v, ctx) => {
  const p = problemaCriterio(v);
  if (p === 'punteggio_max')
    ctx.addIssue({
      code: 'custom',
      path: ['punteggioMax'],
      message: 'Scala del punteggio obbligatoria solo per i criteri a punteggio',
    });
  if (p === 'categoria')
    ctx.addIssue({
      code: 'custom',
      path: ['categoriaDocumentoId'],
      message: 'Scegli la categoria del documento richiesto',
    });
});
export type DatiCriterio = z.input<typeof schemaDatiCriterio>;
/** Modifica: campi parziali, coerenza verificata dall'api sul risultato. */
export const schemaModificaCriterio = z.object(campiCriterio).partial();

export const schemaImpostazioniQualifica = z
  .object({
    configurazione: schemaConfigurazioneQualifica,
    criteri: z.array(schemaCriterioQualifica),
  })
  .meta({ id: 'ImpostazioniQualificaFornitori' });
export type ImpostazioniQualifica = z.infer<typeof schemaImpostazioniQualifica>;

/** Criteri attivi che valgono per un tipo di fornitore (senza tipi indicati: per tutti). */
export function criteriApplicabili<
  C extends { attivo: boolean; tipiFornitore: readonly string[]; ordine: number },
>(criteri: readonly C[], tipoFornitore: string | null): C[] {
  return criteri
    .filter(
      (c) =>
        c.attivo &&
        (c.tipiFornitore.length === 0 ||
          (tipoFornitore !== null && c.tipiFornitore.includes(tipoFornitore))),
    )
    .sort((a, b) => a.ordine - b.ordine);
}

/**
 * Stato del documento richiesto da un criterio, dai documenti attivi del fornitore nella
 * categoria: basta un documento valido (o senza scadenza); altrimenti il "migliore" tra in
 * scadenza e scaduto; nessun documento ⇒ mancante.
 */
export function statoDocumentoRichiesto(stati: readonly StatoScadenza[]): StatoDocumentoRichiesto {
  if (stati.some((s) => s === 'valido' || s === 'nessuna')) return 'presente';
  if (stati.includes('in_scadenza')) return 'in_scadenza';
  if (stati.includes('scaduto')) return 'scaduto';
  return 'mancante';
}

// ── Valutazioni ──

export const schemaValoreEsito = z.union([
  z.enum(['si', 'no', 'na']),
  z.number().int().min(0).max(100),
  z.enum(STATI_DOCUMENTO_RICHIESTO),
  z.null(),
]);
export type ValoreEsito = z.infer<typeof schemaValoreEsito>;

export const schemaEsitoCriterio = z.object({
  criterioId: z.uuid(),
  nome: z.string(),
  tipoRisposta: z.enum(TIPI_RISPOSTA_CRITERIO),
  punteggioMax: z.number().int().nullable(),
  obbligatorio: z.boolean(),
  valore: schemaValoreEsito,
  nota: z.string().nullable(),
});
export type EsitoCriterio = z.infer<typeof schemaEsitoCriterio>;

export const schemaNuovaValutazione = z.object({
  stato: z.enum(STATI_QUALIFICA),
  /** Motivazione obbligatoria a ogni cambio (e conferma) di stato. */
  motivazione: testo(2000).min(1, { error: 'Scrivi la motivazione' }),
  /** Risposte ai criteri si/no e a punteggio (quelli "documento" li calcola il server). */
  esiti: z
    .array(
      z.object({
        criterioId: z.uuid(),
        valore: z.union([z.enum(['si', 'no', 'na']), z.number().int().min(0).max(100), z.null()]),
        nota: facoltativo(500),
      }),
    )
    .max(MAX_CRITERI_QUALIFICA)
    .optional(),
  /** Data della prossima rivalutazione (vuota: dall'intervallo configurato, se c'è). */
  prossimaRivalutazioneIl: z.iso.date().nullable().optional(),
});
export type NuovaValutazione = z.input<typeof schemaNuovaValutazione>;

export const schemaValutazioneFornitore = z
  .object({
    id: z.uuid(),
    statoPrecedente: z.enum(STATI_QUALIFICA).nullable(),
    stato: z.enum(STATI_QUALIFICA),
    motivazione: z.string(),
    esiti: z.array(schemaEsitoCriterio),
    ncPeriodo: z.number().int().nullable(),
    prossimaRivalutazioneIl: z.iso.date().nullable(),
    valutatoDa: z.string().nullable(),
    valutatoIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'ValutazioneFornitore' });
export type ValutazioneFornitore = z.infer<typeof schemaValutazioneFornitore>;

/** Perché una valutazione non è ammessa, o `null`. */
export type ProblemaValutazione =
  | { codice: 'qualifica_spenta' }
  | { codice: 'con_riserva_disattivato' }
  | { codice: 'criterio_sconosciuto'; criterioId: string }
  | { codice: 'punteggio_fuori_scala'; criterioId: string }
  | { codice: 'tipo_risposta'; criterioId: string }
  | { codice: 'obbligatori_non_soddisfatti'; criteri: string[] };

/** Un esito obbligatorio è soddisfatto se ha una risposta positiva o "non applicabile". */
export function esitoSoddisfatto(e: Pick<EsitoCriterio, 'valore'>): boolean {
  if (e.valore === null) return false;
  if (typeof e.valore === 'number') return true;
  return (
    e.valore === 'si' || e.valore === 'na' || e.valore === 'presente' || e.valore === 'in_scadenza'
  );
}

/**
 * Regole delle transizioni (decise dall'azienda, nessuna imposta dalla norma):
 * - la qualifica deve essere attiva;
 * - lo stato "con riserva" solo se l'azienda lo usa;
 * - le risposte devono riferirsi ai criteri applicabili, con il tipo giusto e il punteggio
 *   nella scala del criterio;
 * - per "qualificato" tutti i criteri obbligatori devono essere soddisfatti (con riserva,
 *   sospeso, non qualificato e "in valutazione" si possono scegliere comunque, con la motivazione).
 */
export function verificaValutazione(d: {
  configurazione: Pick<ConfigurazioneQualifica, 'attiva' | 'conRiserva'>;
  stato: StatoQualifica;
  criteri: readonly Pick<
    CriterioQualifica,
    'id' | 'nome' | 'tipoRisposta' | 'punteggioMax' | 'obbligatorio'
  >[];
  esiti: readonly Pick<EsitoCriterio, 'criterioId' | 'valore'>[];
}): ProblemaValutazione | null {
  if (!d.configurazione.attiva) return { codice: 'qualifica_spenta' };
  if (d.stato === 'qualificato_con_riserva' && !d.configurazione.conRiserva)
    return { codice: 'con_riserva_disattivato' };
  const perId = new Map(d.criteri.map((c) => [c.id, c]));
  for (const e of d.esiti) {
    const c = perId.get(e.criterioId);
    if (!c) return { codice: 'criterio_sconosciuto', criterioId: e.criterioId };
    if (e.valore === null) continue;
    if (c.tipoRisposta === 'punteggio') {
      if (typeof e.valore !== 'number') return { codice: 'tipo_risposta', criterioId: c.id };
      if (e.valore > (c.punteggioMax ?? 0))
        return { codice: 'punteggio_fuori_scala', criterioId: c.id };
    } else if (c.tipoRisposta === 'si_no') {
      if (typeof e.valore === 'number' || !['si', 'no', 'na'].includes(e.valore))
        return { codice: 'tipo_risposta', criterioId: c.id };
    }
  }
  if (d.stato === 'qualificato') {
    const esito = new Map(d.esiti.map((e) => [e.criterioId, e]));
    const mancano = d.criteri
      .filter((c) => c.obbligatorio)
      .filter((c) => {
        const e = esito.get(c.id);
        return !e || !esitoSoddisfatto(e);
      })
      .map((c) => c.nome);
    if (mancano.length > 0) return { codice: 'obbligatori_non_soddisfatti', criteri: mancano };
  }
  return null;
}

/**
 * Prossima rivalutazione: quella indicata, altrimenti (solo per i fornitori qualificati, anche
 * con riserva) dall'intervallo configurato; senza intervallo nessuna data.
 */
export function prossimaRivalutazione(d: {
  oggi: string;
  stato: StatoQualifica;
  indicata: string | null | undefined;
  intervallo: ConfigurazioneQualifica['rivalutazioneIntervallo'];
}): string | null {
  if (d.indicata !== undefined) return d.indicata;
  if (!d.intervallo) return null;
  if (d.stato !== 'qualificato' && d.stato !== 'qualificato_con_riserva') return null;
  return prossimaData(d.oggi, d.intervallo);
}

/** Stato mostrato: nullo se la qualifica è spenta; "in valutazione" se mai valutato. */
export function statoQualificaPubblico(
  configurazione: Pick<ConfigurazioneQualifica, 'attiva'>,
  stato: string | null,
): StatoQualifica | null {
  if (!configurazione.attiva) return null;
  return (STATI_QUALIFICA as readonly string[]).includes(stato ?? '')
    ? (stato as StatoQualifica)
    : 'da_valutare';
}

/** Cosa fa il ricevimento con questo fornitore: nulla, un avviso o un blocco motivabile. */
export function azioneRicevimento(
  configurazione: Pick<ConfigurazioneQualifica, 'attiva' | 'azioneRicevimento'>,
  stato: StatoQualifica | null,
): AzioneRicevimento | null {
  if (!configurazione.attiva || stato === null) return null;
  return STATI_QUALIFICA_CRITICI.includes(stato) ? configurazione.azioneRicevimento : null;
}

/** Riesame da proporre (mai applicato in automatico): solo con una soglia configurata. */
export function riesameConsigliato(soglia: number | null, ncDallUltima: number): boolean {
  return soglia !== null && ncDallUltima >= soglia;
}

// ── Scheda del fornitore ──

export const schemaDocumentoRichiesto = z.object({
  criterioId: z.uuid(),
  nome: z.string(),
  obbligatorio: z.boolean(),
  categoria: z.object({ id: z.uuid(), nome: z.string() }),
  stato: z.enum(STATI_DOCUMENTO_RICHIESTO),
});
export type DocumentoRichiesto = z.infer<typeof schemaDocumentoRichiesto>;

export const schemaDocumentoFornitore = z.object({
  id: z.uuid(),
  titolo: z.string(),
  categoria: z.object({ id: z.uuid(), nome: z.string() }),
  scadenza: z.iso.date().nullable(),
  statoScadenza: z.enum(STATI_SCADENZA),
});
export type DocumentoFornitore = z.infer<typeof schemaDocumentoFornitore>;

export const schemaNcFornitore = z.object({
  id: z.uuid(),
  codice: z.string(),
  titolo: z.string(),
  stato: z.enum(STATI_NC),
  sedeId: z.uuid(),
  rilevataIl: z.iso.datetime({ offset: true }),
});
export type NcFornitore = z.infer<typeof schemaNcFornitore>;

export const schemaSchedaQualifica = z
  .object({
    fornitoreId: z.uuid(),
    configurazione: schemaConfigurazioneQualifica,
    stato: z.enum(STATI_QUALIFICA).nullable(),
    statoIl: z.iso.datetime({ offset: true }).nullable(),
    prossimaRivalutazioneIl: z.iso.date().nullable(),
    /** Criteri attivi applicabili al tipo del fornitore, per la prossima valutazione. */
    criteri: z.array(schemaCriterioQualifica),
    documentiRichiesti: z.array(schemaDocumentoRichiesto),
    documenti: z.array(schemaDocumentoFornitore),
    valutazioni: z.array(schemaValutazioneFornitore),
    /** NC collegate al fornitore (registrazioni di ricevimento), visibili a chi chiede. */
    nc: z.array(schemaNcFornitore),
    ncDallUltimaValutazione: z.number().int(),
    riesameConsigliato: z.boolean(),
    /** Chi chiede può valutare e configurare (`anagrafica` in scrittura). */
    modificabile: z.boolean(),
  })
  .meta({ id: 'SchedaQualificaFornitore' });
export type SchedaQualifica = z.infer<typeof schemaSchedaQualifica>;

export const schemaEsitoEsempio = z.object({ creati: z.number().int() });
