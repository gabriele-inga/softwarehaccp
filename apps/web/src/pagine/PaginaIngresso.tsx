import { ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PERCORSO_ACCESSO, PERCORSO_CREA_AZIENDA } from '../accesso.js';
import { querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { ultimaAzienda } from '../navigazione.js';

/**
 * `/` (F-125): smista verso l'accesso, la creazione della prima azienda o l'azienda usata
 * l'ultima volta su questo dispositivo (se ancora accessibile), altrimenti la prima.
 */
export function PaginaIngresso() {
  const { t } = useTranslation('comune');
  const { data, error, isPending } = useQuery(querySessione);

  if (isPending) return <p role="status">{t('caricamento')}</p>;
  if (error) {
    return (
      <ContenitorePagina larghezza="stretta">
        <IntestazionePagina titolo={t('nomeApp')} />
        <AvvisoErrore errore={error} />
      </ContenitorePagina>
    );
  }
  if (!data) return <Navigate to={PERCORSO_ACCESSO} search={{ ritorno: undefined }} replace />;
  if (data.membership.length === 0) return <Navigate to={PERCORSO_CREA_AZIENDA} replace />;
  const preferita = ultimaAzienda();
  const tenantId =
    data.membership.find((m) => m.tenantId === preferita)?.tenantId ??
    data.membership[0]?.tenantId ??
    '';
  return <Navigate to="/t/$tenantId" params={{ tenantId }} replace />;
}
