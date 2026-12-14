/**
 * Cultura della sicurezza alimentare (F-233, sblocca F-107). Reg. (CE) 852/2004, allegato II,
 * capitolo XI bis (introdotto dal Reg. (UE) 2021/382): l'obbligo è istituire e mantenere una
 * cultura adeguata e **fornirne prove**, senza moduli, frequenze, indicatori o soglie fissati
 * (docs/ricerche/F-233-cultura-sicurezza-alimentare.md, "Cosa NON fissano"). Qui ci sono solo la
 * struttura della sezione del piano (lettere del capitolo), gli schemi delle evidenze e alcuni
 * **esempi di prassi**, tutti facoltativi e modificabili. Mai giudizi di adeguatezza o di
 * conformità: il riepilogo conta solo le evidenze presenti nel programma.
 */
import { z } from 'zod';
import { RUOLI } from './permessi.js';

/**
 * Chiave stabile della sezione del piano (F-060). Unico punto in cui è definita: al merge con
 * F-231 va aggiunta a `SEZIONI_PIANO_PARTENZA` e alle `sezioniPiano` del modello corrispondente.
 */
export const CHIAVE_SEZIONE_CULTURA = 'cultura_sicurezza';
export const TITOLO_SEZIONE_CULTURA = 'Cultura della sicurezza alimentare';

/** Riferimento normativo (senza testo precaricato) e fonti per approfondire. */
export const RIFERIMENTO_CULTURA = 'Reg. (CE) 852/2004, allegato II, capitolo XI bis';
export const LINK_CULTURA = {
  regolamento: 'https://eur-lex.europa.eu/eli/reg/2021/382/oj',
  comunicazione: 'https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:52022XC0916(01)',
} as const;

/** Componenti (lettere del cap. XI bis, p. 1 a–e e p. 2 a–f). Stessi valori del database. */
export const COMPONENTI_CULTURA = [
  'impegno',
  'ruolo_guida',
  'consapevolezza',
  'comunicazione',
  'risorse',
  'ruoli',
  'modifiche',
  'verifica_controlli',
  'formazione_supervisione',
  'requisiti_normativi',
  'miglioramento',
] as const;
export type ComponenteCultura = (typeof COMPONENTI_CULTURA)[number];

/** Le cinque componenti del p. 1 su cui si calcolano le medie di un questionario facoltativo. */
export const COMPONENTI_QUESTIONARIO = [
  'impegno',
  'ruolo_guida',
  'consapevolezza',
  'comunicazione',
  'risorse',
] as const satisfies readonly ComponenteCultura[];

/** Indicatori ricavati dai dati già presenti nell'app (nessuna duplicazione delle evidenze). */
export const INDICATORI_CULTURA = [
  'addettiAttivi',
  'addettiConAttestato',
  'attestatiScaduti',
  'comunicazioni',
  'segnalazioni',
  'segnalazioniNc',
  'attrezzatureAttive',
  'strumentiAttivi',
  'versioniApprovate',
  'ultimaApprovazioneIl',
  'proposteAperte',
  'ncAperte',
  'verificheCompletate',
  'ultimoRiesameIl',
] as const;
export type IndicatoreCultura = (typeof INDICATORI_CULTURA)[number];

/**
 * Struttura della sezione (ricerca, "Scelte per il software" A): nove punti, ognuno con la
 * lettera del cap. XI bis, le componenti delle evidenze che raccoglie e gli indicatori collegati.
 */
