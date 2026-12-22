import { classi } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, Outlet, useParams, useRouterState } from '@tanstack/react-router';
import { House, Settings } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSI_ACCESSO, PERCORSO_CREA_AZIENDA } from '../accesso.js';
import { queryContesto, querySessione } from '../api/query.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { gruppiVisibili, sezioniVisibili, voceDelPercorso } from '../menu.js';
import { useMenuCompresso } from '../menu-compresso.js';
import { ricordaAzienda, vociConsentite } from '../navigazione.js';
import { AvvisoEmailNonConfermata } from './AvvisoEmailNonConfermata.js';
import { AziendaNonAccessibile, aziendaNonAccessibile } from './AziendaNonAccessibile.js';
import { BannerCoda } from './BannerCoda.js';
import { BannerCookie } from './BannerCookie.js';
import { Campanella } from './Campanella.js';
import { FinestraProgramma } from './FinestraProgramma.js';
import { GuidaAccanto } from './GuidaAccanto.js';
import { Marchio } from './Marchio.js';
import { AziendaCompressa, ConNome, NomeVoce, PulsanteMenu } from './MenuCompresso.js';
import { MenuProfilo } from './MenuProfilo.js';
import { ObbligoAzienda } from './ObbligoAzienda.js';
import { PulsanteEmergenza } from './PulsanteEmergenza.js';
import { PulsanteIspezione } from './PulsanteIspezione.js';
import { RicercaGlobale } from './RicercaGlobale.js';
import { SelettoreAzienda } from './SelettoreAzienda.js';
import { SelettoreSede } from './SelettoreSede.js';
import { useDesktop } from './useDesktop.js';
import { GiroGuidato } from '../giro/GiroGuidato.js';
import { tieniGuidaAccantoDi, useGuidaAccanto } from '../guida/accanto.js';

const ID_CONTENUTO = 'contenuto';

/** Le pagine del menu hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/altro';

const classeVoceLaterale =
  'flex min-h-9 items-center gap-3 rounded-md px-2.5 text-sm font-medium text-barra-testo hover:bg-barra-testo/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-barra-testo';
const classeVoceLateraleAttiva =
  'bg-barra-testo/15 font-semibold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.2)]';
/** F-294: nel menu compresso la voce è un quadrato con la sola icona al centro. */
const classeVoceCompressa = 'justify-center px-0';

/**
 * Barra laterale del desktop (F-261): vetro blu staccato dal bordo, con il logo (F-287), l'azienda
 * attiva e le voci raggruppate nelle cinque sezioni di `menu.ts`, filtrate dai permessi. Ogni voce
 * apre la sua prima pagina consentita; in fondo le impostazioni (la pagina «Menu»).
 * F-294: il pulsante in cima la comprime in una colonna di sole icone (nome al passaggio del
 * mouse, voce attiva evidenziata) e la riapre; la scelta resta su questo dispositivo.
 */
