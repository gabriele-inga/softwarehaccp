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
      data-giro="emergenza"
      aria-label={t('pulsante')}
      title={t('pulsante')}
      className="group flex size-12 shrink-0 items-center justify-center md:size-10"
    >
      {/* F-260: sulla barra blu il rosso non si legge: sirena bianca su tassello rosso. */}
      <span className="flex size-9 items-center justify-center rounded-md bg-tono-critico-forte text-tono-critico-forte-testo shadow-pulsante-scuro group-hover:bg-tono-critico-forte-hover md:size-8">
        <Siren aria-hidden="true" className="size-5" />
      </span>
    </Link>
  );
}
