import { classi } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, Outlet, useParams, useRouterState } from '@tanstack/react-router';
import { House, Settings, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSI_ACCESSO, PERCORSO_CREA_AZIENDA } from '../accesso.js';
import { queryContesto, querySessione } from '../api/query.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { gruppiVisibili, sezioniVisibili, voceDelPercorso } from '../menu.js';
import { ricordaAzienda, vociConsentite } from '../navigazione.js';
import { AvvisoEmailNonConfermata } from './AvvisoEmailNonConfermata.js';
import { LinkLegali } from '../pagine/legale/comune.js';
import { BannerCoda } from './BannerCoda.js';
import { BannerCookie } from './BannerCookie.js';
import { Campanella } from './Campanella.js';
import { MenuProfilo } from './MenuProfilo.js';
import { ObbligoAzienda } from './ObbligoAzienda.js';
import { PulsanteEmergenza } from './PulsanteEmergenza.js';
import { PulsanteIspezione } from './PulsanteIspezione.js';
import { RicercaGlobale } from './RicercaGlobale.js';
import { SelettoreAzienda } from './SelettoreAzienda.js';
import { SelettoreSede } from './SelettoreSede.js';

const ID_CONTENUTO = 'contenuto';

/** Le pagine del menu hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/altro';

/** Punto di interruzione `md` di Tailwind: da qui in su c'è la barra laterale. */
const QUERY_DESKTOP = '(min-width: 48rem)';

/**
 * Vero su desktop. Serve a mettere azienda e sede in un posto solo (barra laterale su desktop,
 * barra in alto su telefono): due copie nascoste a turno darebbero due menu con la stessa
 * etichetta. Senza `matchMedia` (test) vale il telefono.
 */
function useDesktop(): boolean {
  return useSyncExternalStore(
    (avvisa) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const query = window.matchMedia(QUERY_DESKTOP);
      query.addEventListener('change', avvisa);
      return () => {
        query.removeEventListener('change', avvisa);
      };
    },
    () => typeof window.matchMedia === 'function' && window.matchMedia(QUERY_DESKTOP).matches,
    () => false,
  );
}

const classeVoceLaterale =
  'flex min-h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-barra-testo hover:bg-barra-testo/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo';
const classeVoceLateraleAttiva =
  'bg-barra-testo/15 font-semibold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]';

/**
 * Barra laterale del desktop (F-261): vetro blu staccato dal bordo, con il marchio, l'azienda
 * attiva e le voci raggruppate nelle cinque sezioni di `menu.ts`, filtrate dai permessi. Ogni voce
 * apre la sua prima pagina consentita; in fondo le impostazioni (la pagina «Menu»).
 */
