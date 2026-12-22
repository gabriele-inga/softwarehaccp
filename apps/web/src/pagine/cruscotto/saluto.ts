/** F-262: saluto per fascia oraria e frase con i numeri veri del giorno. */
import type { TFunction } from 'i18next';

export type FasciaOraria = 'mattina' | 'pomeriggio' | 'sera';

/** Fascia del saluto dall'ora del dispositivo: mattina fino alle 12, pomeriggio fino alle 18. */
export function fasciaOraria(adesso: Date): FasciaOraria {
  const ora = adesso.getHours();
  if (ora >= 5 && ora < 12) return 'mattina';
  if (ora >= 12 && ora < 18) return 'pomeriggio';
  return 'sera';
}

/** «lunedì 14 dicembre 2026», nel fuso dell'app. */
export function dataEstesa(adesso: Date): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(adesso);
}

/** Numeri già arrivati dall'API: ciò che manca (`undefined`) non entra nella frase. */
export interface NumeriDelGiorno {
  /** Controlli di oggi ancora da fare. */
  daFare?: number | undefined;
  /** Controlli mancati che si possono ancora registrare in ritardo. */
  mancati?: number | undefined;
  /** Non conformità aperte. */
  nc?: number | undefined;
  /** F-404: la sede non ha nessun controllo (azienda nuova, punti da creare o da completare). */
  senzaControlli?: boolean | undefined;
}

/** «a», «a e b», «a, b e c». */
function elenco(parti: readonly string[]): string {
  if (parti.length <= 1) return parti[0] ?? '';
  return `${parti.slice(0, -1).join(', ')} e ${parti.at(-1) ?? ''}`;
}

/**
 * Frase del banner, es. «Oggi restano 7 controlli da fare e ci sono 3 non conformità aperte.».
 * `null` finché non c'è nemmeno un numero (il banner mostra una sagoma).
 */
export function fraseDelGiorno(t: TFunction<'dashboard'>, numeri: NumeriDelGiorno): string | null {
  const parti: string[] = [];
  if (numeri.senzaControlli) {
    parti.push(t('frase.senzaControlli'));
  } else if (numeri.daFare !== undefined) {
    parti.push(
      numeri.daFare > 0 ? t('frase.daFare', { count: numeri.daFare }) : t('frase.daFareNessuno'),
    );
  }
  if (numeri.mancati !== undefined && numeri.mancati > 0) {
    parti.push(t('frase.mancati', { count: numeri.mancati }));
  }
  if (numeri.nc !== undefined) {
    parti.push(numeri.nc > 0 ? t('frase.nc', { count: numeri.nc }) : t('frase.ncNessuna'));
  }
  return parti.length > 0 ? t('frase.oggi', { elenco: elenco(parti) }) : null;
}
