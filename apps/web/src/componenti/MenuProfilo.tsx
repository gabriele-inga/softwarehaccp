import { Avviso, classi } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter, useRouterState } from '@tanstack/react-router';
import {
  Building2,
  ChevronDown,
  CircleHelp,
  House,
  LogOut,
  RefreshCw,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { eDispositivoCondiviso, PERCORSO_ACCESSO, PERCORSO_DISPOSITIVO } from '../accesso.js';
import { api } from '../api/client.js';
import { queryContesto, querySessione } from '../api/query.js';
import { coda, diUtente } from '../offline/coda.js';
import { riferimenti } from '../offline/riferimenti.js';
import { AvvisoErrore } from './AvvisoErrore.js';
import { LinkFinestra } from './FinestraProgramma.js';

const classeVoce =
  'flex min-h-tocco w-full items-center gap-3 rounded-md px-3 text-left text-base font-medium text-neutro-900 hover:bg-primario-tenue focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento md:min-h-10 md:text-sm';

const FINESTRE_MENU = [
  { finestra: 'profilo', percorso: '/profilo', voce: 'profilo', Icona: UserRound },
  { finestra: 'guida', percorso: '/guida', voce: 'guida', Icona: CircleHelp },
  { finestra: 'clienti', percorso: '/clienti', voce: 'clienti', Icona: Users },
  {
    finestra: 'crea-azienda',
    percorso: '/crea-azienda',
    voce: 'nuovaAzienda',
    Icona: Building2,
  },
] as const;

function Voce({ Icona, children }: { Icona: LucideIcon; children: ReactNode }) {
  return (
    <>
      <Icona aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
      <span className="min-w-0 truncate">{children}</span>
    </>
  );
}

function iniziali(nome: string, cognome: string | null | undefined): string {
  return `${nome.charAt(0)}${cognome?.charAt(0) ?? ''}`.toUpperCase();
}

/**
 * F-261: l'utente in alto a destra (avatar, e su desktop nome e ruolo) con il menu delle cose
 * personali, che prima stavano in fondo ad «Altro»: profilo, clienti del consulente, altra
 * azienda, sincronizzazione del dispositivo, uscita. Su telefono il menu si apre dal basso.
 */
export function MenuProfilo({
  tenantId,
  suScuro = false,
}: {
  tenantId: string | undefined;
  suScuro?: boolean;
}) {
  const { t } = useTranslation(['menu', 'altro']);
  const id = useId();
  const router = useRouter();
  const queryClient = useQueryClient();
  const percorso = useRouterState({ select: (s) => s.location.pathname });
  const sessione = useQuery(querySessione);
  const contesto = useQuery({ ...queryContesto(tenantId ?? ''), enabled: Boolean(tenantId) });
  // Il menu è aperto solo sulla pagina in cui lo si è aperto: cambiando pagina si chiude da sé.
  const [apertoSu, setApertoSu] = useState<string | null>(null);
  const aperto = apertoSu === percorso;
  // Su desktop il pannello sta sotto il pulsante: la posizione si misura all'apertura.
  const [posizione, setPosizione] = useState({ top: 0, right: 0 });
  const radice = useRef<HTMLDivElement>(null);
  const pulsante = useRef<HTMLButtonElement>(null);
  const pannello = useRef<HTMLDivElement>(null);

  const voci = useSyncExternalStore(coda.iscrivi, coda.voci);
  const utenteId = sessione.data?.utente.id;
  const daInviare = utenteId ? voci.filter((v) => diUtente(v, utenteId)).length : 0;

  const esci = useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: async () => {
      // F-095: la coda resta (attribuita all'autore), i dati di riferimento no.
      await riferimenti.svuota();
      queryClient.clear();
      // F-022: sul tablet condiviso si torna a "Chi sei?".
      router.history.push(eDispositivoCondiviso() ? PERCORSO_DISPOSITIVO : PERCORSO_ACCESSO);
    },
  });

  // Il menu si chiude con Esc e toccando fuori.
  useEffect(() => {
    if (!aperto) return;
    const suTasto = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setApertoSu(null);
      pulsante.current?.focus();
    };
    const suClic = (e: MouseEvent) => {
      const bersaglio = e.target as Node;
      if (!radice.current?.contains(bersaglio) && !pannello.current?.contains(bersaglio)) {
        setApertoSu(null);
      }
    };
    document.addEventListener('keydown', suTasto);
    document.addEventListener('mousedown', suClic);
    return () => {
      document.removeEventListener('keydown', suTasto);
      document.removeEventListener('mousedown', suClic);
    };
  }, [aperto]);

  if (!sessione.data) return null;
  const { utente, membership } = sessione.data;
  const nomeCompleto = [utente.nome, utente.cognome].filter(Boolean).join(' ');
  const ruolo = contesto.data?.ruolo;
  const consulente = membership.some((m) => m.ruolo === 'consulente');
  const sigla = iniziali(utente.nome, utente.cognome);

  return (
    <div ref={radice} className="relative shrink-0">
      <button
        ref={pulsante}
        type="button"
        aria-expanded={aperto}
        aria-controls={id}
        data-testid="menu-profilo"
        data-giro="profilo"
        onClick={() => {
          if (aperto) {
            setApertoSu(null);
            return;
          }
          const riquadro = pulsante.current?.getBoundingClientRect();
          if (riquadro) {
            setPosizione({
              top: riquadro.bottom + 8,
              // `clientWidth` esclude la barra di scorrimento, come fa `right` negli elementi fissi.
              right: Math.max(8, document.documentElement.clientWidth - riquadro.right),
            });
          }
          setApertoSu(percorso);
        }}
        className={classi(
          'flex min-h-tocco min-w-tocco items-center justify-center gap-2 rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-10 md:min-w-0 md:justify-start md:pr-2',
          suScuro ? 'hover:bg-barra-tenue' : 'hover:bg-primario-tenue',
        )}
      >
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-full bg-linear-to-br from-barra-bordo to-barra text-sm font-bold text-barra-testo shadow-pulsante-scuro"
        >
          {sigla}
        </span>
        <span className="sr-only">{t('menu:profilo.apri')}</span>
        {/* Nome e ruolo solo da 1280 px: sotto la barra in alto non ci starebbe (collaudo). */}
        <span className="hidden min-w-0 flex-col text-left xl:flex">
          <span
            className={classi(
              'truncate text-sm leading-tight font-semibold',
              suScuro ? 'text-barra-testo' : 'text-neutro-900',
            )}
          >
            {nomeCompleto}
          </span>
          {ruolo ? (
            <span className="truncate text-xs leading-tight text-neutro-600">
              {t(`menu:ruoli.${ruolo}`)}
            </span>
          ) : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={classi(
            'hidden size-4 md:block',
            suScuro ? 'text-barra-testo-tenue' : 'text-neutro-600',
          )}
        />
      </button>

      {aperto
        ? // Fuori dall'intestazione: lì la sfocatura fa da riferimento agli elementi `fixed`, e su
          // telefono il pannello finirebbe fuori dallo schermo.
          createPortal(
            <>
              <div aria-hidden="true" className="fixed inset-0 z-30 bg-velo md:hidden" />
              <div
                ref={pannello}
                id={id}
                style={
                  {
                    '--menu-top': `${String(posizione.top)}px`,
                    '--menu-right': `${String(posizione.right)}px`,
                  } as CSSProperties
                }
                className="vetro-forte fixed inset-x-2 bottom-2 z-40 flex flex-col gap-1 rounded-xl p-2 font-sans text-base text-neutro-900 shadow-scheda md:inset-x-auto md:top-[var(--menu-top)] md:right-[var(--menu-right)] md:bottom-auto md:w-80"
              >
                <div className="flex items-center gap-3 px-2 py-2">
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-barra-bordo to-barra font-bold text-barra-testo"
                  >
                    {sigla}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{nomeCompleto}</p>
                    <p className="truncate text-sm text-neutro-600">
                      {ruolo ? `${utente.email} · ${t(`menu:ruoli.${ruolo}`)}` : utente.email}
                    </p>
                  </div>
                </div>
                <div className="border-t border-bordo" />
                {tenantId ? null : (
                  // Fuori dall'azienda (inviti, pagine pubbliche) non c'è il menu: da qui si rientra.
                  <Link to="/" className={classeVoce}>
                    <Voce Icona={House}>{t('menu:profilo.tornaAzienda')}</Voce>
                  </Link>
                )}
                {/* F-270: si aprono in una finestra sopra la pagina in cui si è. */}
                {FINESTRE_MENU.map(({ finestra, percorso: pagina, voce, Icona }) => {
                  if (finestra === 'clienti' && !consulente) return null;
                  const contenuto = <Voce Icona={Icona}>{t(`menu:profilo.${voce}`)}</Voce>;
                  return tenantId ? (
                    <LinkFinestra
                      key={finestra}
                      finestra={finestra}
                      className={classeVoce}
                      onClick={() => {
                        // Chiusa la finestra il focus torna al pulsante del menu, che intanto si chiude.
                        setApertoSu(null);
                        pulsante.current?.focus();
                      }}
                    >
                      {contenuto}
                    </LinkFinestra>
                  ) : (
                    <Link key={finestra} to={pagina} className={classeVoce}>
                      {contenuto}
                    </Link>
                  );
                })}
                {tenantId ? (
                  <Link
                    to="/t/$tenantId/sincronizzazione"
                    params={{ tenantId }}
                    className={classeVoce}
                  >
                    <Voce Icona={RefreshCw}>{t('menu:profilo.sincronizzazione')}</Voce>
                  </Link>
                ) : null}
                <div className="border-t border-bordo" />
                {esci.error ? <AvvisoErrore errore={esci.error} /> : null}
                {daInviare > 0 ? (
                  <Avviso tono="attenzione">
                    <p>{t('altro:codaUscita', { count: daInviare })}</p>
                  </Avviso>
                ) : null}
                <button
                  type="button"
                  className={classi(classeVoce, 'text-tono-critico')}
                  disabled={esci.isPending}
                  onClick={() => {
                    esci.mutate();
                  }}
                >
                  <LogOut aria-hidden="true" className="size-5 shrink-0" />
                  <span>{esci.isPending ? t('menu:profilo.uscita') : t('menu:profilo.esci')}</span>
                </button>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
