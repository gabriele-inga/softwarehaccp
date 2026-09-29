import { classi } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { mappaErrore } from '../api/errori.js';

/** Messaggio in italiano per l'errore di una query o mutazione (stesso testo in tutta l'app). */
export function AvvisoErrore({ errore, className }: { errore: unknown; className?: string }) {
  const { t } = useTranslation('errori');
  const { chiave } = mappaErrore(errore);

  return (
    <div
      role="alert"
      className={classi(
        'flex items-start gap-2 rounded-md bg-stato-critico-sfondo px-3 py-2 text-stato-critico',
        className,
      )}
    >
      <span aria-hidden="true">✕</span>
      <p>{t(chiave)}</p>
    </div>
  );
}
