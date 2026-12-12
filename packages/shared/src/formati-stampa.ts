/**
 * Formati di stampa delle etichette (F-145, corsia B): foglio a più etichette (A4 o altro) o
 * rotolo (una etichetta per pagina, per le stampanti di etichette con il driver o l'app di stampa
 * del dispositivo). Le misure sono una scelta di impaginazione dell'azienda, non un valore
 * normativo: la norma fissa i contenuti, non il formato fisico (docs/ricerche/F-305-formati-etichetta.md).
 */
import { z } from 'zod';

export const TIPI_FORMATO_STAMPA = ['foglio', 'rotolo'] as const;
export type TipoFormatoStampa = (typeof TIPI_FORMATO_STAMPA)[number];

/** Limiti tecnici (non normativi): misure in mm, griglia del foglio. */
export const LIMITI_FORMATO_STAMPA = {
  mmMax: 1000,
  colonneMax: 20,
  righeMax: 40,
  nomeMax: 60,
} as const;

/** Tolleranza sui confronti in mm (le misure hanno un decimale). */
const TOLLERANZA_MM = 0.05;

const mm = z
  .number()
  .min(0)
  .max(LIMITI_FORMATO_STAMPA.mmMax)
  .transform((v) => Math.round(v * 10) / 10);
const mmPositivo = mm.refine((v) => v > 0, { error: 'Deve essere maggiore di zero' });

const campiFormato = {
  nome: z
    .string()
    .trim()
    .min(1, { error: 'Campo obbligatorio' })
    .max(LIMITI_FORMATO_STAMPA.nomeMax),
  tipo: z.enum(TIPI_FORMATO_STAMPA),
  paginaLarghezzaMm: mmPositivo,
  paginaAltezzaMm: mmPositivo,
  etichettaLarghezzaMm: mmPositivo,
  etichettaAltezzaMm: mmPositivo,
  colonne: z.number().int().min(1).max(LIMITI_FORMATO_STAMPA.colonneMax),
  righe: z.number().int().min(1).max(LIMITI_FORMATO_STAMPA.righeMax),
  margineAltoMm: mm,
  margineSinistroMm: mm,
  spazioColonneMm: mm,
  spazioRigheMm: mm,
};

export interface MisureFormato {
  tipo: TipoFormatoStampa;
  paginaLarghezzaMm: number;
  paginaAltezzaMm: number;
  etichettaLarghezzaMm: number;
  etichettaAltezzaMm: number;
  colonne: number;
  righe: number;
  margineAltoMm: number;
  margineSinistroMm: number;
  spazioColonneMm: number;
  spazioRigheMm: number;
}

/** Codici dei problemi di un formato, con il campo a cui si riferiscono. */
export type ProblemaFormato =
  | { codice: 'troppo_largo'; campo: 'colonne' }
  | { codice: 'troppo_alto'; campo: 'righe' }
  | { codice: 'rotolo_griglia'; campo: 'colonne' }
  | { codice: 'rotolo_pagina'; campo: 'paginaLarghezzaMm' };

/**
 * Controlla che la griglia stia nella pagina. Rotolo: una sola etichetta per pagina, pagina
 * grande quanto l'etichetta più i margini (in alto e a sinistra, ripetuti in basso e a destra).
 */
export function problemiFormato(f: MisureFormato): ProblemaFormato[] {
  const p: ProblemaFormato[] = [];
  if (f.tipo === 'rotolo') {
    if (f.colonne !== 1 || f.righe !== 1) p.push({ codice: 'rotolo_griglia', campo: 'colonne' });
    const l = f.etichettaLarghezzaMm + 2 * f.margineSinistroMm;
    const a = f.etichettaAltezzaMm + 2 * f.margineAltoMm;
    if (
      Math.abs(l - f.paginaLarghezzaMm) > TOLLERANZA_MM ||
      Math.abs(a - f.paginaAltezzaMm) > TOLLERANZA_MM
    )
      p.push({ codice: 'rotolo_pagina', campo: 'paginaLarghezzaMm' });
    return p;
  }
  const larghezza =
    f.margineSinistroMm + f.colonne * f.etichettaLarghezzaMm + (f.colonne - 1) * f.spazioColonneMm;
  const altezza =
    f.margineAltoMm + f.righe * f.etichettaAltezzaMm + (f.righe - 1) * f.spazioRigheMm;
  if (larghezza > f.paginaLarghezzaMm + TOLLERANZA_MM)
    p.push({ codice: 'troppo_largo', campo: 'colonne' });
  if (altezza > f.paginaAltezzaMm + TOLLERANZA_MM)
    p.push({ codice: 'troppo_alto', campo: 'righe' });
  return p;
}

const MESSAGGI_PROBLEMI: Record<ProblemaFormato['codice'], string> = {
  troppo_largo: 'Le colonne non stanno nella larghezza della pagina',
  troppo_alto: 'Le righe non stanno nell’altezza della pagina',
  rotolo_griglia: 'Nel rotolo c’è una sola etichetta per pagina (1 colonna, 1 riga)',
  rotolo_pagina: 'Nel rotolo la pagina è grande quanto l’etichetta più i margini',
};

const verificaGriglia = (f: MisureFormato, ctx: z.RefinementCtx) => {
  for (const x of problemiFormato(f))
    ctx.addIssue({ code: 'custom', message: MESSAGGI_PROBLEMI[x.codice], path: [x.campo] });
};

export const schemaDatiFormatoStampa = z.object(campiFormato).superRefine(verificaGriglia);
export type DatiFormatoStampa = z.input<typeof schemaDatiFormatoStampa>;

