import {
  Avviso,
  CampoTesto,
  classi,
  classiRigaElenco,
  ElencoRighe,
  RiquadroIcona,
  useInFinestra,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useRouter, useSearch } from '@tanstack/react-router';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Factory,
  FolderOpen,
  ScanSearch,
  Settings,
  Tag,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { testoSemplice, useTraduci } from '../../componenti/nomi-interfaccia.js';
import { TestoConNomi } from '../../componenti/TestoConNomi.js';
import { RigheGiri } from '../../giro/RigheGiri.js';
import { avviaGiro } from '../../giro/stato.js';
import { GUIDA } from '../../i18n/it/guida/indice.js';
import type { AreaGuida, ArticoloGuida } from '../../i18n/it/guida/tipi.js';
import {
  GRUPPI_IMPOSTAZIONI,
  paginaConsentita,
  SEZIONI_MENU,
  type ContestoMenu,
  type PaginaMenu,
} from '../../menu.js';
import { cercaNellaGuida, indiceRicerca } from './testo.js';

const ICONE: Record<AreaGuida['id'], LucideIcon> = {
  'primi-passi': Compass,
  oggi: ClipboardCheck,
  produzione: Factory,
  prodotti: Tag,
  piano: FolderOpen,
  verifiche: ScanSearch,
  impostazioni: Settings,
  account: UserRound,
};

/** Le pagine del menu hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/altro';

const ETICHETTE = new Map<string, PaginaMenu['etichetta']>(
  [
    ...SEZIONI_MENU.flatMap((s) => s.voci.flatMap((v): readonly PaginaMenu[] => v.pagine)),
    ...GRUPPI_IMPOSTAZIONI.flatMap((g): readonly PaginaMenu[] => g.pagine),
  ].map((p) => [p.to, p.etichetta]),
);
const ARTICOLI = GUIDA.flatMap((area) => area.articoli.map((articolo) => ({ area, articolo })));

/**
 * Cambia argomento senza allungare la cronologia: così il tasto indietro del telefono e la X
 * chiudono sempre la guida, invece di ripercorrere gli argomenti letti.
 */
function LinkArgomento({
  argomento,
  onClick,
  attivo,
  className,
  children,
}: {
  argomento: string | undefined;
  onClick?: (() => void) | undefined;
  attivo?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to="."
      search={(attuale) => ({ ...attuale, argomento })}
      state={(attuale) => attuale}
      replace
      resetScroll={false}
      onClick={onClick}
      aria-current={attivo ? 'true' : undefined}
      className={className}
    >
      {children}
    </Link>
  );
}

/** Falso solo quando si sa che nessuna delle pagine di cui parla si può aprire. */
function siApre(articolo: ArticoloGuida, contesto: ContestoMenu | undefined): boolean {
  if (!contesto || articolo.pagine.length === 0) return true;
  return articolo.pagine.some((p) => paginaConsentita(p, contesto));
}

