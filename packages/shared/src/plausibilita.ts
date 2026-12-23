/**
 * F-400 (collaudo B-01, B-02): controllo di plausibilità dei valori prima del salvataggio.
 *
 * NON sono limiti HACCP: quelli li decide il consulente sui punti di controllo. Qui ci sono solo
 * - limiti fisici (sotto lo zero assoluto, percentuali fuori da 0–100): valore impossibile;
 * - intervalli larghi per riconoscere un errore di battitura (−40 °C in un frigo, 999 °C in una
 *   bonifica, una scadenza nel 2076): valore insolito, che l'utente può confermare.
 */
// Solo tipi da registri.ts: registri.ts usa `valoreImpossibile` (niente import circolari).
import { z } from 'zod';
import type { CampoModello } from './registri.js';

const ORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Zero assoluto in gradi Celsius (limite fisico). */
export const ZERO_ASSOLUTO_C = -273.15;

export interface Intervallo {
  min: number;
  max: number;
}

/**
 * Intervalli di plausibilità delle temperature (°C) per template di registro: oltre questi il
 * valore è «insolito» e chiede una conferma, non viene rifiutato.
 * ESEMPIO – valore dimostrativo: intervalli larghi per gli errori di battitura, non limiti critici.
 */
export const PLAUSIBILITA_TEMPERATURA: Readonly<Record<string, Intervallo>> = {
  // ESEMPIO – valore dimostrativo (frigoriferi e congelatori)
  temperatura: { min: -35, max: 30 },
  // ESEMPIO – valore dimostrativo (merce all'arrivo, anche calda)
  ricevimento: { min: -35, max: 95 },
  // ESEMPIO – valore dimostrativo (temperatura al cuore del prodotto)
  cottura_raffreddamento: { min: -35, max: 120 },
  // ESEMPIO – valore dimostrativo
  abbattimento: { min: -60, max: 120 },
  // ESEMPIO – valore dimostrativo
  scongelamento: { min: -35, max: 40 },
  // ESEMPIO – valore dimostrativo
  mantenimento: { min: -35, max: 120 },
  // ESEMPIO – valore dimostrativo
  trasporto: { min: -35, max: 95 },
};
/** ESEMPIO – valore dimostrativo: temperature dei registri personalizzati (anche forni e fritture). */
export const PLAUSIBILITA_TEMPERATURA_ALTRI: Intervallo = { min: -60, max: 300 };

/**
 * Date plausibili attorno a oggi, in giorni (scadenze, DDT, prelievi).
 * ESEMPIO – valore dimostrativo: oltre due anni fa o oltre cinque anni avanti chiede conferma.
 */
export const PLAUSIBILITA_DATE = { giorniPrima: 730, giorniDopo: 1825 } as const;

/**
 * F-407: chiavi degli intervalli che l'azienda può cambiare (tabella `intervallo_plausibilita`):
 * i template di registro (temperature in °C), `altri` (registri personalizzati) e `date`
 * (giorni rispetto a oggi: `min` negativo = giorni prima, `max` = giorni dopo).
 */
export const CHIAVI_PLAUSIBILITA = [
  'temperatura',
  'ricevimento',
  'cottura_raffreddamento',
  'abbattimento',
  'scongelamento',
  'mantenimento',
  'trasporto',
  'altri',
  'date',
] as const;
export type ChiavePlausibilita = (typeof CHIAVI_PLAUSIBILITA)[number];
export type IntervalliPlausibilita = Readonly<Record<ChiavePlausibilita, Intervallo>>;

/** F-407: intervalli di esempio (quelli di F-400), usati dove l'azienda non ha scelto. */
export const ESEMPI_PLAUSIBILITA: IntervalliPlausibilita = {
  temperatura: PLAUSIBILITA_TEMPERATURA.temperatura ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  ricevimento: PLAUSIBILITA_TEMPERATURA.ricevimento ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  cottura_raffreddamento:
    PLAUSIBILITA_TEMPERATURA.cottura_raffreddamento ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  abbattimento: PLAUSIBILITA_TEMPERATURA.abbattimento ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  scongelamento: PLAUSIBILITA_TEMPERATURA.scongelamento ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  mantenimento: PLAUSIBILITA_TEMPERATURA.mantenimento ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  trasporto: PLAUSIBILITA_TEMPERATURA.trasporto ?? PLAUSIBILITA_TEMPERATURA_ALTRI,
  altri: PLAUSIBILITA_TEMPERATURA_ALTRI,
  date: { min: -PLAUSIBILITA_DATE.giorniPrima, max: PLAUSIBILITA_DATE.giorniDopo },
};

