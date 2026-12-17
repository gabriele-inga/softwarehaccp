import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryNotifiche } from '../api/notifiche.js';

/** F-066: campanella nell'intestazione con il numero delle notifiche non lette. */
export function Campanella({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('notifiche');
  const { data } = useQuery(queryNotifiche(tenantId, true));
  const n = data?.nonLette ?? 0;
  return (
    <Link
      to="/t/$tenantId/notifiche"
      params={{ tenantId }}
      data-giro="notifiche"
      aria-label={n > 0 ? t('campanellaNonLette', { count: n }) : t('campanella')}
      className="relative flex size-12 shrink-0 items-center justify-center rounded-lg text-barra-testo-tenue hover:bg-barra-tenue hover:text-barra-testo md:size-10"
    >
      <Bell aria-hidden="true" className="size-6 md:size-5" />
      {n > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-1 right-1 min-w-5 rounded-full bg-tono-critico-forte px-1 text-center text-xs font-bold text-tono-critico-forte-testo"
        >
          {n > 99 ? '99+' : n}
        </span>
      ) : null}
    </Link>
  );
}