/** Modifica: tutti i campi facoltativi; l'api controlla la griglia sul risultato. */
export const schemaModificaFormatoStampa = z
  .object(campiFormato)
  .partial()
  .extend({ attivo: z.boolean().optional() });
export type ModificaFormatoStampa = z.input<typeof schemaModificaFormatoStampa>;

export const schemaFormatoStampa = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    tipo: z.enum(TIPI_FORMATO_STAMPA),
    paginaLarghezzaMm: z.number(),
    paginaAltezzaMm: z.number(),
    etichettaLarghezzaMm: z.number(),
    etichettaAltezzaMm: z.number(),
    colonne: z.number().int(),
    righe: z.number().int(),
    margineAltoMm: z.number(),
    margineSinistroMm: z.number(),
    spazioColonneMm: z.number(),
    spazioRigheMm: z.number(),
    attivo: z.boolean(),
  })
  .meta({ id: 'FormatoStampa' });
export type FormatoStampa = z.infer<typeof schemaFormatoStampa>;
export const schemaElencoFormatiStampa = z.object({ formati: z.array(schemaFormatoStampa) });

/**
 * Modelli da cui partire, da adattare alle etichette che l'azienda compra (le misure sono scritte
 * sulla confezione). ESEMPIO – valore dimostrativo: formati diffusi, non requisiti.
 */
export const MODELLI_FORMATO_STAMPA: readonly (MisureFormato & { codice: string; nome: string })[] =
  [
    {
      codice: 'a4_3x8',
      nome: 'A4 · 24 etichette 70 × 37 mm',
      tipo: 'foglio',
      paginaLarghezzaMm: 210,
      paginaAltezzaMm: 297,
      etichettaLarghezzaMm: 70,
      etichettaAltezzaMm: 37,
      colonne: 3,
      righe: 8,
      margineAltoMm: 0.5,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
    {
      // F-307: posti 105 × 148,5 mm, dove entra l'etichetta di prodotto nel formato completo.
      codice: 'a4_2x2',
      nome: 'A4 · 4 etichette 105 × 148,5 mm',
      tipo: 'foglio',
      paginaLarghezzaMm: 210,
      paginaAltezzaMm: 297,
      etichettaLarghezzaMm: 105,
      etichettaAltezzaMm: 148.5,
      colonne: 2,
      righe: 2,
      margineAltoMm: 0,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
    {
      codice: 'a4_2x7',
      nome: 'A4 · 14 etichette 99,1 × 38,1 mm',
      tipo: 'foglio',
      paginaLarghezzaMm: 210,
      paginaAltezzaMm: 297,
      etichettaLarghezzaMm: 99.1,
      etichettaAltezzaMm: 38.1,
      colonne: 2,
      righe: 7,
      margineAltoMm: 15.1,
      margineSinistroMm: 4.7,
      spazioColonneMm: 2.5,
      spazioRigheMm: 0,
    },
    {
      codice: 'rotolo_62x29',
      nome: 'Rotolo 62 × 29 mm',
      tipo: 'rotolo',
      paginaLarghezzaMm: 62,
      paginaAltezzaMm: 29,
      etichettaLarghezzaMm: 62,
      etichettaAltezzaMm: 29,
      colonne: 1,
      righe: 1,
      margineAltoMm: 0,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
    {
      codice: 'rotolo_100x50',
      nome: 'Rotolo 100 × 50 mm',
      tipo: 'rotolo',
      paginaLarghezzaMm: 100,
      paginaAltezzaMm: 50,
      etichettaLarghezzaMm: 100,
      etichettaAltezzaMm: 50,
      colonne: 1,
      righe: 1,
      margineAltoMm: 0,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
  ];

export interface PosizioneEtichetta {
  /** Distanza dal bordo sinistro e dall'alto della pagina, in mm. */
  xMm: number;
  yMm: number;
}

/**
 * Posizioni di `copie` etichette, pagina per pagina, riga per riga da sinistra a destra.
 * `salta` = posti già usati sul primo foglio (fogli di etichette avanzati); ignorato nel rotolo.
 */
export function impaginaEtichette(
  f: MisureFormato,
  copie: number,
  salta = 0,
): PosizioneEtichetta[][] {
  const perPagina = f.tipo === 'rotolo' ? 1 : f.colonne * f.righe;
  const inizio = f.tipo === 'rotolo' ? 0 : Math.min(Math.max(0, Math.trunc(salta)), perPagina - 1);
  const arrotonda = (v: number) => Math.round(v * 100) / 100;
  const pagine: PosizioneEtichetta[][] = [];
  for (let i = 0; i < Math.max(0, Math.trunc(copie)); i++) {
    const posto = inizio + i;
    const pagina = Math.floor(posto / perPagina);
    const n = posto % perPagina;
    const col = n % f.colonne;
    const riga = Math.floor(n / f.colonne);
    (pagine[pagina] ??= []).push({
      xMm: arrotonda(f.margineSinistroMm + col * (f.etichettaLarghezzaMm + f.spazioColonneMm)),
      yMm: arrotonda(f.margineAltoMm + riga * (f.etichettaAltezzaMm + f.spazioRigheMm)),
    });
  }
  return pagine;
}

/**
 * Corpo del testo in punti per stare nell'etichetta: proporzionale all'altezza, tra 6 e 11 pt.
 * Scelta di leggibilità del software, non un requisito (le etichette interne non hanno l'altezza
 * minima della x del Reg. UE 1169/2011, che vale per le etichette di prodotto).
 */
export function corpoTestoEtichetta(f: Pick<MisureFormato, 'etichettaAltezzaMm'>): number {
  return Math.min(11, Math.max(6, Math.round(f.etichettaAltezzaMm / 4.5)));
}
