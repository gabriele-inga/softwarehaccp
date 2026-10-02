/**
 * Manutenzioni (F-048): piani per attrezzatura con frequenza "ogni N giorni/settimane/mesi"
 * (nessun valore predefinito) e interventi programmati o straordinari.
 */
import { z } from 'zod';

export const UNITA_FREQUENZA_MANUTENZIONE = ['giorni', 'settimane', 'mesi'] as const;

export const schemaFrequenzaManutenzione = z.object({
  ogni: z.number().int().min(1).max(366),
  unita: z.enum(UNITA_FREQUENZA_MANUTENZIONE),
});
export type FrequenzaManutenzione = z.infer<typeof schemaFrequenzaManutenzione>;

/**
 * Data successiva a `da` (AAAA-MM-GG) secondo la frequenza. Con i mesi, se il giorno non esiste
 * nel mese di arrivo si usa l'ultimo giorno (31 gennaio + 1 mese = 28/29 febbraio).
 */
export function prossimaData(da: string, f: FrequenzaManutenzione): string {
  const [a, m, g] = da.split('-').map(Number) as [number, number, number];
  let data: Date;
  if (f.unita === 'mesi') {
    const ultimo = new Date(Date.UTC(a, m - 1 + f.ogni + 1, 0)).getUTCDate();
    data = new Date(Date.UTC(a, m - 1 + f.ogni, Math.min(g, ultimo)));
  } else {
    data = new Date(Date.UTC(a, m - 1, g + f.ogni * (f.unita === 'settimane' ? 7 : 1)));
  }
  return data.toISOString().slice(0, 10);
}

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaNuovoPianoManutenzione = z.object({
  descrizione: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
  frequenza: schemaFrequenzaManutenzione,
  prossimaIl: z.iso.date(),
  /** F-157: giorni prima della scadenza in cui il piano è "in scadenza" (vuoto: nessun avviso). */
  preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
  fornitoreId: z.uuid().nullable().optional(),
});
export type NuovoPianoManutenzione = z.input<typeof schemaNuovoPianoManutenzione>;

export const schemaModificaPianoManutenzione = schemaNuovoPianoManutenzione
  .partial()
  .extend({ attivo: z.boolean().optional() });

export const schemaPianoManutenzione = z
  .object({
    id: z.uuid(),
    attrezzaturaId: z.uuid(),
    descrizione: z.string(),
    frequenza: schemaFrequenzaManutenzione,
    prossimaIl: z.string(),
    preavvisoGiorni: z.number().int().nullable(),
    fornitoreId: z.uuid().nullable(),
    attivo: z.boolean(),
  })
  .meta({ id: 'PianoManutenzione' });
export type PianoManutenzione = z.infer<typeof schemaPianoManutenzione>;

export const schemaNuovoIntervento = z
  .object({
    tipo: z.enum(['programmata', 'straordinaria']),
    pianoId: z.uuid().nullable().optional(),
    eseguitoIl: z.iso.date(),
    eseguitoDaTesto: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
    esito: z.enum(['positivo', 'negativo']),
    note: facoltativo(2000),
    allegati: z.array(z.uuid()).max(10).optional(),
    /** Solo con esito negativo: apre una non conformità collegata. */
    apriNc: z.boolean().optional(),
  })
  .refine((v) => (v.tipo === 'programmata') === Boolean(v.pianoId), {
    error: 'Un intervento programmato richiede il piano (e solo lui)',
    path: ['pianoId'],
  })
  .refine((v) => !v.apriNc || v.esito === 'negativo', {
    error: 'La non conformità si apre solo con esito negativo',
    path: ['apriNc'],
  });
export type NuovoIntervento = z.input<typeof schemaNuovoIntervento>;

export const schemaIntervento = z
  .object({
    id: z.uuid(),
    attrezzaturaId: z.uuid(),
    pianoId: z.uuid().nullable(),
    tipo: z.enum(['programmata', 'straordinaria']),
    eseguitoIl: z.string(),
    eseguitoDaTesto: z.string(),
    esito: z.enum(['positivo', 'negativo']),
    note: z.string().nullable(),
    allegati: z.array(z.uuid()),
    ncId: z.uuid().nullable(),
  })
  .meta({ id: 'InterventoManutenzione' });
export type Intervento = z.infer<typeof schemaIntervento>;

export const schemaParametriPianoManutenzione = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  attrezzaturaId: z.uuid(),
  pianoId: z.uuid(),
});
