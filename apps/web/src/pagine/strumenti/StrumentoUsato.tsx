import { Thermometer } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** F-221: strumento di misura usato in una registrazione (dettaglio e storico). */
export function StrumentoUsato({ nome }: { nome: string }) {
  const { t } = useTranslation('strumenti');
  return (
    <p className="flex items-center gap-1 text-sm text-neutro-600">
      <Thermometer aria-hidden="true" className="size-4 shrink-0" />
      {t('strumentoRegistro', { nome })}
    </p>
  );
}
