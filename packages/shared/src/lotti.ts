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
});
export type RigaLotto = z.input<typeof schemaRigaLotto>;
export const schemaNuoviLotti = z.object({ righe: z.array(schemaRigaLotto).min(1).max(50) });

export const schemaLotto = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    materiaPrimaId: z.uuid(),
    materia: z.string(),
    codice: z.string(),
    scadenza: z.iso.date().nullable(),
    tipoScadenza: z.enum(TIPI_SCADENZA_LOTTO).nullable(),
    quantita: z.number().nullable(),
    unita: z.string().nullable(),
    fornitoreId: z.uuid().nullable(),
    fornitore: z.string().nullable(),
    registrazioneId: z.uuid().nullable(),
    ricevutoIl: z.iso.datetime({ offset: true }),
    esaurito: z.boolean(),
  })
  .meta({ id: 'Lotto' });
export type Lotto = z.infer<typeof schemaLotto>;
export const schemaElencoLotti = z.object({ lotti: z.array(schemaLotto) });
export const schemaFiltriLotti = z.object({
  giacenza: z.stringbool().optional(),
  materiaPrimaId: z.uuid().optional(),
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
