import { useQuery } from '@tanstack/react-query';
import { Link, Outlet, useParams, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSI_ACCESSO, PERCORSO_CREA_AZIENDA, PERCORSO_DUE_FATTORI } from '../accesso.js';
import { queryContesto } from '../api/query.js';
import { ricordaAzienda, vociConsentite } from '../navigazione.js';
import { AvvisoEmailNonConfermata } from './AvvisoEmailNonConfermata.js';
import { LinkLegali } from '../pagine/legale/comune.js';
import { BannerCoda } from './BannerCoda.js';
import { BannerCookie } from './BannerCookie.js';
import { Campanella } from './Campanella.js';
import { ObbligoAzienda } from './ObbligoAzienda.js';
import { ObbligoDueFattori } from './ObbligoDueFattori.js';
import { PulsanteIspezione } from './PulsanteIspezione.js';
import { SelettoreAzienda } from './SelettoreAzienda.js';
import { SelettoreSede } from './SelettoreSede.js';

const ID_CONTENUTO = 'contenuto';

/** Navigazione dell'azienda: sidebar su desktop (≥ md), barra inferiore su mobile. */
function Navigazione({
  tenantId,
  variante,
}: {
  tenantId: string;
  variante: 'laterale' | 'inferiore';
}) {
  const { t } = useTranslation(['comune', 'nav']);
  const contesto = useQuery(queryContesto(tenantId));
  const voci = vociConsentite(contesto.data?.permessi);

  if (variante === 'laterale') {
    return (
      <nav
        aria-label={t('comune:navigazionePrincipale')}
        data-testid="sidebar"
        className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:gap-1 md:border-r md:border-neutro-200 md:bg-white md:p-3"
      >
        <p className="px-3 py-4 text-lg font-bold text-primario">{t('comune:nomeApp')}</p>
        {voci.map(({ to, etichetta, Icona }) => (
          <Link
            key={to}
            to={to}
            params={{ tenantId }}
            activeOptions={{ exact: to === '/t/$tenantId' }}
            className="flex min-h-tocco items-center gap-3 rounded-lg px-3 text-neutro-700 hover:bg-neutro-100"
            activeProps={{ className: 'bg-primario-tenue font-semibold text-primario-scuro' }}
          >
            <Icona aria-hidden="true" className="size-5" />
            {t(`nav:${etichetta}`)}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav
      aria-label={t('comune:navigazioneRapida')}
      data-testid="barra-inferiore"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-neutro-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex">
        {voci.map(({ to, etichetta, Icona }) => (
          <li key={to} className="min-w-0 flex-1">
            <Link
              to={to}
              params={{ tenantId }}
              activeOptions={{ exact: to === '/t/$tenantId' }}
              className="flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs text-neutro-600"
              activeProps={{ className: 'font-semibold text-primario-scuro' }}
            >
              <Icona aria-hidden="true" className="size-6" />
              <span className="max-w-full truncate">{t(`nav:${etichetta}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Layout dell'app. Dentro un'azienda (`/t/$tenantId/…`): selettore dell'azienda in alto e
 * navigazione filtrata dai permessi (F-125). Fuori (accesso, creazione azienda, 2FA): solo il nome.
 */
export function Shell() {
  const { t } = useTranslation('comune');
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const { tenantId } = useParams({ strict: false });

  useEffect(() => {
    if (tenantId) ricordaAzienda(tenantId);
  }, [tenantId]);

  // F-088: a ogni cambio di pagina (non al primo caricamento) il focus va al contenuto, così
  // tastiera e lettori di schermo ripartono dall'inizio della nuova pagina e non da un punto
  // della precedente. Se la pagina ha già messo il focus su un suo campo, si lascia lì.
  const primoPercorso = useRef(percorso);
  useEffect(() => {
    if (percorso === primoPercorso.current) return;
    primoPercorso.current = '';
    const main = document.getElementById(ID_CONTENUTO);
    const attivo = document.activeElement;
    if (main && (attivo === null || attivo === document.body || !document.contains(attivo))) {
      main.focus({ preventScroll: true });
    }
  }, [percorso]);

  const paginaLibera =
    PERCORSI_ACCESSO.includes(percorso) ||
    percorso === PERCORSO_DUE_FATTORI ||
    percorso === PERCORSO_CREA_AZIENDA;

  return (
    <div className="min-h-dvh bg-neutro-50 font-sans text-base text-neutro-900 md:flex">
      <a
        href={`#${ID_CONTENUTO}`}
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:p-3"
      >
        {t('vaiAlContenuto')}
      </a>

      {tenantId ? <Navigazione tenantId={tenantId} variante="laterale" /> : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex min-h-tocco items-center gap-3 border-b border-neutro-200 bg-white px-4">
          {tenantId ? (
            <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-2 py-1">
              <SelettoreAzienda tenantId={tenantId} />
              <SelettoreSede tenantId={tenantId} />
            </div>
          ) : (
            <p className="text-lg font-bold text-primario">{t('nomeApp')}</p>
          )}
          {tenantId ? <PulsanteIspezione tenantId={tenantId} /> : null}
          {tenantId ? <Campanella tenantId={tenantId} /> : null}
        </header>

        {/* pb: spazio per la barra inferiore fissa su mobile */}
        <main
          id={ID_CONTENUTO}
          tabIndex={-1}
          className={`flex-1 p-4 md:p-8 md:pb-8 ${tenantId ? 'pb-24' : ''}`}
        >
          {paginaLibera ? null : (
            <>
              <ObbligoAzienda />
              <ObbligoDueFattori />
              <AvvisoEmailNonConfermata />
              {tenantId ? <BannerCoda tenantId={tenantId} /> : null}
            </>
          )}
          <Outlet />
          {/* F-083: nelle pagine di registrazione i link sono già sopra il tasto di invio. */}
          {percorso === '/registrati' || percorso === PERCORSO_CREA_AZIENDA ? null : (
            <LinkLegali className="mt-8 justify-center border-t border-neutro-200 pt-2" />
          )}
        </main>
        <BannerCookie />
      </div>

      {tenantId ? <Navigazione tenantId={tenantId} variante="inferiore" /> : null}
    </div>
  );
}
