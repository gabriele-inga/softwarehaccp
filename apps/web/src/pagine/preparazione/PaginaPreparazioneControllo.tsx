import type {
  Funzionalita,
  StatoVoceAutovalutazione,
  VoceAutovalutazione,
  VoceAutovalutazioneId,
} from '@haccp/shared';
import {
  Badge,
  classi,
  ContenitorePagina,
  ElencoRighe,
  IconaSfondo,
  IntestazionePagina,
  Scheda,
  type ColoreRiquadro,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import {
  BookOpenCheck,
  BookText,
  Bug,
  Building2,
  CalendarSync,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Crosshair,
  Eye,
  EyeOff,
  FileCheck,
  FileText,
  FolderOpen,
  Gauge,
  GraduationCap,
  Hand,
  Handshake,
  ListChecks,
  Map as Planimetria,
  Microscope,
  Route,
  Ruler,
  SearchCheck,
  ShieldAlert,
  ShoppingBasket,
  Sparkles,
  SprayCan,
  Store,
  Thermometer,
  TriangleAlert,
  Wheat,
  Workflow,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryPreparazioneControllo } from '../../api/preparazione-controllo.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { data } from '../ispezione/sezioni.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/preparazione-controllo');

/**
 * Stati neutri (F-229): mai "conforme"; il significato è nel testo, non nel colore. Nell'ordine in
 * cui conviene occuparsene (F-270): prima ciò che è da guardare, per ultimo ciò che ha già i dati.
 * L'ambra in questa pagina vuol dire solo «da guardare».
 */
const STATI = ['da_guardare', 'a_mano', 'dati_presenti', 'non_visibile'] as const;
const ASPETTO: Record<StatoVoceAutovalutazione, { colore: ColoreRiquadro; Icona: LucideIcon }> = {
  da_guardare: { colore: 'ambra', Icona: Eye },
  a_mano: { colore: 'acciaio', Icona: Hand },
  dati_presenti: { colore: 'azzurro', Icona: FileText },
  non_visibile: { colore: 'acciaio', Icona: EyeOff },
};

type Destinazione =
  | '/t/$tenantId/piano'
  | '/t/$tenantId/impostazioni/dati-legali'
  | '/t/$tenantId/impostazioni/punti-controllo'
  | '/t/$tenantId/registri'
  | '/t/$tenantId/pulizie'
  | '/t/$tenantId/impostazioni/piano-pulizie'
  | '/t/$tenantId/impostazioni/infestanti'
  | '/t/$tenantId/impostazioni/attrezzature'
  | '/t/$tenantId/impostazioni/strumenti'
  | '/t/$tenantId/analisi'
  | '/t/$tenantId/impostazioni/fornitori'
  | '/t/$tenantId/ddt'
  | '/t/$tenantId/formazione'
  | '/t/$tenantId/nc'
  | '/t/$tenantId/documenti'
  | '/t/$tenantId/documenti/manuale'
  | '/t/$tenantId/verifiche';

/**
 * Pagina su cui agire per ogni voce, con le funzionalità (almeno una in lettura) che servono per
 * aprirla. Le voci senza pagina (planimetria F-226, allergeni, procedure) si verificano a mano.
 * `riesame_piano` ha un collegamento suo (pagina del riesame del piano, vedi `RigaVoce`).
 */
const COLLEGAMENTI: Partial<
  Record<
    VoceAutovalutazioneId,
    { to: Destinazione; funzionalita: Funzionalita | readonly Funzionalita[] }
  >
> = {
  piano_aggiornato: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  attivita_descritta: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  dati_impresa: { to: '/t/$tenantId/impostazioni/dati-legali', funzionalita: 'anagrafica' },
  diagrammi_flusso: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  analisi_pericoli: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  punti_critici: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  limiti_monitoraggi: {
    to: '/t/$tenantId/impostazioni/punti-controllo',
    funzionalita: 'config_registri',
  },
  controlli_registrati: { to: '/t/$tenantId/registri', funzionalita: 'registri' },
  registro_temperature: { to: '/t/$tenantId/registri', funzionalita: 'registri' },
  // Il piano (leggibile con `registri` in lettura), non «Pulizie da fare» che vuole la
  // scrittura: Consulente e Auditor finivano su un 403 (issue #186).
  piano_pulizia: { to: '/t/$tenantId/impostazioni/piano-pulizie', funzionalita: 'registri' },
  detergenti: { to: '/t/$tenantId/impostazioni/piano-pulizie', funzionalita: 'config_registri' },
  piano_infestanti: {
    to: '/t/$tenantId/impostazioni/infestanti',
    funzionalita: 'config_registri',
  },
  manutenzioni: { to: '/t/$tenantId/impostazioni/attrezzature', funzionalita: 'manutenzioni' },
  // Lettura come le attrezzature: manutenzioni o configurazione dei registri.
  strumenti_misura: {
    to: '/t/$tenantId/impostazioni/strumenti',
    funzionalita: ['manutenzioni', 'config_registri'],
  },
  // F-222: piano di campionamento ed esiti (piano o registri in lettura).
  analisi_microbiologiche: { to: '/t/$tenantId/analisi', funzionalita: ['piano', 'registri'] },
  fornitori: { to: '/t/$tenantId/impostazioni/fornitori', funzionalita: 'anagrafica' },
  rintracciabilita: { to: '/t/$tenantId/ddt', funzionalita: 'registri' },
  personale_formato: { to: '/t/$tenantId/formazione', funzionalita: 'formazione' },
  nc_registrate: { to: '/t/$tenantId/nc', funzionalita: 'nc' },
  azioni_correttive: { to: '/t/$tenantId/nc', funzionalita: 'nc' },
  manuale_coerente: { to: '/t/$tenantId/documenti/manuale', funzionalita: 'documenti' },
  verifica_periodica: { to: '/t/$tenantId/verifiche', funzionalita: 'piano' },
  documentazione_aggiornata: { to: '/t/$tenantId/documenti', funzionalita: 'documenti' },
};

/**
 * F-270: le voci divise per argomento, ogni argomento con la sua icona; dentro, le voci vanno per
 * stato (`STATI`) e, a parità di stato, nell'ordine della checklist.
 */
const GRUPPI = [
  {
    id: 'piano',
    Icona: ClipboardList,
    voci: {
      piano_aggiornato: ClipboardCheck,
      attivita_descritta: Store,
      dati_impresa: Building2,
      planimetria: Planimetria,
      diagrammi_flusso: Workflow,
      analisi_pericoli: ShieldAlert,
      punti_critici: Crosshair,
    },
  },
  {
    id: 'controlli',
    Icona: Thermometer,
    voci: {
      limiti_monitoraggi: Gauge,
      controlli_registrati: ClipboardCheck,
      registro_temperature: Thermometer,
      piano_pulizia: Sparkles,
      detergenti: SprayCan,
      piano_infestanti: Bug,
      manutenzioni: Wrench,
      strumenti_misura: Ruler,
    },
  },
  {
    id: 'acquisti',
    Icona: ShoppingBasket,
    voci: {
      fornitori: Handshake,
      rintracciabilita: Route,
      allergeni: Wheat,
      personale_formato: GraduationCap,
      procedure_conosciute: BookOpenCheck,
    },
  },
  {
    id: 'verifiche',
    Icona: FileCheck,
    voci: {
      nc_registrate: TriangleAlert,
      azioni_correttive: ListChecks,
      analisi_microbiologiche: Microscope,
      manuale_coerente: BookText,
      verifica_periodica: SearchCheck,
      riesame_piano: CalendarSync,
      documentazione_aggiornata: FolderOpen,
    },
  },
] as const satisfies readonly {
  id: string;
  Icona: LucideIcon;
  voci: Partial<Record<VoceAutovalutazioneId, LucideIcon>>;
}[];

const CLASSE_LINK =
  '-my-1 flex min-h-tocco min-w-tocco items-center justify-center gap-1 rounded-lg px-2 text-sm font-semibold text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accento md:min-h-controllo';

/** Date `YYYY-MM-DD` nei valori del motivo mostrate come gg/mm/aaaa. */
const valoriLeggibili = (v: VoceAutovalutazione['valori']) =>
  Object.fromEntries(
    Object.entries(v).map(([k, x]) => [
      k,
      typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? data(x) : x,
    ]),
  );

function RigaVoce({
  tenantId,
  voce,
  Icona,
  puoAprire,
}: {
  tenantId: string;
  voce: VoceAutovalutazione;
  Icona: LucideIcon;
  puoAprire: (f: Funzionalita | readonly Funzionalita[]) => boolean;
}) {
  const { t } = useTranslation('autovalutazione');
  const guardare = voce.stato === 'da_guardare';
  const titolo = t(`voci.${voce.id}`);
  const collegamento = COLLEGAMENTI[voce.id];
  return (
    <li
      data-voce={voce.id}
      data-stato={voce.stato}
      className="flex items-start gap-3 py-3 pr-2 pl-4"
    >
      <span
        aria-hidden="true"
        className={classi(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[0.625rem] [&>svg]:size-4',
          guardare
            ? 'bg-tono-attenzione-sfondo text-tono-attenzione'
            : 'bg-primario-tenue/60 text-neutro-600',
        )}
      >
        <Icona />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className={classi('md:text-sm', guardare ? 'font-bold' : 'font-medium')}>{titolo}</h3>
          {/* Chi ha già i dati è la maggioranza: lo dice il motivo, l'etichetta resta per chi ascolta. */}
          {voce.stato === 'dati_presenti' ? (
            <span className="sr-only">{t('stati.dati_presenti')}</span>
          ) : (
            <Badge tono={guardare ? 'attenzione' : 'neutro'}>{t(`stati.${voce.stato}`)}</Badge>
          )}
        </div>
        <p className={classi('text-sm', guardare ? 'text-neutro-700' : 'text-neutro-600')}>
          {t(`motivi.${voce.motivo}`, valoriLeggibili(voce.valori))}
        </p>
      </div>
      <div className="shrink-0 self-center">
        {collegamento && voce.stato !== 'non_visibile' && puoAprire(collegamento.funzionalita) ? (
          <Link
            to={collegamento.to}
            params={{ tenantId }}
            aria-label={t('vaiA', { voce: titolo })}
            className={CLASSE_LINK}
          >
            {t('vai')}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        ) : voce.id === 'riesame_piano' && voce.stato !== 'non_visibile' && puoAprire('piano') ? (
          // Un solo piano: la sua pagina del riesame (F-228); più piani: l'elenco dei piani.
          typeof voce.valori['pianoId'] === 'string' ? (
            <Link
              to="/t/$tenantId/piano/$pianoId/riesame"
              params={{ tenantId, pianoId: voce.valori['pianoId'] }}
              aria-label={t('vaiA', { voce: titolo })}
              className={CLASSE_LINK}
            >
              {t('vai')}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <Link
              to="/t/$tenantId/piano"
              params={{ tenantId }}
              aria-label={t('vaiA', { voce: titolo })}
              className={CLASSE_LINK}
            >
              {t('vai')}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          )
        ) : null}
      </div>
    </li>
  );
}

/**
 * Riepilogo in testa: quante voci per stato. Ogni riquadro è anche il filtro della pagina; quello
 * di ciò che è da guardare è il più grande, perché è da lì che si comincia.
 */
function Riepilogo({
  voci,
  scelto,
  onScegli,
}: {
  voci: readonly VoceAutovalutazione[];
  scelto: StatoVoceAutovalutazione | undefined;
  onScegli: (stato: StatoVoceAutovalutazione | undefined) => void;
}) {
  const { t } = useTranslation('autovalutazione');
  const stati = STATI.map((s) => ({ s, n: voci.filter((v) => v.stato === s).length })).filter(
    ({ s, n }) => s === 'da_guardare' || n > 0,
  );
  return (
    <div
      role="group"
      aria-label={t('riepilogoEtichetta')}
      className="grid grid-cols-2 gap-2 md:flex md:gap-4"
    >
      {stati.map(({ s, n }, i) => {
        const { colore, Icona } = ASPETTO[s];
        const primo = i === 0;
        return (
          <button
            key={s}
            type="button"
            aria-pressed={scelto === s}
            aria-label={t(`riepilogo.${s}`, { count: n })}
            onClick={() => {
              onScegli(scelto === s ? undefined : s);
            }}
            className={classi(
              'scheda-viva relative isolate flex min-h-24 flex-col items-start rounded-lg bg-superficie p-3 text-left shadow-scheda focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:flex-1 md:p-4',
              primo && 'md:flex-[1.7]',
              primo && stati.length % 2 === 1 && 'max-md:col-span-2',
              scelto === s && 'outline-2 outline-accento',
            )}
          >
            <IconaSfondo
              colore={colore}
              className={classi(
                'top-1/2 right-3 -translate-y-1/2 md:right-4',
                primo ? 'size-16 md:size-20' : 'size-11 md:size-16',
              )}
            >
              <Icona />
            </IconaSfondo>
            <span className="text-2xl font-[750] tracking-[-0.03em] text-neutro-900 tabular-nums md:text-indicatore">
              {n}
            </span>
            <span className="max-w-[70%] text-sm font-semibold text-neutro-700">
              {t(`stati.${s}`)}
            </span>
            {primo ? (
              <span className="mt-0.5 max-w-[75%] text-xs leading-[1.125rem] text-neutro-600">
                {t(n > 0 ? 'cominciaDaQui' : 'nienteDaGuardare')}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function VistaPreparazione({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('autovalutazione');
  const navigate = rotta.useNavigate();
  const contesto = useQuery(queryContesto(tenantId));
  const vista = useQuery(queryPreparazioneControllo(tenantId, sedeId));
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const scelto = STATI.find((s) => s === filtri.stato);
  const v = vista.data;
  const permessi = contesto.data?.permessi;
  const puoAprire = (f: Funzionalita | readonly Funzionalita[]) =>
    (typeof f === 'string' ? [f] : f).some(
      (x) => (permessi?.[x].livello ?? 'nessuno') !== 'nessuno',
    );
  if (vista.error) return <AvvisoErrore errore={vista.error} />;
  if (!v) return <AttesaElenco />;

  const gruppi = GRUPPI.map((g) => {
    const icone = g.voci as Partial<Record<VoceAutovalutazioneId, LucideIcon>>;
    const tutte = v.voci.filter((x) => x.id in icone);
    return {
      ...g,
      icone,
      conteggi: STATI.map((s) => ({ s, n: tutte.filter((x) => x.stato === s).length })),
      righe: STATI.filter((s) => !scelto || s === scelto).flatMap((s) =>
        tutte.filter((x) => x.stato === s),
      ),
    };
  }).filter((g) => g.righe.length > 0);
  const meta = Math.ceil(gruppi.length / 2);

  return (
    <>
      <Riepilogo
        voci={v.voci}
        scelto={scelto}
        onScegli={(stato) => {
          filtri.cambia({ stato: stato ?? '' });
        }}
      />
      {/* Due colonne da 1280 px, una sotto l'altra prima: si leggono nello stesso ordine. */}
      <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
        {[gruppi.slice(0, meta), gruppi.slice(meta)].map((colonna) =>
          colonna[0] ? (
            <div key={colonna[0].id} className="flex min-w-0 flex-col gap-4">
              {colonna.map((g) => {
                const daFare = g.conteggi.filter(
                  ({ s, n }) => n > 0 && (s === 'da_guardare' || s === 'a_mano'),
                );
                return (
                  <Scheda key={g.id} spaziatura="nessuno" className="gap-0">
                    <div className="relative isolate flex min-h-20 flex-col justify-center rounded-t-lg border-b border-bordo py-3 pr-24 pl-4">
                      <IconaSfondo
                        colore={
                          g.id === 'controlli' || g.id === 'verifiche' ? 'azzurro' : 'acciaio'
                        }
                        className="top-1/2 right-5 size-13 -translate-y-1/2"
                      >
                        <g.Icona />
                      </IconaSfondo>
                      <h2 className="text-titolo-sezione">{t(`gruppi.${g.id}`)}</h2>
                      <p className="text-sm text-neutro-600">
                        {daFare.length > 0
                          ? daFare.map(({ s, n }) => t(`riepilogo.${s}`, { count: n })).join(' · ')
                          : t('gruppoSenzaRilievi')}
                      </p>
                    </div>
                    <ElencoRighe aria-label={t(`gruppi.${g.id}`)}>
                      {g.righe.map((x) => (
                        <RigaVoce
                          key={x.id}
                          tenantId={tenantId}
                          voce={x}
                          Icona={g.icone[x.id] ?? g.Icona}
                          puoAprire={puoAprire}
                        />
                      ))}
                    </ElencoRighe>
                  </Scheda>
                );
              })}
            </div>
          ) : null,
        )}
      </div>
      <p className="text-sm text-neutro-600">
        {t('periodo', { dal: data(v.dal), al: data(v.al) })}
      </p>
    </>
  );
}

/**
 * F-229: preparazione al controllo della sede corrente (autovalutazione dai dati). F-270: prima il
 * riepilogo, che dice da dove cominciare e filtra le voci, poi gli argomenti su due colonne; la
 * modalità ispezione si apre dalla sua scheda sopra la pagina.
 */
export function PaginaPreparazioneControllo() {
  const { t } = useTranslation('autovalutazione');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      <p className="-mt-2 max-w-4xl text-sm text-neutro-600">{t('nota')}</p>
      {sede ? (
        <VistaPreparazione key={sede.id} tenantId={tenantId} sedeId={sede.id} />
      ) : caricate ? (
        <p>{t('scegliSede')}</p>
      ) : null}
    </ContenitorePagina>
  );
}
