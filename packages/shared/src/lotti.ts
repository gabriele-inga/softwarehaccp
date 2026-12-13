/** Materie prime e lotti al ricevimento (F-139). Nessun elenco di materie prime precaricato. */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);

export const schemaDatiMateriaPrima = z.object({
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  categoria: testo(60).nullable().optional(),
  unita: testo(20).nullable().optional(),
  fornitori: z.array(z.uuid()).max(20).optional(),
});
export type DatiMateriaPrima = z.input<typeof schemaDatiMateriaPrima>;

export const schemaModificaMateriaPrima = schemaDatiMateriaPrima
  .partial()
  .extend({ attiva: z.boolean().optional() });

export const schemaMateriaPrima = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    categoria: z.string().nullable(),
    unita: z.string().nullable(),
    fornitori: z.array(z.uuid()),
    attiva: z.boolean(),
  })
  .meta({ id: 'MateriaPrima' });
export type MateriaPrima = z.infer<typeof schemaMateriaPrima>;
export const schemaElencoMateriePrime = z.object({ materie: z.array(schemaMateriaPrima) });

export const TIPI_SCADENZA_LOTTO = ['scadenza', 'tmc'] as const;

export const schemaRigaLotto = z.object({
  materiaPrimaId: z.uuid(),
  codice: testo(60).min(1, { error: 'Campo obbligatorio' }),
  scadenza: z.iso.date().nullable().optional(),
  /** Data di scadenza o termine minimo di conservazione ("da consumarsi preferibilmente"). */
  tipoScadenza: z.enum(TIPI_SCADENZA_LOTTO).default('scadenza'),
  quantita: z.number().positive().max(1_000_000).nullable().optional(),
  unita: testo(20).nullable().optional(),
  /** Vuoto: il fornitore del ricevimento. */
  fornitoreId: z.uuid().nullable().optional(),
  /** F-240: codice lotto interno; vuoto: generato dal formato dell'azienda, se impostato. */
  codiceInterno: testo(60)
    .regex(/^[A-Za-z0-9._/-]+$/, { error: 'Solo lettere, cifre, punto, barra e trattino' })
    .nullable()
    .optional(),
  /** F-207: costo d'acquisto per unità (kg, l o pz), facoltativo. */
  costo: z
    .object({
      costoUnitario: z.number().nonnegative().max(1_000_000),
      unita: z.enum(['kg', 'l', 'pz']),
    })
    .nullable()
    .optional(),
});
export type RigaLotto = z.input<typeof schemaRigaLotto>;
export const schemaNuoviLotti = z.object({ righe: z.array(schemaRigaLotto).min(1).max(50) });

export const schemaLotto = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    materiaPrimaId: z.uuid(),
    materia: z.string(),
    /** Lotto del fornitore (ripetibile). */
    codice: z.string(),
    /** F-240: codice lotto interno, unico nell'azienda. */
    codiceInterno: z.string().nullable(),
    /** F-207: costo d'acquisto (assente nei client scritti prima). */
    costo: z
      .object({ costoUnitario: z.number(), unita: z.enum(['kg', 'l', 'pz']) })
      .nullable()
      .optional(),
    scadenza: z.iso.date().nullable(),
    tipoScadenza: z.enum(TIPI_SCADENZA_LOTTO).nullable(),
    quantita: z.number().nullable(),
    unita: z.string().nullable(),
    fornitoreId: z.uuid().nullable(),
    fornitore: z.string().nullable(),
    registrazioneId: z.uuid().nullable(),
    ricevutoIl: z.iso.datetime({ offset: true }),
    esaurito: z.boolean(),
    /** F-206: lotto bloccato (richiamo o sospetto): non si usa in produzione né in preparazioni. */
    bloccato: z.boolean(),
    motivoBlocco: z.string().nullable(),
  })
  .meta({ id: 'Lotto' });
export type Lotto = z.infer<typeof schemaLotto>;
export const schemaElencoLotti = z.object({ lotti: z.array(schemaLotto) });
export const schemaFiltriLotti = z.object({
  giacenza: z.stringbool().optional(),
  materiaPrimaId: z.uuid().optional(),
  /** F-143: ricerca per parte del codice del lotto. */
  codice: testo(80).min(1).optional(),
});

/** F-140: DDT fotografato al ricevimento (pagine come file della sede). */
export const schemaDatiDdt = z.object({
  numero: testo(40).min(1, { error: 'Campo obbligatorio' }),
  data: z.iso.date(),
  /** Vuoto: il fornitore del ricevimento. */
  fornitoreId: z.uuid().nullable().optional(),
  registrazioneId: z.uuid().nullable().optional(),
  pagine: z.array(z.uuid()).min(1, { error: 'Almeno una pagina' }).max(20),
  note: testo(500).nullable().optional(),
});
export type DatiDdt = z.input<typeof schemaDatiDdt>;

