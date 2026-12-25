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
  ArrowUpRight,
  BookA,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Factory,
  FolderOpen,
  Lock,
  ScanSearch,
  Settings,
  Tag,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import {
  createContext,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  pezzi,
  testoSemplice,
  useTraduci,
  type Traduci,
} from '../../componenti/nomi-interfaccia.js';
import { TestoConNomi } from '../../componenti/TestoConNomi.js';
import {
  apriGuidaAccanto,
  chiudiGuidaAccanto,
  spostaGuidaAccanto,
  useGuidaAccanto,
  type GuidaAccanto,
} from '../../guida/accanto.js';
import { RigheGiri } from '../../giro/RigheGiri.js';
import { avviaGiro } from '../../giro/stato.js';
import { GUIDA } from '../../i18n/it/guida/indice.js';
import type { AreaGuida, ArticoloGuida } from '../../i18n/it/guida/tipi.js';
import { paginaConsentita, type ContestoMenu, type PaginaMenu } from '../../menu.js';
import { PAGINE_MENU, paginaDelNome, siPuoAprire } from './collegamenti.js';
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
  glossario: BookA,
};

/** Le pagine del menu hanno solo `$tenantId` come parametro: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/altro';

const ETICHETTE = new Map<string, PaginaMenu['etichetta']>(
  PAGINE_MENU.map((p) => [p.to, p.etichetta]),
);
const ARTICOLI = GUIDA.flatMap((area) => area.articoli.map((articolo) => ({ area, articolo })));

/** Titolo già scritto di un argomento o di un'area (per la barra «Torna alla guida»). */
export function titoloArgomento(argomento: string | undefined, t: Traduci): string | undefined {
  const articolo = ARTICOLI.find((x) => x.articolo.id === argomento)?.articolo;
  if (articolo) return testoSemplice(articolo.titolo, t);
  return GUIDA.find((a) => a.id === argomento)?.titolo;
}

/**
 * Dove sta la guida che si legge: nella finestra (l'argomento è nell'indirizzo) o nel pannello
 * accanto al programma (F-292: l'argomento è in `guida/accanto.ts` e si cambia con `vai`).
 */
interface Ambiente {
  tenantId: string | undefined;
  contesto: ContestoMenu | undefined;
  accanto: GuidaAccanto | null;
  vai?: ((argomento: string | undefined) => void) | undefined;
}
export const AmbienteGuida = createContext<Ambiente>({
  tenantId: undefined,
  contesto: undefined,
  accanto: null,
});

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
  const { vai } = use(AmbienteGuida);
  if (vai) {
    return (
      <button
        type="button"
        onClick={() => {
          onClick?.();
          vai(argomento);
        }}
        aria-current={attivo ? 'true' : undefined}
        className={classi('text-left', className)}
      >
        {children}
      </button>
    );
  }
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
                chiudiGuidaAccanto();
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
          <TestoGuida argomento={area.id}>{area.intro}</TestoGuida>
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

const classeCollegamento =
  'rounded-sm py-1 font-semibold text-accento underline decoration-2 underline-offset-3 hover:bg-primario-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';

/**
 * F-292: un testo della guida in cui i nomi delle pagine sono collegamenti. Toccandone uno si apre
 * quella pagina e la guida resta accanto, sul passo da cui si è partiti. Se chi legge non può
 * aprire la pagina, il nome resta in grassetto con un lucchetto.
 */
function TestoGuida({
  argomento,
  passo,
  children,
}: {
  argomento: string;
  passo?: string;
  children: string;
}) {
  const { t } = useTranslation('guida');
  const traduci = useTraduci();
  const { tenantId, contesto } = use(AmbienteGuida);
  return pezzi(children, traduci).map((p, i) => {
    const pagina = tenantId ? paginaDelNome(p) : undefined;
    if (pagina && tenantId && siPuoAprire(pagina, contesto)) {
      return (
        <Link
          key={i}
          to={pagina as PercorsoAzienda}
          params={{ tenantId }}
          data-collegamento-guida=""
          className={classeCollegamento}
          onClick={() => {
            apriGuidaAccanto({
              tenantId,
              argomento,
              titolo: titoloArgomento(argomento, traduci),
              passo,
            });
          }}
        >
          {p.testo}
          <ArrowUpRight aria-hidden="true" className="ml-0.5 inline size-3.5 align-[-1px]" />
        </Link>
      );
    }
    if (p.nome) {
      return (
        <strong key={i} className="font-semibold text-neutro-900">
          {p.testo}
          {pagina && contesto ? (
            <span title={t('nonVisibileBreve')}>
              <Lock
                aria-hidden="true"
                className="ml-1 inline size-3.5 align-[-1px] text-neutro-500"
              />
              <span className="sr-only"> ({t('nonVisibileBreve')})</span>
            </span>
          ) : null}
        </strong>
      );
    }
    return p.testo;
  });
}

