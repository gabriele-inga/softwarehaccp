/**
 * F-249 (corsia A): avviso al consumatore di un richiamo (F-244) e avviso di revoca.
 *
 * Fonti (docs/ricerche/F-244-richiami.md):
 * - «Modello standard per i richiami» del Ministero della Salute (Allegato 2), verificato sul PDF
 *   originale il 2026-12-13: 14 campi, qui nell'ordine visivo del modulo.
 * - Nota DGISAN-47556 del 15/12/2016, verificata sul PDF originale: contenuto minimo (p. 2),
 *   descrizione precisa del pericolo, canali di diffusione per tipo di rischio (pp. 4–5),
 *   trasmissione del modello alla ASL competente per territorio (p. 5), avviso di revoca.
 * - Reg. (CE) 178/2002, art. 19 (da rileggere su EUR-Lex): informare subito l'autorità.
 *
 * Il software prepara e stampa il documento; non pubblica e non invia nulla all'autorità. Nessun
 * termine in ore: le 48 ore della nota sono un termine dell'autorità, non dell'operatore.
 */
import { z } from 'zod';

export const TIPI_AVVISO_RICHIAMO = ['richiamo', 'revoca'] as const;
export type TipoAvvisoRichiamo = (typeof TIPI_AVVISO_RICHIAMO)[number];

/**
 * Campi testuali del modello nell'ordine visivo del modulo (Data e Marchio sulla stessa riga;
 * Motivo e Avvertenze in riquadri grandi; le due immagini in fondo, affiancate).
 */
export const CAMPI_AVVISO_RICHIAMO = [
  'data',
  'marchio',
  'denominazione',
  'operatore',
  'lotto',
  'marchioIdentificazione',
  'produttore',
  'sedeStabilimento',
  'scadenza',
  'pesoVolume',
  'motivo',
  'avvertenze',
] as const;
export type CampoAvvisoRichiamo = (typeof CAMPI_AVVISO_RICHIAMO)[number];

/** «Ove applicabile» (nota DGISAN-47556, p. 2): l'unico campo facoltativo. */
export const CAMPI_AVVISO_FACOLTATIVI: readonly CampoAvvisoRichiamo[] = ['marchioIdentificazione'];

/** Campi lunghi (riquadri grandi del modello). */
export const CAMPI_AVVISO_LUNGHI: readonly CampoAvvisoRichiamo[] = ['motivo', 'avvertenze'];

/** Canali di diffusione citati dalla nota del 2016 (pp. 4–5): elenco da spuntare. */
export const CANALI_DIFFUSIONE_RICHIAMO = [
  'cartellonistica',
  'sito',
  'social',
  'media',
  'portaleMinistero',
] as const;
export type CanaleDiffusioneRichiamo = (typeof CANALI_DIFFUSIONE_RICHIAMO)[number];

/** Passi del promemoria (art. 19 Reg. 178/2002; nota DGISAN-47556, p. 5; intesa 50/CSR 2021). */
export const PASSI_PROMEMORIA_RICHIAMO = ['autorita', 'asl', 'clienti'] as const;
export type PassoPromemoriaRichiamo = (typeof PASSI_PROMEMORIA_RICHIAMO)[number];

const testo = (max: number) => z.string().trim().max(max).default('');

export const schemaCampiAvvisoRichiamo = z.object({
  data: z.union([z.iso.date(), z.literal('')]).default(''),
  marchio: testo(200),
  denominazione: testo(300),
  operatore: testo(300),
  lotto: testo(200),
  marchioIdentificazione: testo(200),
  produttore: testo(300),
  sedeStabilimento: testo(300),
  scadenza: testo(100),
  pesoVolume: testo(100),
  motivo: testo(2000),
  avvertenze: testo(2000),
});
export type CampiAvvisoRichiamo = z.infer<typeof schemaCampiAvvisoRichiamo>;

const senzaDoppi = <T>(v: readonly T[]) => new Set(v).size === v.length;

