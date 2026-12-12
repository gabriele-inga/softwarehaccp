import { CampoTesto, classi } from '@haccp/ui';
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
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <CampoTesto
        id={id}
        errore={Boolean(errore)}
        aria-describedby={descrizioni || undefined}
        {...input}
      />
      {aiuto ? (
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {aiuto}
        </p>
      ) : null}
      {errore ? (
        <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
          {errore}
        </p>
      ) : null}
    </div>
  );
}
