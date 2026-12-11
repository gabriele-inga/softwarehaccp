/**
 * Etichette interne delle preparazioni (F-103, corsia B): nome, lotto interno, data di
 * preparazione, data di massimo consumo, conservazione e allergeni. Durata e conservazione le
 * stabilisce l'operatore per ricetta: nessun valore predefinito. F-144: anche etichetta di
 * produzione e di abbattimento (operatore, lotti di origine, registrazione F-147), con i campi
 * facoltativi scelti dall'azienda.
 * Fonti: docs/ricerche/F-103-etichette-interne.md, docs/ricerche/F-144-etichette-abbattimento.md
 */
import { z } from 'zod';
import { CODICI_ALLERGENI } from './dati-normativi/allergeni-ue.js';
import { schemaFormatoStampa } from './formati-stampa.js';

export * from './dati-normativi/bonifica-parassiti.js';

const codici = z.array(z.enum(CODICI_ALLERGENI));

/**
 * F-144: campi facoltativi dell'etichetta interna, nell'ordine di stampa. Nome, lotto interno,
 * data di preparazione e data di massimo consumo ci sono sempre.
 */
export const CAMPI_ETICHETTA_INTERNA = [
  'conservazione',
  'allergeni',
  'operatore',
  'lottiOrigine',
  'abbattimento',
] as const;
export type CampoEtichettaInterna = (typeof CAMPI_ETICHETTA_INTERNA)[number];
const campi = z.array(z.enum(CAMPI_ETICHETTA_INTERNA));

export const schemaDatiImpostazioniEtichettaInterna = z.object({
  campi: campi.max(CAMPI_ETICHETTA_INTERNA.length),
});
export const schemaImpostazioniEtichettaInterna = z
  .object({ campi })
  .meta({ id: 'ImpostazioniEtichettaInterna' });
export type ImpostazioniEtichettaInterna = z.infer<typeof schemaImpostazioniEtichettaInterna>;

/** Campi nell'ordine di stampa, senza doppioni; senza impostazioni: tutti. */
export function campiEtichettaInterna(scelti: readonly string[] | null): CampoEtichettaInterna[] {
  if (scelti === null) return [...CAMPI_ETICHETTA_INTERNA];
  return CAMPI_ETICHETTA_INTERNA.filter((c) => scelti.includes(c));
}

/** F-144: dati di una registrazione «Abbattimento e bonifica» (F-147) per l'etichetta. */
export const schemaAbbattimentoEtichetta = z.object({
  registrazioneId: z.uuid(),
  prodotto: z.string().nullable(),
  lotto: z.string().nullable(),
  inizio: z.string().nullable(),
  fine: z.string().nullable(),
  temperaturaFinale: z.number().nullable(),
  esito: z.string().nullable(),
});
export type AbbattimentoEtichetta = z.infer<typeof schemaAbbattimentoEtichetta>;

const testoODato = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
/** Estrae i campi del template F-147 dai valori di una registrazione (campi mancanti: `null`). */
export function abbattimentoDaValori(
  registrazioneId: string,
  valori: Record<string, unknown>,
): AbbattimentoEtichetta {
  const t = valori['temperatura_finale'];
  return {
    registrazioneId,
    prodotto: testoODato(valori['prodotto']),
    lotto: testoODato(valori['lotto']),
    inizio: testoODato(valori['inizio']),
    fine: testoODato(valori['fine']),
    temperaturaFinale: typeof t === 'number' && Number.isFinite(t) ? t : null,
    esito: testoODato(valori['esito']),
  };
}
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
  /** F-144: registrazione di abbattimento o bonifica della stessa sede. */
  registrazioneId: z.uuid().nullable().optional(),
  /** F-145: formato di stampa attivo dell'azienda (assente o null = A4 a due colonne). */
  formatoId: z.uuid().nullable().optional(),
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
  /** F-144: chi ha fatto la preparazione e lotti usati (codici dei lotti e lotti interni). */
  preparataDa: z.string(),
  lottiOrigine: z.array(z.string()),
  abbattimento: schemaAbbattimentoEtichetta.nullable(),
  /** Campi facoltativi da stampare (impostazioni dell'azienda). */
  campi,
};

/** Proposta per la stampa: scadenza calcolata e conservazione dalla durata della ricetta. */
export const schemaPropostaEtichettaInterna = z
  .object({
    ...datiStampa,
    giorni: z.number().int().nullable(),
    /** Registrazioni di abbattimento e bonifica recenti della sede, da collegare. */
    abbattimenti: z.array(schemaAbbattimentoEtichetta),
  })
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
    /** F-145: formato usato (null = A4 a due colonne) e stampa originale se è una ristampa. */
    formato: schemaFormatoStampa.nullable(),
    ristampaDi: z.uuid().nullable(),
  })
  .meta({ id: 'EtichettaInterna' });

/**
 * F-145: ristampa di una stampa del registro: stessi dati registrati (scadenza, conservazione,
 * abbattimento), copie e formato a scelta (formato assente = lo stesso della stampa originale).
 */
export const schemaRichiestaRistampaEtichetta = z.object({
  copie: z.number().int().min(1).max(COPIE_MAX_ETICHETTA_INTERNA),
  formatoId: z.uuid().nullable().optional(),
});
export type RichiestaRistampaEtichetta = z.input<typeof schemaRichiestaRistampaEtichetta>;
export type EtichettaInterna = z.infer<typeof schemaEtichettaInterna>;

/** Voce del registro delle stampe (senza i dati ricalcolati solo alla stampa). */
export const schemaVoceRegistroEtichette = schemaEtichettaInterna
  .omit({
    contiene: true,
    tracce: true,
    completo: true,
    preparataDa: true,
    lottiOrigine: true,
    abbattimento: true,
    campi: true,
    formato: true,
  })
  .extend({ registrazioneId: z.uuid().nullable(), formatoId: z.uuid().nullable() });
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