const eChiave = (k: string): k is ChiavePlausibilita =>
  (CHIAVI_PLAUSIBILITA as readonly string[]).includes(k);

/** F-407: intervalli dell'azienda; dove `min`/`max` sono vuoti vale l'esempio. */
export function intervalliPlausibilita(
  righe: readonly { chiave: string; min: number | null; max: number | null }[],
): IntervalliPlausibilita {
  const r: Record<ChiavePlausibilita, Intervallo> = { ...ESEMPI_PLAUSIBILITA };
  for (const x of righe)
    if (eChiave(x.chiave) && x.min !== null && x.max !== null)
      r[x.chiave] = { min: x.min, max: x.max };
  return r;
}

/** Valore assoluto massimo di un estremo (colonna numeric(8,1)). */
const MASSIMO_ESTREMO = 100_000;
/** Giorni massimi per le date (100 anni). */
const GIORNI_MASSIMI = 36_500;

/** Al massimo un decimale (1,1 × 10 = 11,000000000000002: tolleranza). */
const unDecimale = (x: number) => Math.abs(x * 10 - Math.round(x * 10)) < 1e-6;

const estremo = z
  .number({ error: 'Numero non valido' })
  .min(-MASSIMO_ESTREMO, { error: 'Numero troppo grande' })
  .max(MASSIMO_ESTREMO, { error: 'Numero troppo grande' })
  .nullable();

const schemaVoceModifica = z
  .object({ chiave: z.enum(CHIAVI_PLAUSIBILITA), min: estremo, max: estremo })
  .superRefine((v, ctx) => {
    if (v.min === null && v.max === null) return;
    if (v.min === null || v.max === null) {
      ctx.addIssue({ code: 'custom', message: 'Scrivi sia il minimo sia il massimo' });
      return;
    }
    if (v.min >= v.max)
      ctx.addIssue({ code: 'custom', message: 'Il minimo deve essere sotto il massimo' });
    if (v.chiave === 'date') {
      if (!Number.isInteger(v.min) || !Number.isInteger(v.max))
        ctx.addIssue({ code: 'custom', message: 'I giorni sono numeri interi' });
      if (v.min > 0 || v.max < 0 || v.min < -GIORNI_MASSIMI || v.max > GIORNI_MASSIMI)
        ctx.addIssue({
          code: 'custom',
          message: `Giorni prima e dopo oggi tra 0 e ${String(GIORNI_MASSIMI)}`,
        });
    } else {
      if (!unDecimale(v.min) || !unDecimale(v.max))
        ctx.addIssue({ code: 'custom', message: 'Al massimo 1 decimale' });
      if (v.min < ZERO_ASSOLUTO_C)
        ctx.addIssue({ code: 'custom', message: 'Il minimo è sotto lo zero assoluto' });
    }
  });

/** F-407: modifica degli intervalli (`min` e `max` vuoti = torna al valore di esempio). */
export const schemaModificaPlausibilita = z.object({
  voci: z
    .array(schemaVoceModifica)
    .min(1)
    .max(CHIAVI_PLAUSIBILITA.length)
    .refine((r) => new Set(r.map((x) => x.chiave)).size === r.length, {
      error: 'Intervallo ripetuto',
    }),
});
export type ModificaPlausibilita = z.infer<typeof schemaModificaPlausibilita>;

const schemaIntervallo = z.object({ min: z.number(), max: z.number() });

export const schemaVocePlausibilita = z.object({
  chiave: z.enum(CHIAVI_PLAUSIBILITA),
  /** Intervallo di esempio (F-400). */
  esempio: schemaIntervallo,
  /** Intervallo scelto dall'azienda; `null` = vale l'esempio. */
  azienda: schemaIntervallo.nullable(),
  aggiornatoIl: z.string().nullable(),
});
export type VocePlausibilita = z.infer<typeof schemaVocePlausibilita>;

export const schemaPlausibilita = z.object({ voci: z.array(schemaVocePlausibilita) });
export type Plausibilita = z.infer<typeof schemaPlausibilita>;

