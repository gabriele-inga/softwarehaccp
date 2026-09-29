import { classi } from '@haccp/ui';
import { useId, type InputHTMLAttributes } from 'react';

export interface ProprietaCampo extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  etichetta: string;
  /** Testo di aiuto sotto il campo (es. regole della password). */
  aiuto?: string;
  /** Messaggi di errore del campo; il primo viene mostrato. */
  errori?: readonly string[] | undefined;
}

/** Campo di testo con etichetta, aiuto ed errore collegati per i lettori di schermo. */
export function Campo({ etichetta, aiuto, errori, className, ...input }: ProprietaCampo) {
  const id = useId();
  const errore = errori?.[0];
  const descrizioni = [aiuto ? `${id}-aiuto` : null, errore ? `${id}-errore` : null]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classi('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-medium">
        {etichetta}
      </label>
      <input
        id={id}
        className={classi(
          'min-h-tocco w-full rounded-md border bg-white px-3 text-base',
          errore ? 'border-stato-critico' : 'border-neutro-300',
        )}
        aria-invalid={errore ? true : undefined}
        aria-describedby={descrizioni || undefined}
        {...input}
      />
      {aiuto ? (
        <p id={`${id}-aiuto`} className="text-sm text-neutro-700">
          {aiuto}
        </p>
      ) : null}
      {errore ? (
        <p id={`${id}-errore`} className="text-sm text-stato-critico">
          {errore}
        </p>
      ) : null}
    </div>
  );
}