function BarraLaterale({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['comune', 'nav', 'menu']);
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const contesto = useQuery(queryContesto(tenantId));
  const sezioni = sezioniVisibili(contesto.data);
  const attiva = voceDelPercorso(percorso, tenantId, sezioni);
  const conImpostazioni = gruppiVisibili(contesto.data).length > 0;
  const desktop = useDesktop();
  const compresso = useMenuCompresso();

  return (
    <nav
      aria-label={t('comune:navigazionePrincipale')}
      data-testid="sidebar"
      data-giro="menu"
      data-compresso={compresso ? '' : undefined}
      className={classi(
        'hidden transition-[width] duration-200 ease-uscita motion-reduce:transition-none md:sticky md:top-0 md:flex md:h-dvh md:shrink-0 md:flex-col md:py-3 md:pl-3',
        compresso ? 'md:w-17' : 'md:w-72',
      )}
    >
      <div className="vetro-menu flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl text-barra-testo shadow-[inset_0_1px_0_rgb(255_255_255/0.28),inset_0_0_0_1px_rgb(255_255_255/0.13),0_22px_44px_-20px_var(--ombra-scheda)]">
        {/* F-294: il pulsante è il primo elemento, allo stesso posto con il menu aperto e compresso.
            F-287: il logo in SVG, versione bianca per lo sfondo blu; compresso, il solo simbolo. */}
        <div
          className={classi(
            'flex px-2.5 pt-4',
            compresso ? 'flex-col gap-3 pb-3' : 'items-center gap-2 pb-3.5',
          )}
        >
          <PulsanteMenu compresso={compresso} />
          {compresso ? (
            <span className="flex w-9 justify-center">
              <Marchio versione="simbolo" className="h-6" />
            </span>
          ) : (
            <Marchio versione="bianco" className="h-7" />
          )}
        </div>

        {!desktop ? null : compresso ? (
          <div className="px-2.5 pb-1">
            <AziendaCompressa tenantId={tenantId} />
          </div>
        ) : (
          // F-269: riquadro «di negozio»: sigla e ragione sociale, sotto la sede allineata al nome.
          <div
            data-testid="azienda-attiva"
            className="@container mx-3 mb-1 flex flex-col gap-0.5 rounded-lg bg-barra-testo/10 p-1.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)]"
          >
            <p className="px-1 pt-0.5 text-xs text-barra-testo-tenue">{t('menu:aziendaAttiva')}</p>
            <SelettoreAzienda tenantId={tenantId} />
            <SelettoreSede tenantId={tenantId} rientro />
          </div>
        )}

        <div className="scorrimento-fine mr-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pt-1 pb-2 pl-2.5 [--filo-colore:var(--color-barra-testo)] [scrollbar-gutter:stable]">
          <ConNome compresso={compresso} nome={t('nav:inizio')}>
            <Link
              to="/t/$tenantId"
              params={{ tenantId }}
              activeOptions={{ exact: true }}
              className={classi(classeVoceLaterale, compresso && classeVoceCompressa)}
              activeProps={{ className: classeVoceLateraleAttiva }}
            >
              <House aria-hidden="true" className="size-5 shrink-0 text-barra-testo-tenue" />
              <NomeVoce compresso={compresso}>{t('nav:inizio')}</NomeVoce>
            </Link>
          </ConNome>
          {sezioni.map(({ sezione, voci }) => (
            <div key={sezione.id} className="flex flex-col gap-0.5">
              {/* Titoletto, non intestazione: le intestazioni sono delle pagine. */}
              {compresso ? (
                // F-294: senza posto per il titoletto, un filo separa le sezioni.
                <p className="mx-1.5 my-2 h-px bg-barra-testo/20">
                  <span className="sr-only">{t(`menu:sezioni.${sezione.id}`)}</span>
                </p>
              ) : (
                <p className="px-2.5 pt-4 pb-1 text-xs font-bold tracking-widest whitespace-nowrap text-barra-testo-tenue uppercase">
                  {t(`menu:sezioni.${sezione.id}`)}
                </p>
              )}
              {voci.map(({ voce, pagine }) => {
                const prima = pagine[0];
                if (!prima) return null;
                const eAttiva = attiva?.voce.id === voce.id;
                return (
                  <ConNome key={voce.id} compresso={compresso} nome={t(`menu:voci.${voce.id}`)}>
                    <Link
                      to={prima.to as PercorsoAzienda}
                      params={{ tenantId }}
                      activeOptions={{ exact: true }}
                      aria-current={eAttiva ? 'page' : undefined}
                      className={classi(
                        classeVoceLaterale,
                        compresso && classeVoceCompressa,
                        eAttiva && classeVoceLateraleAttiva,
                      )}
                    >
                      <voce.Icona
                        aria-hidden="true"
                        className={classi(
                          'size-5 shrink-0',
                          eAttiva ? 'text-barra-testo' : 'text-barra-testo-tenue',
                        )}
                      />
                      <NomeVoce compresso={compresso}>{t(`menu:voci.${voce.id}`)}</NomeVoce>
                    </Link>
                  </ConNome>
                );
              })}
            </div>
          ))}
        </div>

        <div className="border-t border-barra-testo/15 p-2.5">
          <ConNome
            compresso={compresso}
            nome={conImpostazioni ? t('menu:impostazioni') : t('menu:titolo')}
          >
            <Link
              to="/t/$tenantId/altro"
              params={{ tenantId }}
              className={classi(classeVoceLaterale, compresso && classeVoceCompressa)}
              activeProps={{ className: classeVoceLateraleAttiva }}
            >
              <Settings aria-hidden="true" className="size-5 shrink-0 text-barra-testo-tenue" />
              <NomeVoce compresso={compresso}>
                {conImpostazioni ? t('menu:impostazioni') : t('menu:titolo')}
              </NomeVoce>
            </Link>
          </ConNome>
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
      data-giro="menu"
      className="vetro-forte fixed inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--vetro-bordo),0_-8px_20px_-14px_var(--ombra-scheda)] md:hidden"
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
          // I parametri di ricerca non cambiano pagina (F-263: il tipo aperto in Documenti).
          activeOptions={{ exact: true, includeSearch: false }}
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
        '@container min-w-0 flex-1 py-1.5 md:hidden',
        piuAziende && piuSedi
          ? 'grid grid-cols-2 items-center gap-2'
          : 'flex flex-col justify-center',
      )}
    >
      <SelettoreAzienda tenantId={tenantId} />
      {/* Con il menu delle aziende e una sola sede, il nome della sede lascia spazio al menu. */}
      {piuAziende && !piuSedi ? null : <SelettoreSede tenantId={tenantId} rientro={!piuSedi} />}
    </div>
  );
}

