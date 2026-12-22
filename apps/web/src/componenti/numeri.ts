/**
 * F-400 (collaudo B-03, B-18): numeri scritti all'italiana nei moduli dell'app. Unico lettore
 * (`leggiNumero` di @haccp/shared) e unici messaggi: un valore non valido mostra il motivo sotto
 * il campo e non viene mai salvato cambiato (segno meno perso, «1.000» letto come 1).
 */
import {
  leggiNumero,
  type AvvisoPlausibilita,
  type LetturaNumero,
  type OpzioniNumero,
} from '@haccp/shared';
import { useTranslation } from 'react-i18next';

export interface NumeroLetto {
  /** Valore letto; `null` se il campo è vuoto o non valido. */
  valore: number | null;
  /** Messaggio da mostrare sotto il campo se il testo non è valido. */
  errore: string | undefined;
}

/** Lettore dei campi numerici con i messaggi in italiano. */
export function useNumeri() {
  const { t } = useTranslation('numeri');
  const messaggio = (l: Extract<LetturaNumero, { ok: false }>): string => {
    if (l.errore === 'decimali')
      return l.decimali === 0
        ? t('errori.interi')
        : t('errori.decimali', { count: l.decimali ?? 0 });
    return t(`errori.${l.errore}`);
  };
  const leggi = (testo: string, opzioni?: OpzioniNumero): NumeroLetto => {
    const l = leggiNumero(testo, opzioni);
    return l.ok ? { valore: l.valore, errore: undefined } : { valore: null, errore: messaggio(l) };
  };
  /** Messaggio di un avviso di plausibilità. */
  const plausibilita = (a: AvvisoPlausibilita): string =>
    a.motivo === 'intervallo'
      ? t('plausibilita.intervallo', {
          min: String(a.min).replace('-', '−'),
          max: String(a.max),
        })
      : t(`plausibilita.${a.motivo}`);
  return { leggi, messaggio, plausibilita, dataLontana: t('plausibilita.dataLontana') };
}
