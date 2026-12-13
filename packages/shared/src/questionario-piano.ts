/**
 * F-153: piano HACCP guidato da questionario.
 *
 * ESEMPIO – fonte: docs/ricerche/F-153-piano-questionario.md
 * Le fasi di partenza seguono le fasi tipiche dei pareri EFSA 2017/4697 e 2018/5432; la
 * preselezione per tipologia è una proposta modificabile. La bozza riporta solo le risposte e la
 * struttura del pacchetto (F-104): nessun testo normativo, nessun numero, niente analisi dei
 * pericoli né punti critici (restano al consulente).
 */
import { z } from 'zod';
import {
  PRP_COMUNICAZIONE_2022,
  pacchettoTipologia,
} from './dati-normativi/pacchetti-tipologia.js';
import { sanitizzaMarkdown, SEZIONI_PIANO_PARTENZA } from './piano-haccp.js';
import { modelloProcedura, TIPOLOGIE_ATTIVITA, type TipologiaAttivita } from './procedure.js';
import { TEMPLATE_REGISTRO } from './registri.js';

const TUTTE = TIPOLOGIE_ATTIVITA;

/** Fasi di lavoro di partenza, nell'ordine del flusso (ESEMPIO, modificabili nel piano). */
export const FASI_QUESTIONARIO = [
  { codice: 'ricevimento', nome: 'Ricevimento delle merci', tipologie: TUTTE },
  {
    codice: 'stoccaggio_ambiente',
    nome: 'Stoccaggio a temperatura ambiente',
    tipologie: TUTTE,
  },
  { codice: 'stoccaggio_refrigerato', nome: 'Conservazione refrigerata', tipologie: TUTTE },
  { codice: 'stoccaggio_congelato', nome: 'Conservazione dei congelati', tipologie: TUTTE },
  {
    codice: 'scongelamento',
    nome: 'Scongelamento',
    tipologie: ['ristorante', 'gastronomia', 'laboratorio', 'produzione'],
  },
  {
    codice: 'preparazione',
    nome: 'Preparazione',
    tipologie: ['ristorante', 'bar', 'gastronomia', 'laboratorio', 'produzione'],
  },
  {
    codice: 'cottura',
    nome: 'Cottura',
    tipologie: ['ristorante', 'gastronomia', 'laboratorio', 'produzione'],
  },
  {
    codice: 'raffreddamento',
    nome: 'Raffreddamento e abbattimento',
    tipologie: ['ristorante', 'gastronomia', 'laboratorio', 'produzione'],
  },
  {
    codice: 'mantenimento_caldo',
    nome: 'Mantenimento a caldo',
    tipologie: ['ristorante', 'gastronomia'],
  },
  {
    codice: 'confezionamento',
    nome: 'Porzionamento e confezionamento',
    tipologie: ['gastronomia', 'laboratorio', 'produzione'],
  },
  {
    codice: 'esposizione_vendita',
    nome: 'Esposizione e vendita',
    tipologie: ['bar', 'gastronomia', 'laboratorio', 'negozio'],
  },
  {
    codice: 'somministrazione',
    nome: 'Somministrazione',
    tipologie: ['ristorante', 'bar', 'gastronomia'],
  },
  { codice: 'trasporto', nome: 'Trasporto e consegna', tipologie: ['laboratorio', 'produzione'] },
] as const satisfies readonly {
  codice: string;
  nome: string;
  tipologie: readonly TipologiaAttivita[];
}[];
export type CodiceFaseQuestionario = (typeof FASI_QUESTIONARIO)[number]['codice'];
const CODICI_FASI = FASI_QUESTIONARIO.map((f) => f.codice) as [
  CodiceFaseQuestionario,
  ...CodiceFaseQuestionario[],
];

/** Attrezzature che si possono indicare (solo elenco: nessuna conseguenza sui valori). */
export const ATTREZZATURE_QUESTIONARIO = [
  { codice: 'frigoriferi', nome: 'Frigoriferi' },
  { codice: 'congelatori', nome: 'Congelatori' },
  { codice: 'banco_refrigerato', nome: 'Banco espositivo refrigerato' },
  { codice: 'abbattitore', nome: 'Abbattitore' },
  { codice: 'forno', nome: 'Forno' },
  { codice: 'piano_cottura', nome: 'Piano di cottura' },
  { codice: 'friggitrice', nome: 'Friggitrice' },
  { codice: 'affettatrice', nome: 'Affettatrice' },
  { codice: 'sottovuoto', nome: 'Macchina per il sottovuoto' },
  { codice: 'lavastoviglie', nome: 'Lavastoviglie' },
  { codice: 'macchina_ghiaccio', nome: 'Macchina del ghiaccio' },
] as const;
export type CodiceAttrezzaturaQuestionario = (typeof ATTREZZATURE_QUESTIONARIO)[number]['codice'];
const CODICI_ATTREZZATURE = ATTREZZATURE_QUESTIONARIO.map((a) => a.codice) as [
  CodiceAttrezzaturaQuestionario,
  ...CodiceAttrezzaturaQuestionario[],
];

/** Fasi proposte a una tipologia (preselezione del questionario). */
export function fasiPerTipologia(tipologia: TipologiaAttivita): CodiceFaseQuestionario[] {
  return FASI_QUESTIONARIO.filter((f) =>
    (f.tipologie as readonly TipologiaAttivita[]).includes(tipologia),
  ).map((f) => f.codice);
}

const senzaRipetizioni = <T>(v: readonly T[]) => new Set(v).size === v.length;

