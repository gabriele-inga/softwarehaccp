import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PERCORSI_ACCESSO, PERCORSO_CREA_AZIENDA, PERCORSO_DUE_FATTORI } from '../accesso.js';
import { VOCI_NAVIGAZIONE } from '../navigazione.js';
import { AvvisoEmailNonConfermata } from './AvvisoEmailNonConfermata.js';
import { ObbligoAzienda } from './ObbligoAzienda.js';
import { ObbligoDueFattori } from './ObbligoDueFattori.js';

const ID_CONTENUTO = 'contenuto';

/** Layout dell'app: sidebar su desktop (≥ md), barra inferiore su mobile. */
export function Shell() {
  const { t } = useTranslation(['comune', 'nav']);
  const percorso = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-dvh bg-neutro-50 font-sans text-base text-neutro-900 md:flex">
      <a
        href={`#${ID_CONTENUTO}`}
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:p-3"
      >
        {t('comune:vaiAlContenuto')}
      </a>

      <nav
        aria-label={t('comune:navigazionePrincipale')}
        data-testid="sidebar"
        className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:gap-1 md:border-r md:border-neutro-200 md:bg-white md:p-3"
      >
        <p className="px-3 py-4 text-lg font-bold text-primario">{t('comune:nomeApp')}</p>
        {VOCI_NAVIGAZIONE.map(({ percorso, etichetta, Icona }) => (
          <Link
            key={percorso}
            to={percorso}
            activeOptions={{ exact: percorso === '/' }}
            className="flex min-h-tocco items-center gap-3 rounded-lg px-3 text-neutro-700 hover:bg-neutro-100"
            activeProps={{ className: 'bg-primario-tenue font-semibold text-primario-scuro' }}
          >
            <Icona aria-hidden="true" className="size-5" />
            {t(`nav:${etichetta}`)}
          </Link>
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex min-h-tocco items-center border-b border-neutro-200 bg-white px-4 md:hidden">
          <p className="text-lg font-bold text-primario">{t('comune:nomeApp')}</p>
        </header>

        {/* pb: spazio per la barra inferiore fissa su mobile */}
        <main id={ID_CONTENUTO} tabIndex={-1} className="flex-1 p-4 pb-24 md:p-8 md:pb-8">
          {PERCORSI_ACCESSO.includes(percorso) ||
          percorso === PERCORSO_DUE_FATTORI ||
          percorso === PERCORSO_CREA_AZIENDA ? null : (
            <>
              <ObbligoAzienda />
              <ObbligoDueFattori />
              <AvvisoEmailNonConfermata />
            </>
          )}
          <Outlet />
        </main>
      </div>

      <nav
        aria-label={t('comune:navigazioneRapida')}
        data-testid="barra-inferiore"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-neutro-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="grid grid-cols-5">
          {VOCI_NAVIGAZIONE.map(({ percorso, etichetta, Icona }) => (
            <li key={percorso}>
              <Link
                to={percorso}
                activeOptions={{ exact: percorso === '/' }}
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
    </div>
  );
}