/** F-407: intervalli in uso a partire dalla risposta dell'api (esempi se manca). */
export function intervalliDaVoci(p: Plausibilita | undefined): IntervalliPlausibilita {
  return intervalliPlausibilita(
    (p?.voci ?? []).map((v) => ({
      chiave: v.chiave,
      min: v.azienda?.min ?? null,
      max: v.azienda?.max ?? null,
    })),
  );
}

export type AvvisoPlausibilita =
  | { campo: string; gravita: 'impossibile'; motivo: 'zeroAssoluto' | 'percentuale' }
  | { campo: string; gravita: 'insolito'; motivo: 'intervallo'; min: number; max: number }
  | { campo: string; gravita: 'insolito'; motivo: 'dataLontana' }
  | { campo: string; gravita: 'insolito'; motivo: 'fineGiornoDopo' };

/** Unità di temperatura in gradi Celsius («°C», «° C», «gradi»). */
export const unitaCelsius = (unita: string | undefined) =>
  unita !== undefined && /^\s*(°\s*c|gradi)/i.test(unita);
/** Unità percentuale («%», «% composti polari»). */
export const unitaPercentuale = (unita: string | undefined) =>
  unita !== undefined && unita.trim().startsWith('%');

/** Limite fisico di un valore numerico: motivo se è impossibile, altrimenti `null`. */
export function valoreImpossibile(
  campo: CampoModello,
  valore: number,
): 'zeroAssoluto' | 'percentuale' | null {
  if (campo.tipo !== 'numero') return null;
  if (unitaCelsius(campo.unita) && valore < ZERO_ASSOLUTO_C) return 'zeroAssoluto';
  if (unitaPercentuale(campo.unita) && (valore < 0 || valore > 100)) return 'percentuale';
  return null;
}

const giorno = (iso: string) =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/**
 * Data (AAAA-MM-GG, anche con l'ora) lontana da oggi oltre l'intervallo `date` dell'azienda
 * (F-407; di esempio `PLAUSIBILITA_DATE`).
 */
export function dataLontana(
  data: string,
  oggi: string,
  intervalli: IntervalliPlausibilita = ESEMPI_PLAUSIBILITA,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}/.test(data)) return false;
  const giorni = (giorno(data) - giorno(oggi)) / 86_400_000;
  return giorni < intervalli.date.min || giorni > intervalli.date.max;
}

/**
 * Avvisi di plausibilità dei valori di una compilazione. `template` è il codice del template di
 * sistema da cui viene il modello (sceglie l'intervallo delle temperature); `oggi` è AAAA-MM-GG;
 * `intervalli` sono quelli dell'azienda (F-407), di esempio se mancano.
 */
export function controllaPlausibilita(
  campi: readonly CampoModello[],
  valori: Readonly<Record<string, unknown>>,
  {
    oggi,
    template,
    intervalli = ESEMPI_PLAUSIBILITA,
  }: {
    oggi: string;
    template?: string | null | undefined;
    intervalli?: IntervalliPlausibilita | undefined;
  },
): AvvisoPlausibilita[] {
  const avvisi: AvvisoPlausibilita[] = [];
  for (const c of campi) {
    const v = valori[c.chiave];
    if (c.tipo === 'numero' && typeof v === 'number') {
      const impossibile = valoreImpossibile(c, v);
      if (impossibile) {
        avvisi.push({ campo: c.chiave, gravita: 'impossibile', motivo: impossibile });
        continue;
      }
      if (unitaCelsius(c.unita)) {
        const chiave = template && template !== 'date' && eChiave(template) ? template : 'altri';
        const i = intervalli[chiave];
        if (v < i.min || v > i.max)
          avvisi.push({ campo: c.chiave, gravita: 'insolito', motivo: 'intervallo', ...i });
      }
    } else if ((c.tipo === 'data' || c.tipo === 'data_ora') && typeof v === 'string') {
      if (dataLontana(v, oggi, intervalli))
        avvisi.push({ campo: c.chiave, gravita: 'insolito', motivo: 'dataLontana' });
    } else if (c.tipo === 'durata') {
      // Con i soli orari una fine prima dell'inizio vale per il giorno dopo (F-045): si chiede.
      const [da, a] = [valori[c.da], valori[c.a]];
      if (typeof da === 'string' && typeof a === 'string' && ORA.test(da) && ORA.test(a) && a < da)
        avvisi.push({ campo: c.a, gravita: 'insolito', motivo: 'fineGiornoDopo' });
    }
  }
  return avvisi;
}
