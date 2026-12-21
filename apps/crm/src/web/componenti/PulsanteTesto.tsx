import { classi } from '@haccp/ui';
import type { ComponentProps } from 'react';

/**
 * Pulsante con l'aspetto di un collegamento, per le azioni secondarie («Usa un codice di
 * recupero»). Sul telefono è alto almeno 48 px come ogni controllo (P-004), su computer 32 px.
 */
export function PulsanteTesto({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={classi(
        'min-h-tocco content-center rounded-sm text-center text-sm font-semibold text-accento underline underline-offset-2 hover:text-accento-scuro md:min-h-8',
        className,
      )}
      {...props}
    />
  );
}