export const PUNTI_SEZIONE_CULTURA = [
  {
    chiave: 'impegno',
    titolo: 'Impegno della direzione',
    riferimento: 'XI bis, 1 a; 2',
    componenti: ['impegno', 'ruolo_guida'],
    indicatori: [],
  },
  {
    chiave: 'ruoli',
    titolo: 'Ruoli e responsabilità',
    riferimento: 'XI bis, 2 a',
    componenti: ['ruoli'],
    indicatori: ['addettiAttivi'],
  },
  {
    chiave: 'consapevolezza',
    titolo: 'Consapevolezza, formazione e supervisione',
    riferimento: 'XI bis, 1 c; 2 d; cap. XII',
    componenti: ['consapevolezza', 'formazione_supervisione'],
    indicatori: ['addettiAttivi', 'addettiConAttestato', 'attestatiScaduti'],
  },
  {
    chiave: 'comunicazione',
    titolo: 'Comunicazione',
    riferimento: 'XI bis, 1 d',
    componenti: ['comunicazione'],
    indicatori: ['comunicazioni', 'segnalazioni', 'segnalazioniNc'],
  },
  {
    chiave: 'risorse',
    titolo: 'Risorse',
    riferimento: 'XI bis, 1 e',
    componenti: ['risorse'],
    indicatori: ['attrezzatureAttive', 'strumentiAttivi'],
  },
  {
    chiave: 'modifiche',
    titolo: 'Gestione delle modifiche',
    riferimento: 'XI bis, 2 b',
    componenti: ['modifiche'],
    indicatori: ['versioniApprovate', 'ultimaApprovazioneIl', 'proposteAperte'],
  },
  {
    chiave: 'verifica_controlli',
    titolo: 'Verifica dei controlli, della documentazione e dei requisiti',
    riferimento: 'XI bis, 2 c; 2 e',
    componenti: ['verifica_controlli', 'requisiti_normativi'],
    indicatori: ['ncAperte', 'verificheCompletate'],
  },
  {
    chiave: 'miglioramento',
    titolo: 'Miglioramento e riesame',
    riferimento: 'XI bis, 2 f',
    componenti: ['miglioramento'],
    indicatori: ['ultimoRiesameIl'],
  },
  {
    chiave: 'proporzionalita',
    titolo: 'Proporzionalità a natura e dimensioni dell’impresa',
    riferimento: 'XI bis, 3',
    componenti: [],
    indicatori: [],
  },
] as const satisfies readonly {
  chiave: string;
  titolo: string;
  riferimento: string;
  componenti: readonly ComponenteCultura[];
  indicatori: readonly IndicatoreCultura[];
}[];
export type ChiavePuntoCultura = (typeof PUNTI_SEZIONE_CULTURA)[number]['chiave'];

/**
 * Contenuto di partenza della sezione del piano: solo i titoli dei punti con la lettera di
 * riferimento, senza testo normativo né contenuti da compilare per forza.
 */
export function contenutoSezioneCultura(): string {
  return [
    `Riferimento: ${RIFERIMENTO_CULTURA}.`,
    '',
    ...PUNTI_SEZIONE_CULTURA.flatMap((p) => [`## ${p.titolo} (${p.riferimento})`, '', '']),
  ]
    .join('\n')
    .trimEnd();
}

// ESEMPIO – fonte: docs/ricerche/F-233-cultura-sicurezza-alimentare.md ("Scelte per il
// software" B): tipi di evidenza usati nella prassi, **non obblighi**. Sono solo suggerimenti del
// campo "tipo" (testo libero): l'azienda scrive i propri.
export const TIPI_EVIDENZA_ESEMPIO: readonly { tipo: string; componente: ComponenteCultura }[] = [
  { tipo: 'Riunione o briefing sulla sicurezza alimentare', componente: 'comunicazione' },
  { tipo: 'Affiancamento o supervisione sul posto', componente: 'formazione_supervisione' },
  { tipo: 'Osservazione del comportamento al lavoro', componente: 'consapevolezza' },
  { tipo: 'Investimento o intervento sulle risorse', componente: 'risorse' },
  { tipo: 'Dichiarazione di impegno del titolare', componente: 'impegno' },
  { tipo: 'Comunicazione dei ruoli al personale', componente: 'ruoli' },
  { tipo: 'Questionario o indagine sul personale', componente: 'consapevolezza' },
];

// ESEMPIO – fonte: docs/ricerche/F-233-cultura-sicurezza-alimentare.md ("Scelte per il
// software" D): checklist di verifica ispirata (con parole nostre) alla Tabella 1 dell'all. III,
// §8, della Comunicazione 2022/C 355/01, che è un esempio per le autorità e non un obbligo.
// Nessuna frequenza: la verifica si pianifica quando l'azienda lo decide (audit interni, F-098).
export const CHECKLIST_CULTURA_ESEMPIO = {
  nome: 'Cultura della sicurezza alimentare (esempio)',
  descrizione:
    'Esempio di prassi, non obbligatorio (Comunicazione 2022/C 355/01, all. III, §8). Da adattare con il consulente.',
  voci: [
    {
      testo: 'La direzione mostra impegno per la sicurezza alimentare (esempi concreti)?',
      sezione: 'Impegno e guida',
    },
    {
      testo: 'Il personale conosce i pericoli e le regole di igiene legati ai propri compiti?',
      sezione: 'Consapevolezza',
    },
    {
      testo: 'Il personale sa a chi segnalare un problema e lo fa?',
      sezione: 'Comunicazione',
    },
    {
      testo: 'Tempo, personale, attrezzature e formazione bastano per lavorare in modo igienico?',
      sezione: 'Risorse',
    },
    {
      testo: 'Le non conformità e le segnalazioni hanno avuto un seguito documentato?',
      sezione: 'Verifica',
    },
    {
      testo: 'Ci sono dati oggettivi (formazione, registri, verifiche) a sostegno delle risposte?',
      sezione: 'Verifica',
    },
  ],
} as const;