/** Salvataggio (anche incompleto: i controlli bloccanti valgono solo alla stampa). */
export const schemaDatiAvvisoRichiamo = z.object({
  campi: schemaCampiAvvisoRichiamo,
  foto1FileId: z.uuid().nullable().default(null),
  foto2FileId: z.uuid().nullable().default(null),
  canali: z
    .array(z.enum(CANALI_DIFFUSIONE_RICHIAMO))
    .max(CANALI_DIFFUSIONE_RICHIAMO.length)
    .refine(senzaDoppi, { error: 'Canale ripetuto' })
    .default([]),
  promemoria: z
    .array(z.enum(PASSI_PROMEMORIA_RICHIAMO))
    .max(PASSI_PROMEMORIA_RICHIAMO.length)
    .refine(senzaDoppi, { error: 'Passo ripetuto' })
    .default([]),
});
export type DatiAvvisoRichiamo = z.input<typeof schemaDatiAvvisoRichiamo>;

export const schemaParametriAvvisoRichiamo = z.object({ tipo: z.enum(TIPI_AVVISO_RICHIAMO) });

export const schemaAvvisoRichiamo = z
  .object({
    id: z.uuid(),
    richiamoId: z.uuid(),
    tipo: z.enum(TIPI_AVVISO_RICHIAMO),
    campi: schemaCampiAvvisoRichiamo,
    foto1FileId: z.uuid().nullable(),
    foto2FileId: z.uuid().nullable(),
    canali: z.array(z.enum(CANALI_DIFFUSIONE_RICHIAMO)),
    promemoria: z.array(z.enum(PASSI_PROMEMORIA_RICHIAMO)),
    aggiornatoIl: z.iso.datetime({ offset: true }),
    aggiornatoDa: z.string(),
    stampe: z.number().int(),
    ultimaStampaIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'AvvisoRichiamo' });
export type AvvisoRichiamo = z.infer<typeof schemaAvvisoRichiamo>;

export const schemaAvvisiRichiamo = z
  .object({
    /** L'avviso si prepara solo per i richiami al consumatore (non simulazioni né ritiri). */
    consentito: z.boolean(),
    avvisi: z.array(schemaAvvisoRichiamo),
    /** Campi proposti dal registro (lotto, prodotto, scadenza, operatore, sede, motivo). */
    proposta: schemaCampiAvvisoRichiamo,
  })
  .meta({ id: 'AvvisiRichiamo' });
export type AvvisiRichiamo = z.infer<typeof schemaAvvisiRichiamo>;

export type MancanzaAvviso = CampoAvvisoRichiamo | 'foto';

/** Cosa manca per stampare: tutti i campi tranne quelli facoltativi, e almeno una foto. */
export function mancanzeAvvisoRichiamo(d: {
  campi: CampiAvvisoRichiamo;
  foto1FileId: string | null;
  foto2FileId: string | null;
}): MancanzaAvviso[] {
  const mancano: MancanzaAvviso[] = CAMPI_AVVISO_RICHIAMO.filter(
    (c) => !CAMPI_AVVISO_FACOLTATIVI.includes(c) && d.campi[c].trim() === '',
  );
  if (!d.foto1FileId && !d.foto2FileId) mancano.push('foto');
  return mancano;
}

/**
 * Formule generiche che la nota DGISAN-47556 (p. 2) giudica insufficienti come motivo: serve una
 * «descrizione precisa del pericolo».
 * ESEMPIO – valore dimostrativo: elenco di partenza costruito sull'esempio della nota («prodotto
 * non conforme»); serve solo ad avvisare, mai a bloccare.
 */
const FORMULE_GENERICHE = [
  'non conforme',
  'non conformita',
  'precauzion',
  'motivi di sicurezza',
  'problema di qualita',
  'difetto',
];
/** ESEMPIO – valore dimostrativo: sotto questa lunghezza il motivo è quasi sempre generico. */
const LUNGHEZZA_MINIMA_MOTIVO = 25;

const normalizza = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

/** Il motivo sembra generico? Solo un avviso all'utente, la stampa resta possibile. */
export function motivoRichiamoGenerico(motivo: string): boolean {
  const m = normalizza(motivo);
  if (m === '') return false;
  if (m.length < LUNGHEZZA_MINIMA_MOTIVO) return true;
  const parole = m.split(' ').length;
  return parole <= 8 && FORMULE_GENERICHE.some((f) => m.includes(f));
}

/** Data ISO (aaaa-mm-gg) in formato italiano per la stampa; vuota se assente. */
export function dataAvvisoLeggibile(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3] ?? ''}/${m[2] ?? ''}/${m[1] ?? ''}` : '';
}
