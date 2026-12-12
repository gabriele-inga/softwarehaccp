import { Avviso } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { mappaErrore } from '../api/errori.js';

/** Messaggio in italiano per l'errore di una query o mutazione (stesso testo in tutta l'app). */
export function AvvisoErrore({ errore, className }: { errore: unknown; className?: string }) {
  const { t } = useTranslation('errori');
  const { chiave } = mappaErrore(errore);

  return (
    <Avviso tono="critico" role="alert" {...(className ? { className } : {})}>
      <p>{t(chiave)}</p>
    </Avviso>
  );
}
