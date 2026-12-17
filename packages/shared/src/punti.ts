/**
 * Punti di controllo (F-028): limiti per campo, frequenza, valutazione dei valori. Nessun valore
 * di default: limiti e frequenze li definisce il consulente HACCP (Q-008). Finché mancano il
 * punto è "configurazione incompleta" e non genera controlli attesi né allarmi.
 */
import { z } from 'zod';
import type { CampoModello } from './registri.js';

/** Limite di un campo, secondo il tipo del campo. */
export const schemaLimite = z.union([
  z
    .object({ min: z.number().finite().optional(), max: z.number().finite().optional() })
    .strict()
    .refine((l) => l.min !== undefined || l.max !== undefined, {
      error: 'Indica un minimo o un massimo',
    })
    .refine((l) => l.min === undefined || l.max === undefined || l.min <= l.max, {
      error: 'Il minimo non può superare il massimo',
    }),
  z.object({ atteso: z.boolean() }).strict(),
  z.object({ ammessi: z.array(z.string().min(1)).min(1) }).strict(),
]);
export type Limite = z.infer<typeof schemaLimite>;

export const schemaLimiti = z.record(z.string(), schemaLimite);
export type LimitiPunto = z.infer<typeof schemaLimiti>;

const orario = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Orario HH:MM' });

/**
 * Frequenza: `a_evento` (es. a ogni consegna) oppure ricorrente con orari di inizio finestra nel
 * fuso Europe/Rome e durata della finestra in minuti.
 */
export const schemaFrequenza = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('a_evento') }).strict(),
  z
    .object({
      tipo: z.literal('ricorrente'),
      periodo: z.enum(['giornaliera', 'settimanale', 'mensile']),
      orari: z
        .array(orario)
        .min(1)
        .max(24)
        .refine((o) => new Set(o).size === o.length, { error: 'Orari ripetuti' }),
      /** 1 = lunedì … 7 = domenica (solo settimanale). */
      giorniSettimana: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
      /** 1…31 (solo mensile; nei mesi più corti si salta). */
      giorniMese: z.array(z.number().int().min(1).max(31)).min(1).max(31).optional(),
      finestraMinuti: z.number().int().min(1).max(1440),
    })
    .strict()
    .refine((f) => f.periodo !== 'settimanale' || f.giorniSettimana !== undefined, {
      error: 'Indica i giorni della settimana',
      path: ['giorniSettimana'],
    })
    .refine((f) => f.periodo !== 'mensile' || f.giorniMese !== undefined, {
      error: 'Indica i giorni del mese',
      path: ['giorniMese'],
    }),
]);
export type Frequenza = z.infer<typeof schemaFrequenza>;

type LimiteNumerico = Extract<Limite, { min?: number }>;
type LimiteScelte = Extract<Limite, { ammessi: string[] }>;
const eNumerico = (l: Limite): l is LimiteNumerico => !('atteso' in l) && !('ammessi' in l);
const eScelte = (l: Limite): l is LimiteScelte => 'ammessi' in l;

/** Il limite è compatibile con il tipo del campo? */
function limiteCompatibile(campo: CampoModello, limite: Limite): boolean {
  if (eNumerico(limite)) return campo.tipo === 'numero' || campo.tipo === 'durata';
  if (!eScelte(limite)) return campo.tipo === 'si_no';
  return (
    (campo.tipo === 'scelta_singola' || campo.tipo === 'scelta_multipla') &&
    limite.ammessi.every((v) => campo.opzioni.includes(v))
  );
}

/** Errori dei limiti rispetto ai campi del modello (chiavi inesistenti o tipi incompatibili). */
export function erroriLimiti(campi: readonly CampoModello[], limiti: LimitiPunto): string[] {
  const errori: string[] = [];
  for (const [chiave, limite] of Object.entries(limiti)) {
    const campo = campi.find((c) => c.chiave === chiave);
    if (!campo) errori.push(`${chiave}: campo inesistente nel modello`);
    else if (!limiteCompatibile(campo, limite))
      errori.push(`${chiave}: limite non adatto al campo`);
  }
  return errori;
}

/**
 * Configurazione completa: frequenza indicata e un limite per ogni campo numerico obbligatorio
 * (i campi numerici sono le misure: senza limite non si può dire se sono fuori limite).
 */
export function configurazioneCompleta(
  campi: readonly CampoModello[],
  limiti: LimitiPunto,
  frequenza: Frequenza | null,
): boolean {
  if (!frequenza) return false;
  return campi
    .filter((c) => c.tipo === 'numero' && c.obbligatorio)
    .every((c) => limiti[c.chiave] !== undefined);
}

export interface EsitoValutazione {
  esito: 'conforme' | 'non_conforme' | 'senza_limite';
  /** Chiavi dei campi fuori limite. */
  fuoriLimite: string[];
}

/**
 * Confronta i valori compilati con i limiti del punto di controllo. Estremi inclusi; valori
 * assenti e campi senza limite non valutati. Se nessun valore è stato confrontato con un limite
 * l'esito è `senza_limite` (F-274): dire «nei limiti» non sarebbe vero.
 */
