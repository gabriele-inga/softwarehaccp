import { CampoPassword, CampoTesto, classi } from '@haccp/ui';
import { useId, type InputHTMLAttributes } from 'react';
import { it } from '../i18n/it.js';

export interface ProprietaCampo extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  etichetta: string;
  /** Testo di aiuto sotto il campo. */
  aiuto?: string | undefined;
  /** Messaggio di errore del campo. */
  errore?: string | undefined;
  /** Campo password, con il pulsante a occhio per mostrare il testo scritto. */
  segreto?: boolean;
  /** Classi del controllo (`className` va al contenitore). */
  classeControllo?: string;
}

/** Campo di testo con etichetta, aiuto ed errore collegati per i lettori di schermo. */
export function Campo({
  etichetta,
  aiuto,
  errore,
  className,
  classeControllo,
  segreto,
  type,
  ...input
}: ProprietaCampo) {
  const id = useId();
  const descrizioni = [aiuto ? `${id}-aiuto` : null, errore ? `${id}-errore` : null]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classi('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      {segreto ? (
        <CampoPassword
          id={id}
          errore={Boolean(errore)}
          aria-describedby={descrizioni || undefined}
          etichettaMostra={it.comune.mostraPassword}
          etichettaNascondi={it.comune.nascondiPassword}
          className={classeControllo}
          {...input}
        />
      ) : (
        <CampoTesto
          id={id}
          type={type}
          errore={Boolean(errore)}
          aria-describedby={descrizioni || undefined}
          className={classeControllo}
          {...input}
        />
      )}
      {aiuto ? (
        <p id={`${id}-aiuto`} className="text-sm text-neutro-600">
          {aiuto}
        </p>
      ) : null}
      {errore ? (
        <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico" role="alert">
          {errore}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Campo del codice a 6 cifre dell'app di autenticazione: un campo solo (si incolla e si legge
 * meglio di sei caselle), tastiera numerica, completamento `one-time-code`, cifre grandi.
 */
export function CampoCodice({
  etichetta = it.codice.etichetta,
  ...input
}: Omit<ProprietaCampo, 'etichetta' | 'segreto' | 'type' | 'classeControllo'> & {
  etichetta?: string;
}) {
  return (
    <Campo
      etichetta={etichetta}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      pattern="[0-9]{6}"
      spellCheck={false}
      classeControllo="text-center text-2xl font-semibold tracking-[0.4em] tabular-nums md:min-h-tocco md:text-2xl"
      {...input}
    />
  );
}