function BarraLaterale({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['comune', 'nav', 'menu']);
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const contesto = useQuery(queryContesto(tenantId));
  const sezioni = sezioniVisibili(contesto.data);
  const attiva = voceDelPercorso(percorso, tenantId, sezioni);
  const conImpostazioni = gruppiVisibili(contesto.data).length > 0;
  const desktop = useDesktop();

  return (
    <nav
      aria-label={t('comune:navigazionePrincipale')}
      data-testid="sidebar"
      className="hidden md:sticky md:top-0 md:flex md:h-dvh md:w-72 md:shrink-0 md:flex-col md:py-3 md:pl-3"
    >
      <div className="vetro-menu flex min-h-0 flex-1 flex-col rounded-xl text-barra-testo shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_0_0_1px_rgb(255_255_255/0.13),0_22px_44px_-20px_var(--ombra-scheda)]">
        <div className="flex items-center gap-3 px-4 pt-4 pb-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-md bg-linear-to-br from-accento-tenue to-barra-bordo text-accento-scuro"
          >
            <ShieldCheck className="size-5" />
          </span>
          <p className="text-base font-bold tracking-tight">{t('comune:nomeApp')}</p>
        </div>

        {desktop ? (
          <div
            data-testid="azienda-attiva"
            className="mx-3 mb-1 flex flex-col gap-1 rounded-lg bg-barra-testo/10 p-2.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]"
          >
            <p className="text-xs text-barra-testo-tenue">{t('menu:aziendaAttiva')}</p>
            <SelettoreAzienda tenantId={tenantId} />
            <SelettoreSede tenantId={tenantId} />
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pt-1 pb-2">
          <Link
            to="/t/$tenantId"
            params={{ tenantId }}
            activeOptions={{ exact: true }}
            className={classeVoceLaterale}
            activeProps={{ className: classeVoceLateraleAttiva }}
          >
            <House aria-hidden="true" className="size-5 shrink-0 text-barra-testo-tenue" />
            {t('nav:inizio')}
          </Link>
          {sezioni.map(({ sezione, voci }) => (
            <div key={sezione.id} className="flex flex-col gap-0.5">
              {/* Titoletto, non intestazione: le intestazioni sono delle pagine. */}
              <p className="px-2.5 pt-4 pb-1 text-xs font-bold tracking-widest text-barra-testo-tenue uppercase">
                {t(`menu:sezioni.${sezione.id}`)}
              </p>
              {voci.map(({ voce, pagine }) => {
                const prima = pagine[0];
                if (!prima) return null;
                const eAttiva = attiva?.voce.id === voce.id;
                return (
                  <Link
                    key={voce.id}
                    to={prima.to as PercorsoAzienda}
                    params={{ tenantId }}
                    activeOptions={{ exact: true }}
                    aria-current={eAttiva ? 'page' : undefined}
                    className={classi(classeVoceLaterale, eAttiva && classeVoceLateraleAttiva)}
                  >
                    <voce.Icona
                      aria-hidden="true"
                      className={classi(
                        'size-5 shrink-0',
                        eAttiva ? 'text-barra-testo' : 'text-barra-testo-tenue',
                      )}
                    />
                    {t(`menu:voci.${voce.id}`)}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>

        <div className="border-t border-barra-testo/15 p-2.5">
          <Link
            to="/t/$tenantId/altro"
            params={{ tenantId }}
            className={classeVoceLaterale}
            activeProps={{ className: classeVoceLateraleAttiva }}
          >
            <Settings aria-hidden="true" className="size-5 shrink-0 text-barra-testo-tenue" />
            {conImpostazioni ? t('menu:impostazioni') : t('menu:titolo')}
          </Link>
        </div>
      </div>
    </nav>
  );
}

/** Barra inferiore del telefono: cinque voci al massimo, etichette su due righe se servono. */
function BarraInferiore({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['comune', 'nav']);
  const contesto = useQuery(queryContesto(tenantId));
  const voci = vociConsentite(contesto.data?.permessi);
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
              className="group flex min-h-16 flex-col items-center justify-center gap-0.5 px-0.5 text-xs font-medium text-neutro-600"
              activeProps={{ className: 'font-semibold text-neutro-900' }}
            >
              <span className="flex h-7 w-12 items-center justify-center rounded-full group-aria-[current=page]:bg-accento-tenue group-aria-[current=page]:text-accento-scuro">
                <Icona aria-hidden="true" className="size-5" />
              </span>
              <span className="max-w-full text-center leading-tight text-balance">
                {t(`nav:${etichetta}`)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Pagine della voce corrente, come schede sopra il contenuto: così «Archivio DDT» o «Registro dei
 * richiami» si raggiungono dalla loro voce senza passare dal menu.
 */
function SchedeVoce({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['menu', 'altro']);
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const contesto = useQuery(queryContesto(tenantId));
  const attiva = voceDelPercorso(percorso, tenantId, sezioniVisibili(contesto.data));
  if (!attiva || attiva.pagine.length < 2) return null;
  return (
    <nav
      aria-label={t('menu:schede', { voce: t(`menu:voci.${attiva.voce.id}`) })}
      data-testid="schede-voce"
      className="flex gap-1 overflow-x-auto px-4 pt-3 md:px-8 md:pt-4"
    >
      {attiva.pagine.map((pagina) => (
        <Link
          key={pagina.to}
          to={pagina.to as PercorsoAzienda}
          params={{ tenantId }}
          activeOptions={{ exact: true }}
          className="inline-flex min-h-tocco shrink-0 items-center rounded-md px-3 text-sm font-medium text-neutro-700 hover:bg-superficie/60 md:min-h-9"
          activeProps={{
            className: 'bg-superficie font-semibold text-neutro-900 shadow-voce-attiva',
          }}
        >
          {t(pagina.etichetta)}
        </Link>
      ))}
    </nav>
  );
}

/** Azienda e sede nella barra del telefono: su due righe, o affiancate se sono menu a tendina. */
function AziendaSedeTelefono({ tenantId }: { tenantId: string }) {
  const sessione = useQuery(querySessione);
  const { sedi } = useSedeCorrente(tenantId);
  const piuAziende = (sessione.data?.membership.length ?? 0) > 1;
  const piuSedi = sedi.length > 1;
  return (
    <div
      data-testid="azienda-attiva"
      className={classi(
        'min-w-0 flex-1 py-1.5 md:hidden',
        piuAziende && piuSedi
          ? 'grid grid-cols-2 items-center gap-2'
          : 'flex flex-col justify-center',
      )}
    >
      <SelettoreAzienda tenantId={tenantId} />
      {/* Con il menu delle aziende e una sola sede, il nome della sede lascia spazio al menu. */}
      {piuAziende && !piuSedi ? null : <SelettoreSede tenantId={tenantId} />}
    </div>
  );
}

/**
 * Layout dell'app (F-200, guscio F-261). Dentro un'azienda (`/t/$tenantId/…`): su desktop barra
 * laterale a sezioni e barra in alto in vetro con ricerca, emergenza, ispezione, notifiche e
 * utente; su telefono barra in alto blu con azienda e sede e barra inferiore a cinque voci.
 * Fuori (accesso, creazione azienda, profilo, clienti): il nome dell'app e, se c'è, l'utente.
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
  const desktop = useDesktop();

  return (
    <div className="sfondo-pagina flex min-h-dvh flex-col bg-sfondo font-sans text-base text-neutro-900">
      <a
        href={`#${ID_CONTENUTO}`}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-superficie focus:p-3"
      >
        {t('vaiAlContenuto')}
      </a>

      <div className="flex min-w-0 flex-1">
        {tenantId ? <BarraLaterale tenantId={tenantId} /> : null}

        <div className="flex min-w-0 flex-1 flex-col">
          {tenantId ? (
            // Su desktop la barra è di vetro chiaro: i suoi pulsanti, disegnati per la barra blu,
            // prendono i colori chiari ridefinendo qui i token della barra.
            <header className="vetro-barra sticky top-0 z-20 flex min-h-barra items-center gap-1 px-3 text-barra-testo md:vetro md:top-3 md:mx-4 md:mt-3 md:gap-2 md:rounded-xl md:text-neutro-900 md:shadow-scheda md:[--color-barra-bordo:var(--color-bordo-controllo)] md:[--color-barra-tenue:var(--color-primario-tenue)] md:[--color-barra-testo-tenue:var(--color-neutro-600)] md:[--color-barra-testo:var(--color-neutro-900)] lg:mx-8">
              {desktop ? null : <AziendaSedeTelefono tenantId={tenantId} />}
              {/* F-246: ricerca globale (anche Ctrl+K / Cmd+K). */}
              <RicercaGlobale tenantId={tenantId} estesa />
              <span className="hidden flex-1 md:block" />
              <PulsanteEmergenza tenantId={tenantId} />
              <span className="hidden md:block">
                <PulsanteIspezione tenantId={tenantId} />
              </span>
              <Campanella tenantId={tenantId} />
              <MenuProfilo tenantId={tenantId} />
            </header>
          ) : (
            <header className="sticky top-0 z-20 flex min-h-barra items-center gap-2 bg-barra px-4 text-barra-testo">
              <p className="shrink-0 text-base font-bold tracking-tight">{t('nomeApp')}</p>
              <span className="flex-1" />
              {paginaLibera ? null : <MenuProfilo tenantId={undefined} suScuro />}
            </header>
          )}

          {tenantId ? <SchedeVoce tenantId={tenantId} /> : null}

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

      {tenantId ? <BarraInferiore tenantId={tenantId} /> : null}
    </div>
  );
}
