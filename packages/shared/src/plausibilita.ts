/**
 * F-400 (collaudo B-01, B-02): controllo di plausibilità dei valori prima del salvataggio.
 *
 * NON sono limiti HACCP: quelli li decide il consulente sui punti di controllo. Qui ci sono solo
 * - limiti fisici (sotto lo zero assoluto, percentuali fuori da 0–100): valore impossibile;
 * - intervalli larghi per riconoscere un errore di battitura (−40 °C in un frigo, 999 °C in una
 *   bonifica, una scadenza nel 2076): valore insolito, che l'utente può confermare.
 */
// Solo tipi da registri.ts: registri.ts usa `valoreImpossibile` (niente import circolari).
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

/** Data (AAAA-MM-GG, anche con l'ora) lontana da oggi oltre `PLAUSIBILITA_DATE`. */
export function dataLontana(data: string, oggi: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}/.test(data)) return false;
  const giorni = (giorno(data) - giorno(oggi)) / 86_400_000;
  return giorni < -PLAUSIBILITA_DATE.giorniPrima || giorni > PLAUSIBILITA_DATE.giorniDopo;
}

/**
 * Avvisi di plausibilità dei valori di una compilazione. `template` è il codice del template di
 * sistema da cui viene il modello (sceglie l'intervallo delle temperature); `oggi` è AAAA-MM-GG.
 */
export function controllaPlausibilita(
  campi: readonly CampoModello[],
  valori: Readonly<Record<string, unknown>>,
  { oggi, template }: { oggi: string; template?: string | null | undefined },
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
        const i =
          (template ? PLAUSIBILITA_TEMPERATURA[template] : undefined) ??
          PLAUSIBILITA_TEMPERATURA_ALTRI;
        if (v < i.min || v > i.max)
          avvisi.push({ campo: c.chiave, gravita: 'insolito', motivo: 'intervallo', ...i });
      }
    } else if ((c.tipo === 'data' || c.tipo === 'data_ora') && typeof v === 'string') {
      if (dataLontana(v, oggi))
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
