import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ClipboardCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../api/query.js';

/** F-148: accesso rapido alla modalità ispezione, sempre nell'intestazione. */
export function PulsanteIspezione({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('ispezione');
  const contesto = useQuery(queryContesto(tenantId));
  if ((contesto.data?.permessi.registri.livello ?? 'nessuno') === 'nessuno') return null;
  return (
    <Link
      to="/t/$tenantId/ispezione"
      params={{ tenantId }}
      aria-label={t('pulsante')}
      title={t('pulsante')}
      className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-100"
    >
      <ClipboardCheck aria-hidden="true" className="size-6" />
    </Link>
  );
}
