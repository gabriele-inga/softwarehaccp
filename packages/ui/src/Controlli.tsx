import type { ComponentProps } from 'react';
import { classi } from './classi.js';

/**
 * Aspetto comune dei controlli dei moduli: ≥ 48 px su mobile, 36 px su desktop, bordo
 * rosso con `aria-invalid` quando `errore` è vero. Etichetta ed errore li collega chi li usa
 * (vedi `Campo` in apps/web) con `htmlFor` e `aria-describedby`.
 */
export function classiControllo(errore = false): string {
  return classi(
    'min-h-tocco w-full rounded-md border bg-superficie px-3 text-base text-neutro-900 md:min-h-controllo md:text-sm',
    'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accento',
    'disabled:cursor-not-allowed disabled:bg-neutro-100 disabled:text-neutro-600',
    errore ? 'border-tono-critico-forte' : 'border-bordo-controllo hover:border-neutro-700',
  );
}

interface ConErrore {
  /** Il valore non è valido: bordo rosso e `aria-invalid`. Il messaggio va mostrato a parte. */
  errore?: boolean;
}

export type ProprietaCampoTesto = ComponentProps<'input'> & ConErrore;

export function CampoTesto({ errore = false, className, ...props }: ProprietaCampoTesto) {
  return (
    <input
      className={classi(classiControllo(errore), className)}
      aria-invalid={errore ? true : undefined}
      {...props}
    />
  );
}

export type ProprietaSelezione = ComponentProps<'select'> & ConErrore;

export function Selezione({ errore = false, className, ...props }: ProprietaSelezione) {
  return (
    <select
      className={classi(classiControllo(errore), className)}
      aria-invalid={errore ? true : undefined}
      {...props}
    />
  );
}

export type ProprietaAreaTesto = ComponentProps<'textarea'> & ConErrore;

export function AreaTesto({ errore = false, className, ...props }: ProprietaAreaTesto) {
  return (
    <textarea
      className={classi(classiControllo(errore), 'py-2', className)}
      aria-invalid={errore ? true : undefined}
      {...props}
    />
  );
}
