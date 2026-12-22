import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, querySessione } from '../api/query.js';
import { paginaConsentita, type PaginaMenu } from '../menu.js';

/**
 * F-403 (B-23): una pagina del menu aperta dall'indirizzo da chi non la vede nel menu (es. il
 * consulente su «Controlli di oggi») spiega perché non è disponibile, invece di un errore 403.
 * Stessa regola della barra laterale (`paginaConsentita`); il server resta l'unico controllo.
 */
export function SoloSeConsentita({
  tenantId,
  pagina,
  children,
}: {
  tenantId: string;
  pagina: PaginaMenu['to'];
  children: ReactNode;
}) {
  const { t } = useTranslation('menu');
  const contesto = useQuery(queryContesto(tenantId));
  const sessione = useQuery(querySessione);
  if (!contesto.data) return null;
  if (paginaConsentita(pagina, contesto.data)) return children;
  const ruolo = sessione.data?.membership.find((m) => m.tenantId === tenantId)?.ruolo;
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('nonConsentita.titolo')} />
      <Scheda className="gap-3">
        <p>
          {ruolo
            ? t('nonConsentita.testoRuolo', { ruolo: t(`ruoli.${ruolo}`) })
            : t('nonConsentita.testo')}
        </p>
        <p className="text-sm text-neutro-600">{t('nonConsentita.chiedi')}</p>
        <Link
          to="/t/$tenantId"
          params={{ tenantId }}
          className="self-start font-medium text-accento underline-offset-2 hover:underline"
        >
          {t('nonConsentita.torna')}
        </Link>
      </Scheda>
    </ContenitorePagina>
  );
}