const testo = (max: number) => z.string().trim().max(max);
const facoltativo = (max: number) =>
  testo(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** Medie 1–5 per componente del p. 1 (questionario facoltativo): nessuna soglia. */
export const schemaMedieQuestionario = z
  .partialRecord(z.enum(COMPONENTI_QUESTIONARIO), z.number().min(1).max(5))
  .refine((m) => Object.keys(m).length > 0, { error: 'Almeno una media' });
export type MedieQuestionario = z.infer<typeof schemaMedieQuestionario>;

export const schemaDatiEvidenzaCultura = z.object({
  data: z.iso.date(),
  componente: z.enum(COMPONENTI_CULTURA),
  tipo: testo(160).min(1, { error: 'Campo obbligatorio' }),
  descrizione: testo(4000).min(1, { error: 'Campo obbligatorio' }),
  partecipanti: facoltativo(1000),
  medie: schemaMedieQuestionario.nullable().optional(),
  allegati: z.array(z.uuid()).max(10).optional(),
});
export type DatiEvidenzaCultura = z.input<typeof schemaDatiEvidenzaCultura>;
export const schemaModificaEvidenzaCultura = schemaDatiEvidenzaCultura.partial();
export type ModificaEvidenzaCultura = z.input<typeof schemaModificaEvidenzaCultura>;

export const schemaEvidenzaCultura = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    data: z.iso.date(),
    componente: z.enum(COMPONENTI_CULTURA),
    tipo: z.string(),
    descrizione: z.string(),
    partecipanti: z.string().nullable(),
    medie: schemaMedieQuestionario.nullable(),
    allegati: z.array(z.uuid()),
    registratoDa: z.string().nullable(),
  })
  .meta({ id: 'EvidenzaCultura' });
export type EvidenzaCultura = z.infer<typeof schemaEvidenzaCultura>;

export const schemaDatiComunicazione = z.object({
  titolo: testo(160).min(1, { error: 'Campo obbligatorio' }),
  testo: testo(4000).min(1, { error: 'Campo obbligatorio' }),
  componente: z.enum(COMPONENTI_CULTURA).optional(),
  /** Vuoto = tutto il personale della sede. */
  destinatariRuoli: z
    .array(z.enum(RUOLI))
    .max(RUOLI.length)
    .refine((v) => new Set(v).size === v.length, { error: 'Ruoli ripetuti' })
    .optional(),
  /** Presa visione facoltativa (prassi, non obbligo). */
  presaVisione: z.boolean().optional(),
  /** Notifica in-app ai destinatari: spenta di default. */
  notifica: z.boolean().optional(),
  allegati: z.array(z.uuid()).max(10).optional(),
});
export type DatiComunicazione = z.input<typeof schemaDatiComunicazione>;

export const schemaComunicazione = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    titolo: z.string(),
    testo: z.string(),
    componente: z.enum(COMPONENTI_CULTURA),
    destinatariRuoli: z.array(z.enum(RUOLI)),
    presaVisione: z.boolean(),
    notifica: z.boolean(),
    allegati: z.array(z.uuid()),
    pubblicataDa: z.string().nullable(),
    pubblicataIl: z.iso.datetime({ offset: true }),
    /** Presa visione di chi chiede (solo se richiesta). */
    lettaIl: z.iso.datetime({ offset: true }).nullable(),
    /** Chi ha preso visione: solo per chi gestisce la sezione. */
    letture: z.array(z.object({ nome: z.string(), lettaIl: z.iso.datetime({ offset: true }) })),
  })
  .meta({ id: 'ComunicazionePersonale' });
export type Comunicazione = z.infer<typeof schemaComunicazione>;