export const schemaDdt = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    numero: z.string(),
    data: z.iso.date(),
    fornitoreId: z.uuid().nullable(),
    fornitore: z.string().nullable(),
    registrazioneId: z.uuid().nullable(),
    pagine: z.array(z.uuid()),
    note: z.string().nullable(),
  })
  .meta({ id: 'Ddt' });
export type Ddt = z.infer<typeof schemaDdt>;
export const schemaElencoDdt = z.object({ ddt: z.array(schemaDdt) });
export const schemaFiltriDdt = z.object({
  fornitoreId: z.uuid().optional(),
  numero: testo(40).optional(),
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
  registrazioneId: z.uuid().optional(),
});

// Le ricette (F-142) sono in `ricette.ts` (modulo della corsia B, F-300).

/** F-142: ingrediente usato: un lotto ricevuto oppure un'altra preparazione della sede. */
export const schemaIngredienteUsato = z.union([
  z.object({ lottoId: z.uuid() }),
  z.object({ preparazioneId: z.uuid() }),
]);
export const schemaDatiPreparazione = z.object({
  ricettaId: z.uuid().nullable().optional(),
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  preparataIl: z.iso.datetime({ offset: true }),
  ingredienti: z.array(schemaIngredienteUsato).min(1, { error: 'Almeno un ingrediente' }).max(50),
  quantita: z.number().positive().max(1_000_000).nullable().optional(),
  unita: testo(20).nullable().optional(),
  note: testo(500).nullable().optional(),
});
export type DatiPreparazione = z.input<typeof schemaDatiPreparazione>;

export const schemaIngredientePreparazione = z.object({
  lottoId: z.uuid().nullable(),
  codiceLotto: z.string().nullable(),
  materia: z.string().nullable(),
  scadenza: z.iso.date().nullable(),
  fornitore: z.string().nullable(),
  preparazioneId: z.uuid().nullable(),
  preparazione: z.string().nullable(),
  lottoInterno: z.string().nullable(),
});
export const schemaPreparazione = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    nome: z.string(),
    ricetta: z.string().nullable(),
    lottoInterno: z.string(),
    preparataIl: z.iso.datetime({ offset: true }),
    quantita: z.number().nullable(),
    unita: z.string().nullable(),
    note: z.string().nullable(),
    operatore: z.string(),
    ingredienti: z.array(schemaIngredientePreparazione),
  })
  .meta({ id: 'Preparazione' });
export type Preparazione = z.infer<typeof schemaPreparazione>;
export const schemaVocePreparazione = schemaPreparazione
  .omit({ ingredienti: true })
  .extend({ numeroIngredienti: z.number().int() });
export const schemaElencoPreparazioni = z.object({
  preparazioni: z.array(schemaVocePreparazione),
});

/** F-143: preparazione collegata nella catena, con la distanza dall'origine (1 = diretta). */
export const schemaPreparazioneCollegata = z.object({
  id: z.uuid(),
  nome: z.string(),
  lottoInterno: z.string(),
  preparataIl: z.iso.datetime({ offset: true }),
  livello: z.number().int(),
});
export type PreparazioneCollegata = z.infer<typeof schemaPreparazioneCollegata>;
export const schemaLottoCollegato = z.object({
  id: z.uuid(),
  codice: z.string(),
  materia: z.string(),
  scadenza: z.iso.date().nullable(),
  fornitoreId: z.uuid().nullable(),
  fornitore: z.string().nullable(),
  livello: z.number().int(),
});
export type LottoCollegato = z.infer<typeof schemaLottoCollegato>;
/**
 * F-143: tracciabilità di un lotto ricevuto o di una preparazione: a monte i lotti e le
 * preparazioni usati (vuoto per un lotto ricevuto), a valle le preparazioni che lo contengono.
 */
export const schemaTracciabilita = z
  .object({
    lotto: schemaLotto.nullable(),
    preparazione: schemaVocePreparazione.nullable(),
    aMonte: z.object({
      lotti: z.array(schemaLottoCollegato),
      preparazioni: z.array(schemaPreparazioneCollegata),
    }),
    aValle: z.array(schemaPreparazioneCollegata),
  })
  .meta({ id: 'Tracciabilita' });
export type Tracciabilita = z.infer<typeof schemaTracciabilita>;
