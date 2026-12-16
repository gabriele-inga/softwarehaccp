/** F-270: limiti e frequenza di un punto in una riga, per l'elenco. Solo valori già impostati. */
import type { CampoModello, Frequenza, LimitiPunto } from '@haccp/shared';
import type { TFunction } from 'i18next';
import { scriviNumero } from './modulo-punto.js';

type T = TFunction<'punti'>;

/** «Temperatura: da 0 a 4 °C», «Pulito: sì»; un testo per ogni campo con un limite. */
export function riassuntoLimiti(
  t: T,
  campi: readonly CampoModello[] | undefined,
  limiti: LimitiPunto,
): string[] {
  return (campi ?? []).flatMap((c) => {
    const l = limiti[c.chiave];
    if (!l) return [];
    if ('atteso' in l) return [`${c.etichetta}: ${l.atteso ? t('si') : t('no')}`];
    if ('ammessi' in l) return [`${c.etichetta}: ${l.ammessi.join(', ')}`];
    const unita = c.tipo === 'numero' && c.unita ? ` ${c.unita}` : '';
    const min = scriviNumero(l.min);
    const max = scriviNumero(l.max);
    const valori =
      min && max
        ? t('riassunto.tra', { min, max, unita })
        : max
          ? t('riassunto.max', { max, unita })
          : t('riassunto.min', { min, unita });
    return [`${c.etichetta}: ${valori}`];
  });
}

/** «Ogni giorno · 08:00, 16:00», «Lun, Gio · 08:00»; `null` se non è ancora definita. */
export function riassuntoFrequenza(t: T, f: Frequenza | null): string | null {
  if (!f) return null;
  if (f.tipo === 'a_evento') return t('riassunto.aEvento');
  const giorni =
    f.periodo === 'settimanale'
      ? (f.giorniSettimana ?? []).map((g) => t(`giorno.${String(g)}` as 'giorno.1')).join(', ')
      : f.periodo === 'mensile'
        ? t('riassunto.giorniMese', { giorni: (f.giorniMese ?? []).join(', ') })
        : t('giornaliera');
  return `${giorni} · ${f.orari.join(', ')}`;
}
