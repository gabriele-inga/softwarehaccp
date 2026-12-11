/**
 * Etichette interne delle preparazioni (F-103, corsia B): nome, lotto interno, data di
 * preparazione, data di massimo consumo, conservazione e allergeni. Durata e conservazione le
 * stabilisce l'operatore per ricetta: nessun valore predefinito.
 * Fonte: docs/ricerche/F-103-etichette-interne.md
 */
import { z } from 'zod';
import { CODICI_ALLERGENI } from './dati-normativi/allergeni-ue.js';

const codici = z.array(z.enum(CODICI_ALLERGENI));
const conservazione = z.string().trim().max(120);
const data = z.iso.date();

/** Limite tecnico della durata interna (10 anni), non un valore normativo. */
export const GIORNI_MAX_DURATA_INTERNA = 3650;
/** Copie massime per una stampa (limite tecnico). */
export const COPIE_MAX_ETICHETTA_INTERNA = 100;

export const schemaDatiDurataInterna = z.object({
  giorni: z.number().int().min(0).max(GIORNI_MAX_DURATA_INTERNA).nullable(),
  conservazione: conservazione.nullable(),
});
export type DatiDurataInterna = z.input<typeof schemaDatiDurataInterna>;

export const schemaDurataInterna = z
  .object({
    ricettaId: z.uuid(),
    giorni: z.number().int().nullable(),
    conservazione: z.string().nullable(),
  })
  .meta({ id: 'DurataInterna' });
export type DurataInterna = z.infer<typeof schemaDurataInterna>;

/**
 * Stampa: senza `scadenza` si usa quella calcolata dalla durata della ricetta, con `null` lo
 * spazio resta da compilare a mano; lo stesso per `conservazione`.
 */
export const schemaRichiestaEtichettaInterna = z.object({
  copie: z.number().int().min(1).max(COPIE_MAX_ETICHETTA_INTERNA),
  scadenza: data.nullable().optional(),
  conservazione: conservazione.nullable().optional(),
});
export type RichiestaEtichettaInterna = z.input<typeof schemaRichiestaEtichettaInterna>;

const datiStampa = {
  preparazioneId: z.uuid(),
  nome: z.string(),
  lottoInterno: z.string(),
  preparataIl: z.string(),
  scadenza: data.nullable(),
  conservazione: z.string().nullable(),
  contiene: codici,
  tracce: codici,
  /** Falso se la preparazione non ha ricetta o se qualche materia prima non ha gli allergeni. */
  completo: z.boolean(),
};

/** Proposta per la stampa: scadenza calcolata e conservazione dalla durata della ricetta. */
export const schemaPropostaEtichettaInterna = z
  .object({ ...datiStampa, giorni: z.number().int().nullable() })
  .meta({ id: 'PropostaEtichettaInterna' });
export type PropostaEtichettaInterna = z.infer<typeof schemaPropostaEtichettaInterna>;

export const schemaEtichettaInterna = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    ...datiStampa,
    copie: z.number().int(),
    operatore: z.string(),
    stampataIl: z.string(),
  })
  .meta({ id: 'EtichettaInterna' });
export type EtichettaInterna = z.infer<typeof schemaEtichettaInterna>;

/** Voce del registro delle stampe (senza allergeni, ricalcolati solo alla stampa). */
export const schemaVoceRegistroEtichette = schemaEtichettaInterna.omit({
  contiene: true,
  tracce: true,
  completo: true,
});
export type VoceRegistroEtichette = z.infer<typeof schemaVoceRegistroEtichette>;
export const schemaRegistroEtichetteInterne = z.object({
  etichette: z.array(schemaVoceRegistroEtichette),
});

/** Data di massimo consumo: giorno di preparazione (`AAAA-MM-GG`) più la durata in giorni. */
export function scadenzaInterna(giornoPreparazione: string, giorni: number | null): string | null {
  if (giorni === null) return null;
  const [anno, mese, giorno] = giornoPreparazione.split('-').map(Number) as [
    number,
    number,
    number,
  ];
  return new Date(Date.UTC(anno, mese - 1, giorno + giorni)).toISOString().slice(0, 10);
}