export const STATI_SEGNALAZIONE = ['aperta', 'gestita', 'nc'] as const;
export type StatoSegnalazione = (typeof STATI_SEGNALAZIONE)[number];

export const schemaDatiSegnalazione = z.object({
  testo: testo(4000).min(1, { error: 'Campo obbligatorio' }),
});
export type DatiSegnalazione = z.input<typeof schemaDatiSegnalazione>;

export const schemaGestioneSegnalazione = z.discriminatedUnion('azione', [
  z.object({ azione: z.literal('gestita'), nota: facoltativo(2000) }),
  /** Trasforma in NC (origine `manuale`, collegata alla segnalazione). */
  z.object({ azione: z.literal('nc'), titolo: testo(160).min(1).optional() }),
]);
export type GestioneSegnalazione = z.input<typeof schemaGestioneSegnalazione>;

export const schemaSegnalazione = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    testo: z.string(),
    autore: z.string().nullable(),
    mia: z.boolean(),
    stato: z.enum(STATI_SEGNALAZIONE),
    ncId: z.uuid().nullable(),
    notaGestione: z.string().nullable(),
    creataIl: z.iso.datetime({ offset: true }),
    gestitaIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'SegnalazionePersonale' });
export type Segnalazione = z.infer<typeof schemaSegnalazione>;

export const schemaImpostazioniCultura = z.object({
  /** Questionario al personale: facoltativo, spento di default, senza soglie. */
  questionarioAttivo: z.boolean(),
});
export type ImpostazioniCultura = z.infer<typeof schemaImpostazioniCultura>;

/** Dati raccolti dall'app per il riepilogo (conteggi, date ISO). */
export interface DatiRiepilogoCultura {
  evidenze: Partial<Record<ComponenteCultura, { n: number; ultimaIl: string | null }>>;
  indicatori: Record<IndicatoreCultura, number | string | null>;
}

export const schemaPuntoRiepilogoCultura = z.object({
  chiave: z.string(),
  titolo: z.string(),
  riferimento: z.string(),
  evidenze: z.number().int(),
  ultimaEvidenzaIl: z.iso.date().nullable(),
  indicatori: z.array(
    z.object({
      chiave: z.enum(INDICATORI_CULTURA),
      valore: z.union([z.number(), z.string()]).nullable(),
    }),
  ),
});
export type PuntoRiepilogoCultura = z.infer<typeof schemaPuntoRiepilogoCultura>;

/**
 * Riepilogo per punto della sezione: quante evidenze sono registrate (e l'ultima) e i valori
 * degli indicatori collegati. Solo numeri e date: nessuno stato "soddisfatto" o "adeguato".
 */
export function riepilogoCultura(d: DatiRiepilogoCultura): PuntoRiepilogoCultura[] {
  return PUNTI_SEZIONE_CULTURA.map((p) => {
    const ev = p.componenti.map((c) => d.evidenze[c]).filter((x) => x !== undefined);
    const date = ev.flatMap((x) => (x.ultimaIl ? [x.ultimaIl] : [])).sort();
    return {
      chiave: p.chiave,
      titolo: p.titolo,
      riferimento: p.riferimento,
      evidenze: ev.reduce((n, x) => n + x.n, 0),
      ultimaEvidenzaIl: date.at(-1) ?? null,
      indicatori: p.indicatori.map((chiave) => ({ chiave, valore: d.indicatori[chiave] })),
    };
  });
}

export const schemaPaginaCultura = z
  .object({
    sedeId: z.uuid(),
    riepilogo: z.array(schemaPuntoRiepilogoCultura),
    evidenze: z.array(schemaEvidenzaCultura),
    comunicazioni: z.array(schemaComunicazione),
    segnalazioni: z.array(schemaSegnalazione),
    impostazioni: schemaImpostazioniCultura,
    /** Piani della sede (e aziendali) con la sezione: per il collegamento al piano. */
    piani: z.array(
      z.object({
        id: z.uuid(),
        titolo: z.string(),
        conSezione: z.boolean(),
        bozzaId: z.uuid().nullable(),
      }),
    ),
    /** Cosa può fare chi chiede (i controlli veri sono nel backend). */
    gestione: z.boolean(),
    segnala: z.boolean(),
  })
  .meta({ id: 'PaginaCultura' });
export type PaginaCultura = z.infer<typeof schemaPaginaCultura>;