/**
 * Layout dell'app (F-200, guscio F-261). Dentro un'azienda (`/t/$tenantId/…`): su desktop barra
 * laterale a sezioni e barra in alto in vetro con ricerca, emergenza, ispezione, notifiche e
 * utente; su telefono barra in alto blu con azienda e sede e barra inferiore a cinque voci.
 * Fuori: accesso, creazione della prima azienda e pagine pubbliche hanno solo il logo al centro
 * (F-287); le altre pagine la barra blu con il logo bianco e l'utente.
 */
export function Shell() {
  const { t } = useTranslation('comune');
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const { tenantId } = useParams({ strict: false });

  useEffect(() => {
    if (tenantId) ricordaAzienda(tenantId);
    if (tenantId) tieniGuidaAccantoDi(tenantId);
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
  // F-292: la barra «Torna alla guida» sta sopra la barra inferiore: la pagina le lascia il posto.
  const guidaAccanto = useGuidaAccanto(tenantId) !== null;
  // F-402 (B-26): azienda inesistente o di cui non si fa parte ⇒ messaggio, non pagina vuota.
  const contesto = useQuery({ ...queryContesto(tenantId ?? ''), enabled: Boolean(tenantId) });
  const senzaAccesso = Boolean(tenantId) && aziendaNonAccessibile(contesto.error);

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
            <header className="vetro-barra sticky top-0 z-20 flex min-h-barra items-center gap-1 px-3 text-barra-testo md:vetro-forte md:top-3 md:mx-4 md:mt-3 md:gap-2 md:rounded-xl md:text-neutro-900 md:shadow-scheda md:[--color-barra-bordo:var(--color-bordo-controllo)] md:[--color-barra-tenue:var(--color-primario-tenue)] md:[--color-barra-testo-tenue:var(--color-neutro-600)] md:[--color-barra-testo:var(--color-neutro-900)] lg:mx-8">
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
          ) : paginaLibera ? (
            // F-287: accesso, registrazione e pagine pubbliche: solo il logo, al centro.
            <header className="flex justify-center px-4 pt-6 md:pt-12">
              <Marchio className="h-9 md:h-11" />
            </header>
          ) : (
            <header className="sticky top-0 z-20 flex min-h-barra items-center gap-2 bg-barra px-4 text-barra-testo">
              <Marchio versione="bianco" className="h-6" />
              <span className="flex-1" />
              <MenuProfilo tenantId={undefined} suScuro />
            </header>
          )}

          {tenantId ? <SchedeVoce tenantId={tenantId} /> : null}

          {/* pb: spazio per la barra inferiore fissa su mobile */}
          <main
            id={ID_CONTENUTO}
            tabIndex={-1}
            className={classi(
              'flex-1 p-4 md:p-8 md:pb-8',
              tenantId && (guidaAccanto ? 'pb-40 md:pb-24 xl:pb-8' : 'pb-24'),
            )}
          >
            {paginaLibera ? null : (
              <>
                <ObbligoAzienda />
                <AvvisoEmailNonConfermata />
                {tenantId ? <BannerCoda tenantId={tenantId} /> : null}
              </>
            )}
            {/* F-404 (collaudo B-31): sul telefono l'avviso dei cookie sta nella pagina. */}
            {desktop ? null : <BannerCookie inPagina />}
            {senzaAccesso ? <AziendaNonAccessibile /> : <Outlet />}
          </main>
          {desktop ? <BannerCookie conGuidaAccanto={guidaAccanto} /> : null}
        </div>

        {/* F-292: la guida accanto al programma (colonna a destra, o barra «Torna alla guida»). */}
        {tenantId ? <GuidaAccanto tenantId={tenantId} /> : null}
      </div>

      {tenantId ? <BarraInferiore tenantId={tenantId} /> : null}
      {/* F-270: profilo, clienti, nuova azienda e testi legali, sopra la pagina in cui si è. */}
      {tenantId ? <FinestraProgramma /> : null}
      {/* F-277: percorso guidato, sopra a tutto. */}
      {tenantId ? <GiroGuidato tenantId={tenantId} /> : null}
    </div>
  );
}
