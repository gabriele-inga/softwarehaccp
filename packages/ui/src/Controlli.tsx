import { createElement, type ComponentProps } from 'react';
import { classi } from './classi.js';

/**
 * F-269: il browser disegna anche l'elenco che si apre (`appearance: base-select`, regole in
 * `controlli.css`) e conosce `<selectedcontent>`. Vero in Chromium; falso in Safari, Firefox e
 * jsdom (che dice sì a `CSS.supports` per ogni valore di `appearance`).
 */
export function elencoPersonalizzabile(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    CSS.supports('appearance', 'base-select') &&
    'HTMLSelectedContentElement' in globalThis
  );
}

/**
 * F-269: primo figlio di un `<select>` stretto (selettore dell'azienda e della sede). Dove l'elenco
 * è personalizzabile mette nel campo chiuso la voce scelta in un `<selectedcontent>`, che
 * `controlli.css` tiene su una riga con i puntini: senza, un nome lungo spingerebbe fuori la
 * freccia. Altrove non disegna nulla e il menu resta quello di sempre.
 */
export function SceltaInRiga() {
  if (!elencoPersonalizzabile()) return null;
  return <button type="button">{createElement('selectedcontent')}</button>;
}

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

export type ProprietaInterruttore = Omit<ComponentProps<'input'>, 'type' | 'role'>;

/**
 * F-269: interruttore sì/no per le preferenze che valgono subito (casella con `role="switch"`,
 * disegnata da `controlli.css`). Etichetta come per una casella: un `<label>` che lo avvolge.
 * Dentro un modulo che si salva con un pulsante resta meglio una casella.
 */
export function Interruttore({ className, ...props }: ProprietaInterruttore) {
  return (
    <input type="checkbox" role="switch" className={classi('interruttore', className)} {...props} />
  );
}
