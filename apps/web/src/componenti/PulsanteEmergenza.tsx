import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Siren } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../api/query.js';

/** F-209: pulsante di emergenza, sempre nell'intestazione (come l'ispezione di F-148). */
export function PulsanteEmergenza({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('emergenze');
  const contesto = useQuery(queryContesto(tenantId));
  if ((contesto.data?.permessi.registri.livello ?? 'nessuno') === 'nessuno') return null;
  return (
    <Link
      to="/t/$tenantId/emergenze"
      params={{ tenantId }}
      aria-label={t('pulsante')}
      title={t('pulsante')}
      className="flex size-12 shrink-0 items-center justify-center rounded-lg text-tono-critico-forte hover:bg-barra-tenue md:size-10"
    >
      <Siren aria-hidden="true" className="size-6 md:size-5" />
    </Link>
  );
}
