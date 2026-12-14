import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { classi } from './classi.js';
import { classiControllo } from './Controlli.js';

export type ProprietaCampoPassword = Omit<ComponentProps<'input'>, 'type' | 'ref'> & {
  /** Il valore non è valido: bordo rosso e `aria-invalid`. Il messaggio va mostrato a parte. */
  errore?: boolean;
  /** Nome del pulsante quando il testo è nascosto (es. «Mostra password»), da chi lo usa. */
  etichettaMostra: string;
  /** Nome del pulsante quando il testo è visibile (es. «Nascondi password»). */
  etichettaNascondi: string;
};

/**
 * F-259: campo per password o PIN con il pulsante a occhio che mostra o nasconde il testo
 * scritto. Il pulsante non invia il modulo e non toglie il focus al campo; `autoComplete` resta
 * quello passato. Il testo torna nascosto quando il modulo viene inviato.
 */
export function CampoPassword({
  errore = false,
  className,
  etichettaMostra,
  etichettaNascondi,
  disabled,
  ...props
}: ProprietaCampoPassword) {
  const [visibile, setVisibile] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const modulo = campo.current?.form;
    if (!modulo) return;
    const nascondi = () => {
      setVisibile(false);
    };
    modulo.addEventListener('submit', nascondi);
    return () => {
      modulo.removeEventListener('submit', nascondi);
    };
  }, []);
  return (
    <div className="relative">
      <input
        ref={campo}
        // Testo in chiaro: niente maiuscole automatiche né correttore sulla password.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        {...props}
        type={visibile ? 'text' : 'password'}
        disabled={disabled}
        className={classi(classiControllo(errore), 'pr-tocco', className)}
        aria-invalid={errore ? true : undefined}
      />
      <button
        type="button"
        aria-pressed={visibile}
        aria-controls={props.id}
        disabled={disabled}
        // Il focus resta nel campo: chi sta scrivendo continua senza toccarlo di nuovo.
        onMouseDown={(e) => {
          e.preventDefault();
        }}
        onClick={() => {
          setVisibile((v) => !v);
        }}
        className={classi(
          'absolute inset-y-0 right-0 flex min-h-tocco w-tocco items-center justify-center rounded-md text-neutro-600 md:min-h-controllo',
          'hover:text-neutro-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accento',
          'disabled:cursor-not-allowed',
        )}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-6 md:size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visibile ? <path d="M3 3l18 18" /> : null}
        </svg>
        {/* Nome nel testo nascosto e non in aria-label: chi cerca il campo per etichetta
            («Password», «PIN», anche per parte del testo) trova solo il campo. */}
        <span className="sr-only">{visibile ? etichettaNascondi : etichettaMostra}</span>
      </button>
    </div>
  );
}
