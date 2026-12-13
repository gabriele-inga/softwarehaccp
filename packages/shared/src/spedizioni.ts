/**
 * Clienti delle spedizioni e spedizioni dei lotti di produzione (F-205). I clienti sono i
 * destinatari della merce (non le aziende seguite dal consulente, F-023): email e telefono
 * servono a contattarli in caso di ritiro o richiamo (F-206, F-244). Ogni riga spedita scala il
 * residuo del lotto di produzione; un lotto bloccato, richiamato o esaurito non si spedisce.
 */
import { z } from 'zod';
import { UNITA_LOTTO_PRODUZIONE } from './lotti-produzione.js';

const testo = (max: number) => z.string().trim().max(max);
const facoltativo = (max: number) =>
  testo(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaDatiClienteSpedizioni = z.object({
  ragioneSociale: testo(200).min(1, { error: 'Campo obbligatorio' }),
  /** Partita IVA o codice fiscale, anche esteri: nessun controllo di formato. */
  partitaIva: facoltativo(30),
  indirizzo: facoltativo(200),
  cap: facoltativo(12),
  citta: facoltativo(100),
  provincia: facoltativo(40),
  nazione: facoltativo(60),
  email: z
    .union([z.literal(''), z.email({ error: 'Email non valida' })])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  telefono: facoltativo(40),
  referente: facoltativo(120),
  note: facoltativo(2000),
});
export type DatiClienteSpedizioni = z.input<typeof schemaDatiClienteSpedizioni>;

/** Modifica: gli stessi campi, tutti facoltativi, più l'attivazione. */
export const schemaModificaClienteSpedizioni = schemaDatiClienteSpedizioni.partial().extend({
  attivo: z.boolean().optional(),
});
export type ModificaClienteSpedizioni = z.input<typeof schemaModificaClienteSpedizioni>;

export const schemaClienteSpedizioni = z
  .object({
    id: z.uuid(),
    ragioneSociale: z.string(),
    partitaIva: z.string().nullable(),
    indirizzo: z.string().nullable(),
    cap: z.string().nullable(),
    citta: z.string().nullable(),
    provincia: z.string().nullable(),
    nazione: z.string().nullable(),
    email: z.string().nullable(),
    telefono: z.string().nullable(),
    referente: z.string().nullable(),
    note: z.string().nullable(),
    attivo: z.boolean(),
    /** Spedizioni registrate al cliente (in tutte le sedi in ambito). */
    spedizioni: z.number(),
  })
  .meta({ id: 'ClienteSpedizioni' });
export type ClienteSpedizioni = z.infer<typeof schemaClienteSpedizioni>;

export const schemaElencoClientiSpedizioni = z.object({
  clienti: z.array(schemaClienteSpedizioni),
});

export const schemaFiltriClientiSpedizioni = z.object({
  cerca: z.string().trim().min(1).max(80).optional(),
  /** Anche i disattivati (predefinito: solo gli attivi). */
  tutti: z.stringbool().optional(),
});

const quantita = z.number().positive().max(1_000_000);

export const schemaDatiSpedizione = z.object({
  clienteId: z.uuid(),
  speditaIl: z.iso.date(),
  /** Numero del documento di trasporto (DDT) o della fattura accompagnatoria. */
  documento: facoltativo(60),
  note: facoltativo(500),
  righe: z
    .array(z.object({ lottoProduzioneId: z.uuid(), quantita }))
    .min(1, { error: 'Indica almeno un lotto' })
    .max(50),
});
export type DatiSpedizione = z.input<typeof schemaDatiSpedizione>;

export const schemaRigaSpedizione = z.object({
  lottoProduzioneId: z.uuid(),
  codice: z.string(),
  prodotto: z.string(),
  scadenza: z.iso.date().nullable(),
  quantita: z.number(),
  unita: z.enum(UNITA_LOTTO_PRODUZIONE),
});
export type RigaSpedizione = z.infer<typeof schemaRigaSpedizione>;

export const schemaSpedizione = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    clienteId: z.uuid(),
    cliente: z.string(),
    citta: z.string().nullable(),
    speditaIl: z.iso.date(),
    documento: z.string().nullable(),
    note: z.string().nullable(),
    operatore: z.string(),
    righe: z.array(schemaRigaSpedizione),
  })
  .meta({ id: 'Spedizione' });
export type Spedizione = z.infer<typeof schemaSpedizione>;

export const schemaElencoSpedizioni = z.object({ spedizioni: z.array(schemaSpedizione) });

export const schemaFiltriSpedizioni = z.object({
  cerca: z.string().trim().min(1).max(80).optional(),
  clienteId: z.uuid().optional(),
  lottoProduzioneId: z.uuid().optional(),
  dal: z.iso.date().optional(),
  al: z.iso.date().optional(),
});
export type FiltriSpedizioni = z.infer<typeof schemaFiltriSpedizioni>;
