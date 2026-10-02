/**
 * Cruscotto (F-072, docs/07 W-03). Gli indicatori misurano il completamento dei controlli
 * configurati, non la conformità normativa (Q-025).
 */
import { z } from 'zod';
import { schemaGravita } from './nc.js';

export const PERIODI_DASHBOARD = ['oggi', '7g', '30g'] as const;
export type PeriodoDashboard = (typeof PERIODI_DASHBOARD)[number];
/** Giorni di calendario del periodo, oggi compreso. */
export const GIORNI_PERIODO: Record<PeriodoDashboard, number> = { oggi: 1, '7g': 7, '30g': 30 };

/**
 * F-073 (Q-025): indice di completamento = controlli eseguiti **nella finestra** / controlli
 * attesi, in percentuale intera (arrotondata per difetto: 99,9 % non diventa 100 %). `null` se
 * non c'erano controlli attesi. Le registrazioni tardive si contano a parte, non nell'indice.
 */
export function indiceCompletamento(attesi: number, inFinestra: number): number | null {
  if (attesi <= 0) return null;
  return Math.floor((Math.min(inFinestra, attesi) * 100) / attesi);
}

export const schemaDashboard = z
  .object({
    periodo: z.enum(PERIODI_DASHBOARD),
    dal: z.iso.date(),
    attesi: z.number().int(),
    eseguiti: z.number().int(),
    mancati: z.number().int(),
    /** F-073: eseguiti entro la finestra e con inserimento tardivo. */
    inFinestra: z.number().int(),
    tardivi: z.number().int(),
    indice: z.number().int().min(0).max(100).nullable(),
    fuoriLimite: z.number().int(),
    ncAperte: z.array(z.object({ gravita: schemaGravita.nullable(), n: z.number().int() })),
    /** Documenti e manutenzioni (F-157); `null` se chi chiede non legge né gli uni né le altre. */
    inScadenza: z.number().int().nullable(),
    /** `null` se chi chiede non legge la configurazione dei registri. */
    puntiIncompleti: z.number().int().nullable(),
  })
  .meta({ id: 'Dashboard' });
export type Dashboard = z.infer<typeof schemaDashboard>;

/** F-074: andamento storico per giorno, settimana (da lunedì) o mese, nel fuso Europe/Rome. */
export const GRANULARITA_ANDAMENTO = ['giorno', 'settimana', 'mese'] as const;
export type GranularitaAndamento = (typeof GRANULARITA_ANDAMENTO)[number];
/** Intervalli mostrati per granularità (parametro di visualizzazione, non un valore HACCP). */
export const INTERVALLI_ANDAMENTO: Record<GranularitaAndamento, number> = {
  giorno: 30,
  settimana: 12,
  mese: 12,
};

const utc = (data: string) => {
  const [a, m, g] = data.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(a, m - 1, g));
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Primo giorno (`YYYY-MM-DD`) dell'intervallo che contiene la data locale `data`. */
export function inizioIntervallo(data: string, g: GranularitaAndamento): string {
  const d = utc(data);
  if (g === 'mese') return `${data.slice(0, 7)}-01`;
  if (g === 'settimana') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
}

/** Inizi degli ultimi `n` intervalli fino a quello di `oggi` compreso, dal più vecchio. */
export function intervalliAndamento(oggi: string, g: GranularitaAndamento, n: number): string[] {
  const ultimo = utc(inizioIntervallo(oggi, g));
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(ultimo);
    const passi = n - 1 - i;
    if (g === 'giorno') d.setUTCDate(d.getUTCDate() - passi);
    else if (g === 'settimana') d.setUTCDate(d.getUTCDate() - 7 * passi);
    else d.setUTCMonth(d.getUTCMonth() - passi);
    return iso(d);
  });
}

export const schemaAndamento = z
  .object({
    granularita: z.enum(GRANULARITA_ANDAMENTO),
    serie: z.array(
      z.object({
        /** Primo giorno dell'intervallo. */
        inizio: z.iso.date(),
        attesi: z.number().int(),
        inFinestra: z.number().int(),
        indice: z.number().int().min(0).max(100).nullable(),
        ncAperte: z.number().int(),
        ncChiuse: z.number().int(),
        fuoriLimite: z.number().int(),
      }),
    ),
  })
  .meta({ id: 'Andamento' });
export type Andamento = z.infer<typeof schemaAndamento>;

/** F-075: cruscotto aggregato, una riga per ogni sede accessibile con `dashboard` in lettura. */
export const schemaDashboardSedi = z
  .object({
    periodo: z.enum(PERIODI_DASHBOARD),
    dal: z.iso.date(),
    sedi: z.array(
      z.object({
        sedeId: z.uuid(),
        nome: z.string(),
        attesi: z.number().int(),
        inFinestra: z.number().int(),
        indice: z.number().int().min(0).max(100).nullable(),
        mancati: z.number().int(),
        fuoriLimite: z.number().int(),
        ncAperte: z.number().int(),
      }),
    ),
  })
  .meta({ id: 'DashboardSedi' });
export type DashboardSedi = z.infer<typeof schemaDashboardSedi>;