export function valutaLimiti(
  campi: readonly CampoModello[],
  valori: Readonly<Record<string, unknown>>,
  limiti: LimitiPunto,
): EsitoValutazione {
  const fuoriLimite: string[] = [];
  let confrontati = 0;
  for (const campo of campi) {
    const limite = limiti[campo.chiave];
    const v = valori[campo.chiave];
    if (!limite || v === undefined || v === null) continue;
    let dentro: boolean;
    if (eNumerico(limite)) {
      dentro =
        typeof v === 'number' &&
        (limite.min === undefined || v >= limite.min) &&
        (limite.max === undefined || v <= limite.max);
    } else if (!eScelte(limite)) {
      dentro = v === limite.atteso;
    } else {
      const scelte = Array.isArray(v) ? v : [v];
      dentro = scelte.every((s) => typeof s === 'string' && limite.ammessi.includes(s));
    }
    confrontati += 1;
    if (!dentro) fuoriLimite.push(campo.chiave);
  }
  const esito =
    fuoriLimite.length > 0 ? 'non_conforme' : confrontati > 0 ? 'conforme' : 'senza_limite';
  return { esito, fuoriLimite };
}

const facoltativo = z.string().trim().max(40).nullable().optional();

export const schemaDatiPunto = z.object({
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  modelloId: z.uuid(),
  localeId: z.uuid().nullable().optional(),
  /** F-047: attrezzatura della stessa sede. */
  attrezzaturaId: z.uuid().nullable().optional(),
  limiti: schemaLimiti.optional(),
  frequenza: schemaFrequenza.nullable().optional(),
  apreNcAuto: z.boolean().optional(),
  /** F-050: gravità della NC automatica (una delle gravità dell'azienda). */
  gravitaNcId: z.uuid().nullable().optional(),
  azioniCorrettive: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
  puntoCriticoCodice: facoltativo,
  /** Limiti e frequenza sono valori di ESEMPIO (es. dati demo) da far definire al consulente. */
  valoriEsempio: z.boolean().optional(),
  /** F-221: chi compila deve indicare lo strumento di misura usato. */
  strumentoObbligatorio: z.boolean().optional(),
});
export type DatiPunto = z.input<typeof schemaDatiPunto>;
export const schemaModificaPunto = schemaDatiPunto
  .omit({ modelloId: true })
  .partial()
  .extend({ attivo: z.boolean().optional() });

export const schemaPunto = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    localeId: z.uuid().nullable(),
    modelloId: z.uuid(),
    /** F-047 (assente nelle risposte precedenti). */
    attrezzaturaId: z.uuid().nullable().optional(),
    nome: z.string(),
    limiti: schemaLimiti,
    frequenza: schemaFrequenza.nullable(),
    apreNcAuto: z.boolean(),
    gravitaNcId: z.uuid().nullable(),
    azioniCorrettive: z.array(z.string()),
    puntoCriticoCodice: z.string().nullable(),
    qrToken: z.string(),
    attivo: z.boolean(),
    configurato: z.boolean(),
    valoriEsempio: z.boolean(),
    /** F-221 (assente nelle risposte precedenti). */
    strumentoObbligatorio: z.boolean().optional(),
  })
  .meta({ id: 'PuntoControllo' });
export type PuntoControllo = z.infer<typeof schemaPunto>;
export const schemaElencoPunti = z.object({ punti: z.array(schemaPunto) });
export const schemaParametriPunto = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  puntoId: z.uuid(),
});

/** F-039: creazione guidata di più punti da un template (uno per apparecchio), senza limiti. */
export const schemaCreazioneGuidata = z.object({
  template: z.string().min(1),
  apparecchi: z
    .array(
      z.object({
        nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
        localeId: z.uuid().nullable().optional(),
      }),
    )
    .min(1)
    .max(30),
});
export type DatiCreazioneGuidata = z.input<typeof schemaCreazioneGuidata>;

const numeroIt = (n: number) => String(n).replace('.', ',');

/**
 * F-052: descrizione dei valori fuori limite per la NC automatica, con i limiti impostati sul
 * punto (es. "Temperatura: 6,5 °C (max 4 °C)").
 */
export function descriviFuoriLimite(
  campi: readonly CampoModello[],
  valori: Record<string, unknown>,
  limiti: LimitiPunto,
  fuoriLimite: readonly string[],
): string {
  return campi
    .filter((c) => fuoriLimite.includes(c.chiave))
    .map((c) => {
      const v = valori[c.chiave];
      const l = limiti[c.chiave];
      const unita =
        c.tipo === 'numero' && c.unita ? ` ${c.unita}` : c.tipo === 'durata' ? ' min' : '';
      const valore =
        typeof v === 'number'
          ? numeroIt(v) + unita
          : typeof v === 'boolean'
            ? v
              ? 'sì'
              : 'no'
            : Array.isArray(v)
              ? v.map(String).join(', ')
              : String(v);
      let limite = '';
      if (l && eNumerico(l)) {
        limite = [
          l.min === undefined ? null : `min ${numeroIt(l.min)}${unita}`,
          l.max === undefined ? null : `max ${numeroIt(l.max)}${unita}`,
        ]
          .filter(Boolean)
          .join(', ');
      } else if (l && eScelte(l)) limite = `ammessi: ${l.ammessi.join(', ')}`;
      else if (l && 'atteso' in l) limite = `atteso: ${l.atteso ? 'sì' : 'no'}`;
      return `${c.etichetta}: ${valore}${limite ? ` (${limite})` : ''}`;
    })
    .join('\n');
}