function Passi({
  argomento,
  procedura,
  passi,
}: {
  argomento: string;
  procedura: number;
  passi: readonly string[];
}) {
  const { t } = useTranslation('guida');
  const { accanto } = use(AmbienteGuida);
  return (
    <ol className="flex max-w-prose flex-col gap-1">
      {passi.map((passo, i) => {
        const id = `${String(procedura)}-${String(i)}`;
        const qui = accanto?.argomento === argomento && accanto.passo === id;
        return (
          <li
            key={passo}
            aria-current={qui ? 'step' : undefined}
            className={classi(
              '-mx-2 flex items-start gap-3 rounded-md px-2 py-1.5',
              qui && 'bg-accento-tenue',
            )}
          >
            <span
              aria-hidden="true"
              className={classi(
                'mt-px flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums',
                qui ? 'bg-accento text-primario-testo' : 'bg-accento-tenue text-accento-scuro',
              )}
            >
              {i + 1}
            </span>
            <span className="min-w-0 text-neutro-700">
              {qui ? (
                <span className="block text-xs font-bold tracking-wide text-accento-scuro uppercase">
                  {t('seiQui')}
                </span>
              ) : null}
              <TestoGuida argomento={argomento} passo={id}>
                {passo}
              </TestoGuida>
            </span>
          </li>
        );
      })}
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
  const traduci = useTraduci();
  const daAprire = articolo.pagine.filter((p) => paginaConsentita(p, contesto));
  if (daAprire.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {daAprire.map((pagina) => {
        const etichetta = ETICHETTE.get(pagina);
        return etichetta ? (
          <li key={pagina}>
            {/* Cambia pagina sotto: la finestra si chiude e la guida resta accanto (F-292). */}
            <Link
              to={pagina as PercorsoAzienda}
              params={{ tenantId }}
              onClick={() => {
                apriGuidaAccanto({
                  tenantId,
                  argomento: articolo.id,
                  titolo: testoSemplice(articolo.titolo, traduci),
                });
              }}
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

function Articolo({ area, articolo }: { area: AreaGuida; articolo: ArticoloGuida }) {
  const { t } = useTranslation('guida');
  const traduci = useTraduci();
  const { tenantId, contesto, accanto } = use(AmbienteGuida);
  const idDaSapere = useId();
  // Il passo da cui si è partiti torna in vista quando la guida si riapre o cambia pannello.
  const passoAperto = accanto?.argomento === articolo.id ? accanto.passo : undefined;
  const procedure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!passoAperto) return;
    const passo = procedure.current?.querySelector('[aria-current="step"]');
    // In jsdom `scrollIntoView` non c'è.
    if (passo && 'scrollIntoView' in passo) passo.scrollIntoView({ block: 'center' });
  }, [passoAperto, articolo.id]);
  const conCollegamenti = Boolean(tenantId) && articolo.procedure.length > 0;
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
          <TestoGuida argomento={articolo.id}>{articolo.intro}</TestoGuida>
        </p>
      </div>
      {tenantId ? <ApriPagine articolo={articolo} contesto={contesto} tenantId={tenantId} /> : null}
      {siApre(articolo, contesto) ? null : (
        <Avviso tono="info">
          <p>{t('nonVisibile')}</p>
        </Avviso>
      )}
      {conCollegamenti ? (
        <p className="max-w-prose text-sm text-neutro-600">{t('comeSiSegue')}</p>
      ) : null}
      <div ref={procedure} className="flex flex-col gap-5">
        {articolo.procedure.map((p, i) => (
          <section key={p.titolo} className="flex flex-col gap-2">
            <h3 className="text-titolo-sezione">{testoSemplice(p.titolo, traduci)}</h3>
            <Passi argomento={articolo.id} procedura={i} passi={p.passi} />
          </section>
        ))}
      </div>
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
                <TestoGuida argomento={articolo.id}>{testo}</TestoGuida>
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

/** L'argomento, la sua area o l'inizio: lo stesso contenuto nella finestra e nel pannello accanto. */
export function ContenutoGuida({ argomento }: { argomento: string | undefined }) {
  const { tenantId, contesto } = use(AmbienteGuida);
  const trovato = ARTICOLI.find((x) => x.articolo.id === argomento);
  const area = trovato?.area ?? GUIDA.find((a) => a.id === argomento);
  if (trovato) return <Articolo area={trovato.area} articolo={trovato.articolo} />;
  if (area) return <Area area={area} contesto={contesto} />;
  return <Inizio tenantId={tenantId} />;
}

/**
 * F-276: la guida del programma. Su desktop a sinistra la ricerca e le aree (quella aperta mostra
 * i suoi argomenti), a destra l'argomento; sul telefono una cosa alla volta. Mostra tutto a tutti:
 * dove il ruolo non arriva lo dice. L'argomento aperto sta nell'indirizzo (`argomento=oggi-nc`).
 * F-292: i nomi delle pagine nei passi sono collegamenti; toccandoli la guida resta accanto al
 * programma (`guida/accanto.ts`, `componenti/GuidaAccanto.tsx`).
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
  // F-292: se la guida era accanto al programma, chiudendo la finestra resta su ciò che si legge.
  const accanto = useGuidaAccanto(tenantId);
  useEffect(() => {
    if (inFinestra) spostaGuidaAccanto(argomento, titoloArgomento(argomento, traduci));
  }, [inFinestra, argomento, traduci]);
  const ambiente = useMemo(() => ({ tenantId, contesto, accanto }), [tenantId, contesto, accanto]);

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
    <AmbienteGuida value={ambiente}>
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
          ) : (
            <ContenutoGuida argomento={argomento} />
          )}
        </div>
      </div>
    </AmbienteGuida>
  );
}
