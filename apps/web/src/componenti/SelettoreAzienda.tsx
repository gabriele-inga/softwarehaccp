import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { querySessione } from '../api/query.js';

/**
 * F-125: azienda corrente, sempre visibile in alto (docs/07). Con più aziende è un menu a
 * tendina che porta alla stessa sezione iniziale dell'azienda scelta.
 */
export function SelettoreAzienda({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('comune');
  const id = useId();
  const navigate = useNavigate();
  const { data } = useQuery(querySessione);
  const aziende = data?.membership ?? [];
  const corrente = aziende.find((m) => m.tenantId === tenantId);

  if (aziende.length <= 1) {
    return <p className="truncate font-semibold">{corrente?.ragioneSociale ?? t('nomeApp')}</p>;
  }
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {t('azienda')}
      </label>
      <select
        id={id}
        value={tenantId}
        onChange={(e) => {
          void navigate({ to: '/t/$tenantId', params: { tenantId: e.currentTarget.value } });
        }}
        className="min-h-tocco w-full min-w-0 truncate rounded-md border border-neutro-300 bg-white px-2 font-semibold"
      >
        {aziende.map((m) => (
          <option key={m.tenantId} value={m.tenantId}>
            {m.ragioneSociale}
          </option>
        ))}
      </select>
    </div>
  );
}
