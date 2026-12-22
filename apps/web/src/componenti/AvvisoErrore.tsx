import { Avviso } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { mappaErrore } from '../api/errori.js';

/** Messaggio in italiano per l'errore di una query o mutazione (stesso testo in tutta l'app). */
export function AvvisoErrore({ errore, className }: { errore: unknown; className?: string }) {
  const { t } = useTranslation('errori');
  const { chiave, dettaglio } = mappaErrore(errore);
  // F-400 (collaudo B-17): con il motivo del server si mostra quello, non il testo generico.
  const testo = dettaglio
    ? chiave === 'validazione'
      ? t('validazioneMotivo', { motivo: dettaglio })
      : t('regolaMotivo', { motivo: dettaglio })
    : t(chiave);

  return (
    <Avviso tono="critico" role="alert" {...(className ? { className } : {})}>
      <p>{testo}</p>
    </Avviso>
  );
}
