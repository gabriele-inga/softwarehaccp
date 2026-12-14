import { classi } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, Outlet, useParams, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSI_ACCESSO, PERCORSO_CREA_AZIENDA } from '../accesso.js';
import { queryContesto } from '../api/query.js';
import { ricordaAzienda, vociConsentite } from '../navigazione.js';
import { AvvisoEmailNonConfermata } from './AvvisoEmailNonConfermata.js';
import { LinkLegali } from '../pagine/legale/comune.js';
import { BannerCoda } from './BannerCoda.js';
import { BannerCookie } from './BannerCookie.js';
import { Campanella } from './Campanella.js';
import { ObbligoAzienda } from './ObbligoAzienda.js';
import { PulsanteEmergenza } from './PulsanteEmergenza.js';
import { PulsanteIspezione } from './PulsanteIspezione.js';
import { RicercaGlobale } from './RicercaGlobale.js';
import { SelettoreAzienda } from './SelettoreAzienda.js';
import { SelettoreSede } from './SelettoreSede.js';

const ID_CONTENUTO = 'contenuto';

/**
 * Navigazione dell'azienda (F-200): su desktop (≥ md) sidebar sotto la barra superiore, con la
 * voce attiva su superficie bianca; su mobile barra inferiore con l'icona attiva evidenziata.
 * F-260: sidebar e barra inferiore sono di vetro (classe `vetro` di `@haccp/ui/tema.css`).
 */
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
        className="hidden md:sticky md:top-barra md:flex md:h-[calc(100dvh-var(--spacing-barra))] md:flex-col md:gap-0.5 md:overflow-y-auto md:p-3"
      >
        {voci.map(({ to, etichetta, Icona, inFondo }) => (
          <Link
            key={to}
            to={to}
            params={{ tenantId }}
            activeOptions={{ exact: to === '/t/$tenantId' }}
            className={classi(
              'group flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-neutro-700 hover:bg-neutro-200 hover:text-neutro-900',
              inFondo && 'mt-auto',
            )}
            activeProps={{
              className: 'bg-superficie font-semibold text-neutro-900 shadow-voce-attiva',
            }}
          >
            <Icona
              aria-hidden="true"
              className="size-5 text-neutro-600 group-aria-[current=page]:text-accento"
            />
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
      className="vetro fixed inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--vetro-bordo),0_-8px_20px_-14px_var(--ombra-scheda)] md:hidden"
    >
      <ul className="flex">
        {voci.map(({ to, etichetta, Icona }) => (
          <li key={to} className="min-w-0 flex-1">
            <Link
              to={to}
              params={{ tenantId }}
              activeOptions={{ exact: to === '/t/$tenantId' }}
              className="group flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium text-neutro-600"
              activeProps={{ className: 'font-semibold text-neutro-900' }}
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full group-aria-[current=page]:bg-accento-tenue group-aria-[current=page]:text-accento-scuro">
                <Icona aria-hidden="true" className="size-5" />
              </span>
              <span className="max-w-full truncate">{t(`nav:${etichetta}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Layout dell'app (F-200). Barra superiore scura a tutta larghezza; dentro un'azienda
 * (`/t/$tenantId/…`) contiene selettori di azienda e sede, ispezione e notifiche, con la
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

  const paginaLibera = PERCORSI_ACCESSO.includes(percorso) || percorso === PERCORSO_CREA_AZIENDA;

  return (
    <div className="sfondo-pagina flex min-h-dvh flex-col bg-sfondo font-sans text-base text-neutro-900">
      <a
        href={`#${ID_CONTENUTO}`}
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-superficie focus:p-3"
      >
        {t('vaiAlContenuto')}
      </a>

      <header className="sticky top-0 z-20 flex min-h-barra items-center gap-2 bg-barra px-3 text-barra-testo md:gap-4 md:px-4">
        <p
          className={classi(
            'shrink-0 text-base font-bold tracking-tight md:w-52',
            tenantId && 'hidden md:block',
          )}
        >
          {t('nomeApp')}
        </p>
        {tenantId ? (
          <>
            <div className="grid min-w-0 flex-1 grid-cols-2 items-center gap-2 py-1.5 md:max-w-xl">
              <SelettoreAzienda tenantId={tenantId} />
              <SelettoreSede tenantId={tenantId} />
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              {/* F-246: ricerca globale (anche Ctrl+K / Cmd+K). */}
              <RicercaGlobale tenantId={tenantId} />
              <PulsanteEmergenza tenantId={tenantId} />
              <PulsanteIspezione tenantId={tenantId} />
              <Campanella tenantId={tenantId} />
            </div>
          </>
        ) : null}
      </header>

      <div className="flex min-w-0 flex-1">
        {/* La colonna grigia occupa tutta l'altezza; la navigazione dentro resta ferma. */}
        {tenantId ? (
          <div className="hidden md:vetro md:block md:w-60 md:shrink-0 md:shadow-[inset_-1px_0_0_var(--vetro-bordo)]">
            <Navigazione tenantId={tenantId} variante="laterale" />
          </div>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* pb: spazio per la barra inferiore fissa su mobile */}
          <main
            id={ID_CONTENUTO}
            tabIndex={-1}
            className={classi('flex-1 p-4 md:p-8 md:pb-8', tenantId && 'pb-24')}
          >
            {paginaLibera ? null : (
              <>
                <ObbligoAzienda />
                <AvvisoEmailNonConfermata />
                {tenantId ? <BannerCoda tenantId={tenantId} /> : null}
              </>
            )}
            <Outlet />
            {/* F-083: nelle pagine di registrazione i link sono già sopra il tasto di invio. */}
            {percorso === '/registrati' || percorso === PERCORSO_CREA_AZIENDA ? null : (
              <LinkLegali className="mt-8 justify-center border-t border-bordo pt-2" />
            )}
          </main>
          <BannerCookie />
        </div>
      </div>

      {tenantId ? <Navigazione tenantId={tenantId} variante="inferiore" /> : null}
    </div>
  );
}
