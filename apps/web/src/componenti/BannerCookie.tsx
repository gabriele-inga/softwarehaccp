import { classi, variantiPulsante } from '@haccp/ui';
import { Link, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LinkFinestra } from './FinestraProgramma.js';

const CHIAVE = 'haccp.cookie.visto';

function giaVisto(): boolean {
  try {
    return localStorage.getItem(CHIAVE) === '1';
  } catch {
    return false;
  }
}

/**
 * F-083: avviso dei soli cookie tecnici (nessun consenso da chiedere): si chiude con "Ho capito"
 * e non ricompare su questo dispositivo.
 */
export function BannerCookie() {
  const { t } = useTranslation('legale');
  const { tenantId } = useParams({ strict: false });
  const [visto, setVisto] = useState(giaVisto);
  if (visto) return null;
  return (
    <div
      role="region"
      aria-label={t('privacySezioni.cookie')}
      className="fixed inset-x-0 bottom-16 z-20 mx-2 flex flex-col gap-2 rounded-lg border border-bordo bg-superficie p-3 shadow-lg sm:flex-row sm:items-center md:bottom-4 md:left-auto md:right-4 md:max-w-md"
    >
      <p className="text-sm">
        {t('cookieBanner')}{' '}
        {tenantId ? (
          <LinkFinestra finestra="privacy" className="font-medium text-accento underline">
            {t('privacy')}
          </LinkFinestra>
        ) : (
          <Link to="/privacy" className="font-medium text-accento underline">
            {t('privacy')}
          </Link>
        )}
      </p>
      <button
        type="button"
        className={classi(variantiPulsante(), 'shrink-0')}
        onClick={() => {
          try {
            localStorage.setItem(CHIAVE, '1');
          } catch {
            // archiviazione non disponibile: l'avviso si chiude finché la pagina resta aperta
          }
          setVisto(true);
        }}
      >
        {t('cookieOk')}
      </button>
    </div>
  );
}
