import { useTranslation } from 'react-i18next';
import { PaginaLegale, Sezione } from './comune.js';

const SEZIONI = [
  'oggetto',
  'strumento',
  'account',
  'dati',
  'disponibilita',
  'corrispettivi',
  'legge',
] as const;

/** F-083: termini di servizio segnaposto. */
export function PaginaTermini() {
  const { t } = useTranslation('legale');
  return (
    <PaginaLegale titolo={t('termini')}>
      {SEZIONI.map((s) => (
        <Sezione key={s} titolo={t(`terminiSezioni.${s}`)}>
          <p>{t(`terminiSezioni.${s}Testo`)}</p>
        </Sezione>
      ))}
    </PaginaLegale>
  );
}
