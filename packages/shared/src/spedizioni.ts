/**
 * Clienti delle spedizioni e spedizioni dei lotti di produzione (F-205). I clienti sono i
 * destinatari della merce (non le aziende seguite dal consulente, F-023): email e telefono
 * servono a contattarli in caso di ritiro o richiamo (F-206, F-244). Ogni riga spedita scala il
 * residuo del lotto di produzione; un lotto bloccato, richiamato o esaurito non si spedisce.
 */
import { z } from 'zod';
import type { ColonnaCsv } from './csv-tabella.js';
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

// ── F-279: CSV dei clienti (stesse colonne in export e in import) ──

/** «Spedizioni» e «Attivo» escono nell'export ma l'import le ignora (dati del programma). */
export const COLONNE_CSV_CLIENTI_SPEDIZIONI = [
  { intestazione: 'Ragione sociale', campo: 'ragioneSociale' },
  { intestazione: 'Partita IVA / codice fiscale', campo: 'partitaIva' },
  { intestazione: 'Indirizzo', campo: 'indirizzo' },
  { intestazione: 'CAP', campo: 'cap' },
  { intestazione: 'Città', campo: 'citta' },
  { intestazione: 'Provincia', campo: 'provincia' },
  { intestazione: 'Nazione', campo: 'nazione' },
  { intestazione: 'Email', campo: 'email' },
  { intestazione: 'Telefono', campo: 'telefono' },
  { intestazione: 'Referente', campo: 'referente' },
  { intestazione: 'Note', campo: 'note' },
  { intestazione: 'Spedizioni', campo: null },
  { intestazione: 'Attivo', campo: null },
] as const satisfies readonly ColonnaCsv[];

interface IdentitaCliente {
  ragioneSociale: string;
  partitaIva?: string | null | undefined;
}
const chiaveIva = (p: string) => p.replace(/[\s.-]/g, '').toUpperCase();
const chiaveRagione = (n: string) => n.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it');

/** Chiave di una riga del file: la partita IVA se c'è, altrimenti la ragione sociale. */
export const chiaviClienteCsv = (c: IdentitaCliente): string[] => [
  c.partitaIva ? `iva:${chiaveIva(c.partitaIva)}` : `nome:${chiaveRagione(c.ragioneSociale)}`,
];

/**
 * Riconosce un cliente già in anagrafica: per partita IVA; se la riga non ce l'ha, per ragione
 * sociale; se ce l'ha ma nessuno la usa, per ragione sociale tra i clienti senza partita IVA
 * (così il file la completa). Stessa ragione sociale con partite IVA diverse = clienti diversi.
 */
export function indiceClientiCsv<T extends IdentitaCliente>(
  esistenti: readonly T[],
): (c: IdentitaCliente) => T | undefined {
  const perIva = new Map<string, T>();
  const perNome = new Map<string, T>();
  const senzaIva = new Map<string, T>();
  for (const e of esistenti) {
    const nome = chiaveRagione(e.ragioneSociale);
    if (e.partitaIva) {
      if (!perIva.has(chiaveIva(e.partitaIva))) perIva.set(chiaveIva(e.partitaIva), e);
    } else if (!senzaIva.has(nome)) senzaIva.set(nome, e);
    if (!perNome.has(nome)) perNome.set(nome, e);
  }
  return (c) => {
    const nome = chiaveRagione(c.ragioneSociale);
    if (!c.partitaIva) return perNome.get(nome);
    return perIva.get(chiaveIva(c.partitaIva)) ?? senzaIva.get(nome);
  };
}
