import { CampoPassword, CampoTesto, classi } from '@haccp/ui';
import { useId, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

export interface ProprietaCampo extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  etichetta: string;
  /** Testo di aiuto sotto il campo (es. regole della password). */
  aiuto?: string;
  /** Messaggi di errore del campo; il primo viene mostrato. */
  errori?: readonly string[] | undefined;
  /**
   * F-259: campo segreto con il pulsante a occhio per mostrare il testo scritto (al posto di
   * `type="password"`); il tipo indica il nome del pulsante («Mostra password» o «Mostra PIN»).
   */
  segreto?: 'password' | 'pin';
}

/** Campo di testo con etichetta, aiuto ed errore collegati per i lettori di schermo. */
export function Campo({
  etichetta,
  aiuto,
  errori,
  className,
  segreto,
  type,
  ...input
}: ProprietaCampo) {
  const { t } = useTranslation('campoSegreto');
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
      {segreto ? (
        <CampoPassword
          id={id}
          errore={Boolean(errore)}
          aria-describedby={descrizioni || undefined}
          etichettaMostra={segreto === 'pin' ? t('mostraPin') : t('mostraPassword')}
          etichettaNascondi={segreto === 'pin' ? t('nascondiPin') : t('nascondiPassword')}
          {...input}
        />
      ) : (
        <CampoTesto
          id={id}
          type={type}
          errore={Boolean(errore)}
          aria-describedby={descrizioni || undefined}
          {...input}
        />
      )}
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