function RigaArgomento({
  area,
  articolo,
  contesto,
  conArea = false,
  onClick,
}: {
  area: AreaGuida;
  articolo: ArticoloGuida;
  contesto: ContestoMenu | undefined;
  conArea?: boolean;
  onClick?: (() => void) | undefined;
}) {
  const { t } = useTranslation('guida');
  const traduci = useTraduci();
  return (
    <li>
      <LinkArgomento argomento={articolo.id} onClick={onClick} className={classiRigaElenco}>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-neutro-900">
            {testoSemplice(articolo.titolo, traduci)}
          </span>
          <span className="line-clamp-2 text-sm text-neutro-600">
            {conArea ? `${area.titolo} · ` : null}
            {testoSemplice(articolo.intro, traduci)}
          </span>
          {siApre(articolo, contesto) ? null : (
            <span className="text-sm text-neutro-600 italic">{t('nonVisibileBreve')}</span>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
      </LinkArgomento>
    </li>
  );
}

const classeElenco = 'shrink-0 overflow-hidden rounded-lg bg-superficie shadow-scheda';
const classeIndietro =
  '-ml-2 inline-flex min-h-tocco items-center gap-1 self-start rounded-md px-2 text-sm font-medium text-accento hover:bg-primario-tenue focus-visible:outline-2 focus-visible:outline-accento md:min-h-9';

/** Titolo del contenuto: cambiando argomento riceve il focus, così si riparte da lì. */
function Titolo({ children }: { children: ReactNode }) {
  return (
    <h2 data-titolo-guida="" tabIndex={-1} className="text-titolo-pagina outline-none">
      {children}
    </h2>
  );
}

function Inizio({ tenantId }: { tenantId: string | undefined }) {
  const { t } = useTranslation(['guida', 'giro']);
  const router = useRouter();
  const idGiri = useId();
  return (
    <>
      <Titolo>{t('guida:inizio')}</Titolo>
      <ul className="grid gap-3 lg:grid-cols-2">
        {GUIDA.map((area) => {
          const Icona = ICONE[area.id];
          return (
            <li key={area.id} className="min-w-0">
              <LinkArgomento
                argomento={area.id}
                className="flex h-full min-h-tocco items-start gap-3 rounded-lg bg-superficie p-4 shadow-scheda hover:bg-superficie-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento"
              >
                <RiquadroIcona>
                  <Icona />
                </RiquadroIcona>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-titolo-scheda">{area.titolo}</span>
                  <span className="text-sm text-neutro-600">
                    <TestoConNomi>{area.intro}</TestoConNomi>
                  </span>
                </span>
              </LinkArgomento>
            </li>
          );
        })}
      </ul>
      {tenantId ? (
        <section aria-labelledby={idGiri} className="flex flex-col gap-2">
          <h3 id={idGiri} className="text-titolo-sezione">
            {t('giro:scegli')}
          </h3>
          <p className="text-sm text-neutro-600">{t('giro:scegliTesto')}</p>
          <ElencoRighe className={classeElenco}>
            <RigheGiri
              tenantId={tenantId}
              onScegli={(giro) => {
                // La guida si chiude: il giro mostra le pagine che ci sono sotto.
                const { pathname } = router.state.location;
                router.history.replace(pathname);
                avviaGiro(giro, pathname);
              }}
            />
          </ElencoRighe>
        </section>
      ) : null}
      <p className="max-w-prose text-sm text-neutro-600">{t('guida:nota')}</p>
    </>
  );
}

function Area({ area, contesto }: { area: AreaGuida; contesto: ContestoMenu | undefined }) {
  const { t } = useTranslation('guida');
  return (
    <>
      <LinkArgomento argomento={undefined} className={classeIndietro}>
        <ChevronLeft aria-hidden="true" className="size-4" />
        {t('tutti')}
      </LinkArgomento>
      <div className="flex flex-col gap-1">
        <Titolo>{area.titolo}</Titolo>
        <p className="text-neutro-700">
          <TestoConNomi>{area.intro}</TestoConNomi>
        </p>
      </div>
      <ElencoRighe className={classeElenco}>
        {area.articoli.map((articolo) => (
          <RigaArgomento key={articolo.id} area={area} articolo={articolo} contesto={contesto} />
        ))}
      </ElencoRighe>
    </>
  );
}

function Passi({ passi }: { passi: readonly string[] }) {
  return (
    <ol className="flex max-w-prose flex-col gap-2.5">
      {passi.map((passo, i) => (
        <li key={passo} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full bg-accento-tenue text-sm font-bold text-accento-scuro tabular-nums"
          >
            {i + 1}
          </span>
          <span className="min-w-0 text-neutro-700">
            <TestoConNomi>{passo}</TestoConNomi>
          </span>
        </li>
      ))}
    </ol>
  );
}

function ApriPagine({
  articolo,
  contesto,
  tenantId,
}: {
  articolo: ArticoloGuida;
  contesto: ContestoMenu | undefined;
  tenantId: string;
}) {
  const { t } = useTranslation(['guida', 'altro', 'menu']);
  const daAprire = articolo.pagine.filter((p) => paginaConsentita(p, contesto));
  if (daAprire.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {daAprire.map((pagina) => {
        const etichetta = ETICHETTE.get(pagina);
        return etichetta ? (
          <li key={pagina}>
            {/* Cambia pagina sotto e, senza `finestra` nell'indirizzo, la guida si chiude. */}
            <Link
              to={pagina as PercorsoAzienda}
              params={{ tenantId }}
              className="inline-flex min-h-tocco items-center gap-2 rounded-md bg-primario-tenue px-3 text-sm font-semibold text-primario-scuro hover:bg-accento-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-9"
            >
              {t('guida:apri', { pagina: t(etichetta) })}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </li>
        ) : null;
      })}
    </ul>
  );
}

function Articolo({
  area,
  articolo,
  contesto,
  tenantId,
}: {
  area: AreaGuida;
  articolo: ArticoloGuida;
  contesto: ContestoMenu | undefined;
  tenantId: string | undefined;
}) {
  const { t } = useTranslation('guida');
  const traduci = useTraduci();
  const idDaSapere = useId();
  const posto = ARTICOLI.findIndex((x) => x.articolo.id === articolo.id);
  const precedente = ARTICOLI[posto - 1];
  const successivo = ARTICOLI[posto + 1];
  return (
    <>
      <LinkArgomento argomento={area.id} className={classeIndietro}>
        <ChevronLeft aria-hidden="true" className="size-4" />
        {area.titolo}
      </LinkArgomento>
      <div className="flex flex-col gap-2">
        <Titolo>{testoSemplice(articolo.titolo, traduci)}</Titolo>
        <p className="max-w-prose text-neutro-700">
          <TestoConNomi>{articolo.intro}</TestoConNomi>
        </p>
      </div>
      {tenantId ? <ApriPagine articolo={articolo} contesto={contesto} tenantId={tenantId} /> : null}
      {siApre(articolo, contesto) ? null : (
        <Avviso tono="info">
          <p>{t('nonVisibile')}</p>
        </Avviso>
      )}
      {articolo.procedure.map((p) => (
        <section key={p.titolo} className="flex flex-col gap-3">
          <h3 className="text-titolo-sezione">{testoSemplice(p.titolo, traduci)}</h3>
          <Passi passi={p.passi} />
        </section>
      ))}
      {articolo.daSapere.length > 0 ? (
        <section
          aria-labelledby={idDaSapere}
          className="flex flex-col gap-2 rounded-lg bg-primario/6 p-4"
        >
          <h3 id={idDaSapere} className="text-titolo-scheda">
            {t('daSapere')}
          </h3>
          <ul className="flex max-w-prose list-disc flex-col gap-1.5 pl-5 text-neutro-700 marker:text-neutro-500">
            {articolo.daSapere.map((testo) => (
              <li key={testo}>
                <TestoConNomi>{testo}</TestoConNomi>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <nav
        aria-label={t('altriArgomenti')}
        className="mt-auto flex flex-col justify-between gap-2 border-t border-bordo pt-4 sm:flex-row"
      >
        {precedente ? (
          <LinkArgomento
            argomento={precedente.articolo.id}
            className={classi(classeIndietro, 'ml-0')}
          >
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
            {t('precedente', { titolo: testoSemplice(precedente.articolo.titolo, traduci) })}
          </LinkArgomento>
        ) : (
          <span />
        )}
        {successivo ? (
          <LinkArgomento
            argomento={successivo.articolo.id}
            className={classi(classeIndietro, 'ml-0 text-left sm:text-right')}
          >
            {t('successivo', { titolo: testoSemplice(successivo.articolo.titolo, traduci) })}
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </LinkArgomento>
        ) : null}
      </nav>
    </>
  );
}

const classeVoceIndice =
  'flex items-center rounded-md text-sm text-neutro-700 hover:bg-superficie/60 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento';
const classeVoceAttiva = 'bg-superficie font-semibold text-neutro-900 shadow-voce-attiva';

/** Indice del desktop: le aree, e sotto quella aperta i suoi argomenti. */
function Indice({
  areaAperta,
  aperto,
  onScelta,
}: {
  areaAperta: AreaGuida | undefined;
  aperto: string | undefined;
  onScelta: () => void;
}) {
  const { t } = useTranslation('guida');
  const traduci = useTraduci();
  const ref = useRef<HTMLElement>(null);
  // Con «Precedente» e «Successivo» la voce aperta resta in vista.
  useEffect(() => {
    const attiva = ref.current?.querySelector('[aria-current]');
    // In jsdom `scrollIntoView` non c'è.
    if (attiva && 'scrollIntoView' in attiva) attiva.scrollIntoView({ block: 'nearest' });
  }, [aperto]);
  return (
    <nav
      ref={ref}
      aria-label={t('indice')}
      className="scorrimento-fine hidden min-h-0 flex-1 overflow-y-auto overscroll-contain md:block"
    >
      <ul className="flex flex-col gap-0.5 pb-2">
        {GUIDA.map((area) => {
          const Icona = ICONE[area.id];
          const aperta = areaAperta?.id === area.id;
          return (
            <li key={area.id}>
              <LinkArgomento
                argomento={area.id}
                onClick={onScelta}
                attivo={area.id === aperto}
                className={classi(
                  classeVoceIndice,
                  'min-h-10 gap-3 px-3 font-medium',
                  aperta && 'font-semibold text-neutro-900',
                  area.id === aperto && classeVoceAttiva,
                )}
              >
                <Icona aria-hidden="true" className="size-4.5 shrink-0 text-neutro-600" />
                {area.titolo}
              </LinkArgomento>
              {aperta ? (
                <ul className="my-1 ml-5 flex flex-col gap-0.5 border-l border-primario/15 pl-2.5">
                  {area.articoli.map((articolo) => (
                    <li key={articolo.id}>
                      <LinkArgomento
                        argomento={articolo.id}
                        onClick={onScelta}
                        attivo={articolo.id === aperto}
                        className={classi(
                          classeVoceIndice,
                          'min-h-8 px-2.5 py-1',
                          articolo.id === aperto && classeVoceAttiva,
                        )}
                      >
                        {testoSemplice(articolo.titolo, traduci)}
                      </LinkArgomento>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * F-276: la guida del programma. Su desktop a sinistra la ricerca e le aree (quella aperta mostra
 * i suoi argomenti), a destra l'argomento; sul telefono una cosa alla volta. Mostra tutto a tutti:
 * dove il ruolo non arriva lo dice. L'argomento aperto sta nell'indirizzo (`argomento=oggi-nc`).
 */
export function PaginaGuida() {
  const { t } = useTranslation('guida');
  const traduci = useTraduci();
  const inFinestra = useInFinestra();
  const idCerca = useId();
  const { tenantId } = useParams({ strict: false });
  const argomento = useSearch({ strict: false, select: (s) => s.argomento });
  const contesto = useQuery({ ...queryContesto(tenantId ?? ''), enabled: Boolean(tenantId) }).data;
  const [cercato, setCercato] = useState('');
  const indice = useMemo(() => indiceRicerca(GUIDA, traduci), [traduci]);
  const risultati = useMemo(() => cercaNellaGuida(indice, cercato), [indice, cercato]);
  const inRicerca = cercato.trim() !== '';
  const finita = () => {
    setCercato('');
  };

  const trovato = ARTICOLI.find((x) => x.articolo.id === argomento);
  const areaAperta = trovato?.area ?? GUIDA.find((a) => a.id === argomento);

  // Nuovo argomento: si riparte dall'alto e dal suo titolo (tastiera e lettori di schermo).
  const contenuto = useRef<HTMLDivElement>(null);
  const titoloGuida = useRef<HTMLHeadingElement>(null);
  const precedente = useRef(argomento);
  // La finestra si apre prima che arrivino i contenuti: senza questo il focus resta sulla X.
  useEffect(() => {
    if (inFinestra) titoloGuida.current?.focus({ preventScroll: true });
  }, [inFinestra]);
  useEffect(() => {
    if (precedente.current === argomento) return;
    precedente.current = argomento;
    const riquadro = contenuto.current;
    if (!riquadro) return;
    riquadro.scrollTop = 0;
    const titolo = riquadro.querySelector<HTMLElement>('[data-titolo-guida]');
    titolo?.focus({ preventScroll: inFinestra });
  }, [argomento, inFinestra]);

  return (
    <div
      className={classi(
        'flex flex-col md:flex-row',
        inFinestra && 'min-h-0 flex-1 overflow-hidden',
      )}
    >
      <div className="flex shrink-0 flex-col gap-3 bg-primario/6 p-4 md:min-h-0 md:w-76 md:p-5 md:pr-3">
        <h1
          ref={titoloGuida}
          tabIndex={-1}
          className="pr-10 text-titolo-sezione outline-none md:pr-0"
        >
          {t('titolo')}
        </h1>
        <div className="md:pr-2">
          <label htmlFor={idCerca} className="sr-only">
            {t('cerca')}
          </label>
          <CampoTesto
            id={idCerca}
            type="search"
            className="w-full"
            value={cercato}
            placeholder={t('segnaposto')}
            onChange={(e) => {
              setCercato(e.currentTarget.value);
            }}
          />
        </div>
        <Indice areaAperta={areaAperta} aperto={argomento} onScelta={finita} />
      </div>

      <div
        ref={contenuto}
        className={classi(
          'flex min-w-0 flex-1 flex-col gap-5 p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-6 md:pr-16 md:pl-8',
          inFinestra && 'scorrimento-fine min-h-0 overflow-y-auto overscroll-contain',
        )}
      >
        <p role="status" className={inRicerca ? 'text-sm text-neutro-600' : 'sr-only'}>
          {inRicerca && risultati.length > 0 ? t('risultati', { count: risultati.length }) : null}
          {inRicerca && risultati.length === 0 ? t('nessunRisultato') : null}
        </p>
        {inRicerca ? (
          risultati.length > 0 ? (
            <ElencoRighe className={classeElenco}>
              {risultati.map(({ area, articolo }) => (
                <RigaArgomento
                  key={articolo.id}
                  area={area}
                  articolo={articolo}
                  contesto={contesto}
                  conArea
                  onClick={finita}
                />
              ))}
            </ElencoRighe>
          ) : (
            <p className="text-neutro-600">{t('nessunRisultatoAiuto')}</p>
          )
        ) : trovato ? (
          <Articolo
            area={trovato.area}
            articolo={trovato.articolo}
            contesto={contesto}
            tenantId={tenantId}
          />
        ) : areaAperta ? (
          <Area area={areaAperta} contesto={contesto} />
        ) : (
          <Inizio tenantId={tenantId} />
        )}
      </div>
    </div>
  );
}