export const schemaQuestionarioPiano = z.object({
  tipologia: z.enum(TIPOLOGIE_ATTIVITA),
  fasi: z
    .array(z.enum(CODICI_FASI))
    .min(1, { error: 'Scegli almeno una fase' })
    .max(CODICI_FASI.length)
    .refine(senzaRipetizioni, { error: 'Fasi ripetute' }),
  attrezzature: z
    .array(z.enum(CODICI_ATTREZZATURE))
    .max(CODICI_ATTREZZATURE.length)
    .refine(senzaRipetizioni, { error: 'Attrezzature ripetute' }),
  /** Descrizione libera dei prodotti, scritta dall'utente. */
  prodotti: z.string().trim().max(2000).optional(),
});
export type QuestionarioPiano = z.input<typeof schemaQuestionarioPiano>;

export const schemaEsitoQuestionario = z
  .object({
    /** Fasi create nel diagramma. */
    fasi: z.number().int(),
    /** Sezioni compilate (erano vuote o mancavano). */
    sezioniCompilate: z.array(z.string()),
    /** Sezioni lasciate com'erano perché avevano già un contenuto. */
    sezioniSaltate: z.array(z.string()),
  })
  .meta({ id: 'EsitoQuestionarioPiano' });
export type EsitoQuestionario = z.infer<typeof schemaEsitoQuestionario>;

/** Avviso in testa a ogni sezione preparata dal questionario. */
export const AVVISO_BOZZA_QUESTIONARIO =
  '_Bozza preparata dalle risposte al questionario: da rivedere, completare e approvare con il consulente HACCP._';

export interface BozzaQuestionario {
  /** Nomi delle fasi nell'ordine del flusso. */
  fasi: string[];
  /** Contenuto markdown per chiave di sezione (`SEZIONI_PIANO_PARTENZA`). */
  sezioni: Record<string, string>;
}

const TIPOLOGIE_NOMI: Record<TipologiaAttivita, string> = {
  ristorante: 'Ristorante',
  bar: 'Bar',
  gastronomia: 'Gastronomia',
  laboratorio: 'Laboratorio',
  negozio: 'Negozio',
  produzione: 'Produzione',
};

const elenco = (voci: readonly string[]) => voci.map((v) => `- ${v}`).join('\n');

/**
 * Bozza dalle risposte: solo le risposte stesse e la struttura del pacchetto (F-104), più
 * l'indicazione di cosa completare. Nessun testo normativo e nessun valore.
 */
export function bozzaDaQuestionario(dati: QuestionarioPiano): BozzaQuestionario {
  const q = schemaQuestionarioPiano.parse(dati);
  const pacchetto = pacchettoTipologia(q.tipologia);
  const fasi = FASI_QUESTIONARIO.filter((f) => q.fasi.includes(f.codice)).map((f) => f.nome);
  const attrezzature = ATTREZZATURE_QUESTIONARIO.filter((a) =>
    q.attrezzature.includes(a.codice),
  ).map((a) => a.nome);
  const blocchi = (...parti: (string | null)[]) =>
    [AVVISO_BOZZA_QUESTIONARIO, ...parti.filter((p): p is string => p !== null)].join('\n\n');

  const prerequisiti = PRP_COMUNICAZIONE_2022.map((prp) => {
    const procedure = prp.procedure
      .filter((c) => pacchetto.procedure.includes(c))
      .map((c) => modelloProcedura(c)?.titolo ?? c);
    return `- **${prp.titolo}**: procedura “${procedure.join('”, “')}”`;
  }).join('\n');
  const registri = TEMPLATE_REGISTRO.filter((t) =>
    pacchetto.templateRegistro.includes(t.codice),
  ).map((t) => t.nome);

  const sezioni: Record<string, string> = {
    attivita: blocchi(
      `**Tipo di attività:** ${TIPOLOGIE_NOMI[q.tipologia]}`,
      attrezzature.length > 0 ? `**Attrezzature presenti:**\n${elenco(attrezzature)}` : null,
      'Descrivere l’attività: locali, orari, numero di addetti, servizi offerti e clienti.',
    ),
    prodotti: blocchi(
      q.prodotti ? `**Prodotti indicati:** ${sanitizzaMarkdown(q.prodotti)}` : null,
      'Per ogni prodotto o gruppo di prodotti descrivere composizione, modalità di conservazione e confezionamento, uso previsto e consumatori a cui è destinato.',
    ),
    prerequisiti: blocchi(
      'Programmi di prerequisiti con la procedura operativa di riferimento:',
      prerequisiti,
      'Per ogni programma descrivere come è applicato nell’attività e richiamare la procedura approvata.',
    ),
    processo: blocchi(
      `**Fasi di lavoro indicate:**\n${elenco(fasi)}`,
      'Le fasi sono riportate anche nel diagramma di flusso: confermare il diagramma sul posto, aggiungere le fasi mancanti e collegare quelle che si svolgono in parallelo.',
    ),
    registrazioni: blocchi(
      `**Registri proposti per il monitoraggio:**\n${elenco(registri)}`,
      'Indicare per ogni registro chi compila, come si conservano le registrazioni e chi le verifica.',
    ),
  };
  return { fasi, sezioni };
}

/** Titolo di partenza della sezione (per crearla se manca). */
export function titoloSezionePartenza(chiave: string): string {
  return SEZIONI_PIANO_PARTENZA.find((s) => s.chiave === chiave)?.titolo ?? chiave;
}
