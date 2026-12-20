import { classi } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import logoBianco from '../marchio/logo-bianco.svg';
import logo from '../marchio/logo.svg';

/** Immagine muta per i lettori di schermo: il nome lo porta l'elemento che la contiene. */
const DECORATIVA = '';

/**
 * F-287 — il logo veloCCP, dagli stessi file SVG del sito di presentazione (`src/marchio/`,
 * 373×68). `bianco` per gli sfondi blu (menu laterale, barra in alto); `tema` per le pagine
 * chiare: a colori con il tema chiaro, bianco con quello scuro, dove il blu non si leggerebbe.
 * L'altezza si dà con `className` (`h-7`, `h-9`…); il nome del prodotto è il testo alternativo.
 */
export function Marchio({
  versione = 'tema',
  className,
}: {
  versione?: 'tema' | 'bianco';
  className?: string;
}) {
  const { t } = useTranslation('comune');
  if (versione === 'bianco') {
    return (
      <img
        src={logoBianco}
        alt={t('nomeApp')}
        width={373}
        height={68}
        className={classi('w-auto shrink-0', className)}
      />
    );
  }
  return (
    <span
      role="img"
      aria-label={t('nomeApp')}
      className={classi('inline-flex shrink-0', className)}
    >
      <img
        src={logo}
        alt={DECORATIVA}
        width={373}
        height={68}
        className="h-full w-auto dark:hidden"
      />
      <img
        src={logoBianco}
        alt={DECORATIVA}
        width={373}
        height={68}
        className="hidden h-full w-auto dark:block"
      />
    </span>
  );
}
