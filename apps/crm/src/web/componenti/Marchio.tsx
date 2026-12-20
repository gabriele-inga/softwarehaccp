import { classi } from '@haccp/ui';
import { it } from '../i18n/it.js';
import logoBianco from '../marchio/logo-bianco.svg';
import logo from '../marchio/logo.svg';

/** Immagine muta per i lettori di schermo: il nome lo porta l'elemento che la contiene. */
const DECORATIVA = '';

/**
 * Il logo veloCCP, dagli stessi file SVG del programma (373×68). `bianco` per gli sfondi blu;
 * `tema` per le pagine chiare: a colori con il tema chiaro, bianco con quello scuro.
 */
export function Marchio({
  versione = 'tema',
  className,
}: {
  versione?: 'tema' | 'bianco';
  className?: string;
}) {
  if (versione === 'bianco') {
    return (
      <img
        src={logoBianco}
        alt={it.nomeApp}
        width={373}
        height={68}
        className={classi('w-auto shrink-0', className)}
      />
    );
  }
  return (
    <span role="img" aria-label={it.nomeApp} className={classi('inline-flex shrink-0', className)}>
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
