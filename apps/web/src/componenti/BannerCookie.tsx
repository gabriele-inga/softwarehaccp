import { classi, variantiPulsante } from '@haccp/ui';
import { Link, useParams } from '@tanstack/react-router';
import { useState, useSyncExternalStore } from 'react';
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

/** Una finestra modale (giro guidato, guida, ricerca…) è aperta: il resto della pagina è inerte. */
function finestraAperta(): boolean {
  return typeof document !== 'undefined' && document.querySelector('dialog[open]') !== null;
}
function iscriviFinestre(avvisa: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => undefined;
  const osservatore = new MutationObserver(avvisa);
  osservatore.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['open'],
  });
  return () => {
    osservatore.disconnect();
  };
}

/**
 * F-083: avviso dei soli cookie tecnici (nessun consenso da chiedere): si chiude con "Ho capito"
 * e non ricompare su questo dispositivo.
 *
 * F-404 (collaudo B-31): sul telefono sta nel flusso della pagina (`inPagina`), in testa, e non
 * copre più «Conferma» in fondo; su desktop resta in basso a destra, ma si nasconde finché è
 * aperta una finestra modale (sotto non si potrebbe toccare) e si sposta accanto alla guida.
 */
export function BannerCookie({
  inPagina = false,
  conGuidaAccanto = false,
}: {
  inPagina?: boolean;
  /** La guida affiancata occupa la colonna destra (o la barra in basso sotto i 1280 px). */
  conGuidaAccanto?: boolean;
}) {
  const { t } = useTranslation('legale');
  const { tenantId } = useParams({ strict: false });
  const [visto, setVisto] = useState(giaVisto);
  const coperto = useSyncExternalStore(iscriviFinestre, finestraAperta, () => false);
  if (visto || (coperto && !inPagina)) return null;
  return (
    <div
      role="region"
      aria-label={t('privacySezioni.cookie')}
      className={classi(
        'flex flex-col gap-2 rounded-lg border border-bordo bg-superficie p-3 sm:flex-row sm:items-center',
        inPagina ? 'mb-4' : 'fixed z-20 shadow-lg md:right-4 md:bottom-4 md:max-w-md',
        !inPagina && conGuidaAccanto && 'md:bottom-20 xl:right-[25rem] xl:bottom-4',
      )}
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
