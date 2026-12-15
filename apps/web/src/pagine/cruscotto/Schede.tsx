import type { NonConformita, Oggi, Scadenza } from '@haccp/shared';
import {
  Badge,
  classi,
  classiRigaElenco,
  ElencoRighe,
  IndicatoreStato,
  RiquadroIcona,
  Scheletro,
} from '@haccp/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  FileText,
  FlaskConical,
  Gauge,
  GraduationCap,
  ShieldCheck,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { useDesktop } from '../../componenti/useDesktop.js';
import {
  IllustrazioneCalendario,
  IllustrazioneControlli,
  IllustrazionePiano,
} from '../../componenti/illustrazioni/index.js';
import { dataIt } from '../documenti/comune.js';
import { dataOraNc } from '../nc/comune.js';
import { IndicatoreGravita } from '../nc/PaginaGravita.js';

/** Righe mostrate in ogni scheda: il resto si apre dal collegamento in alto. */
const RIGHE = 5;

const classeCollegamento =
  'inline-flex min-h-tocco min-w-tocco shrink-0 items-center justify-end rounded-md text-sm font-semibold whitespace-nowrap text-accento hover:text-accento-scuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8';

const ora = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/**
 * Scheda di contenuto del cruscotto (linee guida §7.3): intestazione con icona, titolo e
 * collegamento a destra, poi le righe. Con `inAttesa` mostra tre sagome di riga.
 */
function SchedaElenco({
  titolo,
  Icona,
  conteggio,
  collegamento,
  errore,
  inAttesa,
  className,
  children,
}: {
  titolo: string;
  Icona: LucideIcon;
  /** Quante voci ci sono in tutto, accanto al titolo. */
  conteggio?: number | undefined;
  collegamento?: ReactNode;
  errore?: unknown;
  inAttesa: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('comune');
  const idTitolo = useId();
  return (
    <section
      aria-labelledby={idTitolo}
      aria-busy={inAttesa}
      className={classi(
        'flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda',
        className,
      )}
    >
      <header className="flex min-h-13 items-center gap-2.5 border-b border-primario/10 px-4 py-1">
        <Icona aria-hidden="true" className="size-[1.125rem] shrink-0 text-accento" />
        <h2 id={idTitolo} className="min-w-0 text-titolo-scheda">
          {titolo}
        </h2>
        {conteggio !== undefined && conteggio > 0 ? <Badge>{conteggio}</Badge> : null}
        <span className="flex-1" />
        {collegamento}
      </header>
      {errore ? <AvvisoErrore errore={errore} className="m-4" /> : null}
      {inAttesa ? (
        <div className="flex flex-col gap-4 p-4">
          <span className="sr-only">{t('caricamento')}</span>
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex items-center gap-3">
              <Scheletro className="size-8 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Scheletro className="h-3.5 w-2/3" />
                <Scheletro className="h-3 w-1/3" />
              </span>
            </span>
          ))}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Stato vuoto di una scheda: piccola illustrazione e una frase che dice che cosa comparirà. */
function Vuoto({ illustrazione, children }: { illustrazione: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center gap-3 p-4">
      {illustrazione}
      <p className="text-sm text-neutro-600">{children}</p>
    </div>
  );
}

/** Riga finale «Ci sono altre N…»: il resto dell'elenco sta nella pagina del collegamento. */
function Altre({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-primario/10 px-4 py-2.5 text-sm text-neutro-600">{children}</p>
  );
}

const ICONE_SCADENZA: Record<Scadenza['tipo'], LucideIcon> = {
  documento: FileText,
  manutenzione: Wrench,
  formazione: GraduationCap,
  strumento: Gauge,
  riesame: ShieldCheck,
  analisi: FlaskConical,
};

/** Collegamento alla pagina della scadenza secondo il tipo (come in Documenti). */
function CollegamentoScadenza({
  tenantId,
  scadenza: s,
  children,
}: {
  tenantId: string;
  scadenza: Scadenza;
  children: ReactNode;
}) {
  const className = classi(classiRigaElenco, 'justify-start');
  if (s.tipo === 'manutenzione' && s.attrezzaturaId && s.sedeId)
    return (
      <Link
        to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
        params={{ tenantId, sedeId: s.sedeId, attrezzaturaId: s.attrezzaturaId }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'strumento' && s.sedeId)
    return (
      <Link
        to="/t/$tenantId/strumenti/$sedeId/$strumentoId"
        params={{ tenantId, sedeId: s.sedeId, strumentoId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'analisi' && s.sedeId)
    return (
      <Link
        to="/t/$tenantId/analisi/$sedeId/$voceId"
        params={{ tenantId, sedeId: s.sedeId, voceId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'riesame')
    return (
      <Link
        to="/t/$tenantId/piano/$pianoId/riesame"
        params={{ tenantId, pianoId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  if (s.tipo === 'formazione')
    return (
      <Link to="/t/$tenantId/formazione" params={{ tenantId }} className={className}>
        {children}
      </Link>
    );
  if (s.tipo === 'documento')
    return (
      <Link
        to="/t/$tenantId/documenti/$documentoId"
        params={{ tenantId, documentoId: s.id }}
        className={className}
      >
        {children}
      </Link>
    );
  // Tipo senza una pagina propria da qui: l'elenco completo è in Documenti.
  return (
    <Link to="/t/$tenantId/documenti" params={{ tenantId }} className={className}>
      {children}
    </Link>
  );
}

/**
 * F-262: «In scadenza». Le scadenze unificate (documenti, manutenzioni, attestati, strumenti,
 * riesami, analisi) dalla più vicina, con il riquadro dell'icona del tipo e la data in etichetta
 * di stato: rosso con ✕ se già passata, giallo con ! se in arrivo.
 */
export function InScadenza({
  tenantId,
  scadenze,
  className,
}: {
  tenantId: string;
  scadenze: UseQueryResult<{ scadenze: Scadenza[] }>;
  className?: string;
}) {
  const { t } = useTranslation('dashboard');
  const tutte = scadenze.data?.scadenze ?? [];
  return (
    <SchedaElenco
      titolo={t('inScadenza.titolo')}
      Icona={Calendar}
      conteggio={tutte.length}
      inAttesa={scadenze.isPending}
      errore={scadenze.error}
      {...(className ? { className } : {})}
      collegamento={
        <Link
          to="/t/$tenantId/documenti"
          params={{ tenantId }}
          aria-label={t('inScadenza.vediTutteNome')}
          className={classeCollegamento}
        >
          {t('inScadenza.vediTutte')}
        </Link>
      }
    >
      {scadenze.data && tutte.length === 0 ? (
        <Vuoto illustrazione={<IllustrazioneCalendario className="w-20" />}>
          {t('inScadenza.nessuna')}
        </Vuoto>
      ) : null}
      {tutte.length > 0 ? (
        <ElencoRighe className="divide-primario/10">
          {tutte.slice(0, RIGHE).map((s) => {
            const Icona = ICONE_SCADENZA[s.tipo];
            return (
              <li key={`${s.tipo}-${s.id}`}>
                <CollegamentoScadenza tenantId={tenantId} scadenza={s}>
                  <RiquadroIcona colore="ambra" dimensione="piccolo">
                    <Icona />
                  </RiquadroIcona>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold">{s.titolo}</span>
                    <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <span className="text-xs text-neutro-600">
                        {t(`inScadenza.tipi.${s.tipo}`)}
                      </span>
                      {s.stato === 'scaduto' ? (
                        <IndicatoreStato stato="critico" className="px-2 text-xs">
                          {t('inScadenza.scaduto', { data: dataIt(s.scadenza) })}
                        </IndicatoreStato>
                      ) : (
                        <IndicatoreStato stato="attenzione" className="px-2 text-xs">
                          {t('inScadenza.scade', { data: dataIt(s.scadenza) })}
                        </IndicatoreStato>
                      )}
                    </span>
                  </span>
                </CollegamentoScadenza>
              </li>
            );
          })}
        </ElencoRighe>
      ) : null}
      {tutte.length > RIGHE ? (
        <Altre>{t('inScadenza.altre', { count: tutte.length - RIGHE })}</Altre>
      ) : null}
    </SchedaElenco>
  );
}

/**
 * F-262: «Da fare oggi». I prossimi controlli della sede (prima quelli con la finestra aperta),
 * ognuno apre la sua compilazione; il resto si vede nei controlli di oggi.
 */
export function DaFareOggi({
  tenantId,
  oggi,
  className,
}: {
  tenantId: string;
  oggi: UseQueryResult<Oggi>;
  className?: string;
}) {
  const { t } = useTranslation('dashboard');
  const { t: tOggi } = useTranslation('oggi');
  const desktop = useDesktop();
  const daFare = [...(oggi.data?.daFare ?? [])].sort(
    (a, b) =>
      Number(b.inCorso) - Number(a.inCorso) || a.finestraInizio.localeCompare(b.finestraInizio),
  );
  return (
    <SchedaElenco
      titolo={t('daFareOggi.titolo')}
      Icona={ClipboardList}
      conteggio={daFare.length}
      inAttesa={oggi.isPending}
      errore={oggi.error}
      {...(className ? { className } : {})}
      collegamento={
        // Su telefono il collegamento è corto («Tutti»), come gli altri delle schede.
        <Link
          to="/t/$tenantId/oggi"
          params={{ tenantId }}
          aria-label={desktop ? undefined : t('daFareOggi.tuttiNome')}
          className={classeCollegamento}
        >
          {desktop ? t('daFareOggi.apri') : t('daFareOggi.tutti')}
        </Link>
      }
    >
      {oggi.data && daFare.length === 0 ? (
        <Vuoto illustrazione={<IllustrazioneControlli className="w-20" />}>
          {oggi.data.fatti.length + oggi.data.mancati.length + oggi.data.aEvento.length === 0
            ? tOggi('nessunaConfigurazione')
            : t('daFareOggi.nessuno')}
        </Vuoto>
      ) : null}
      {daFare.length > 0 ? (
        <ElencoRighe className="divide-primario/10">
          {daFare.slice(0, RIGHE).map((c) => (
            <li key={c.controlloId}>
              <Link
                to="/t/$tenantId/compila/$puntoId"
                params={{ tenantId, puntoId: c.puntoId }}
                search={{}}
                className={classi(classiRigaElenco, 'flex-wrap gap-y-1')}
              >
                <span className="flex min-w-0 flex-1 basis-32 flex-col">
                  <span className="truncate text-sm font-semibold">{c.nome}</span>
                  {c.locale ? <span className="text-xs text-neutro-600">{c.locale}</span> : null}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-sm">
                  <span className="text-neutro-600 tabular-nums">
                    {tOggi('finestra', {
                      inizio: ora(c.finestraInizio),
                      fine: ora(c.finestraFine),
                    })}
                  </span>
                  <IndicatoreStato stato="attenzione">
                    {c.inCorso ? tOggi('oraDaFare') : tOggi('piuTardi')}
                  </IndicatoreStato>
                </span>
              </Link>
            </li>
          ))}
        </ElencoRighe>
      ) : null}
      {daFare.length > RIGHE ? (
        <Altre>{t('daFareOggi.altri', { count: daFare.length - RIGHE })}</Altre>
      ) : null}
    </SchedaElenco>
  );
}

/** F-262: «Non conformità da gestire». Le più recenti tra quelle non chiuse, con la gravità. */
export function NcDaGestire({
  tenantId,
  nc,
  className,
}: {
  tenantId: string;
  nc: UseQueryResult<{ nc: NonConformita[] }>;
  className?: string;
}) {
  const { t } = useTranslation('dashboard');
  const { t: tNc } = useTranslation('nc');
  const tutte = nc.data?.nc ?? [];
  return (
    <SchedaElenco
      titolo={t('ncDaGestire.titolo')}
      Icona={TriangleAlert}
      conteggio={tutte.length}
      inAttesa={nc.isPending}
      errore={nc.error}
      {...(className ? { className } : {})}
      collegamento={
        <Link
          to="/t/$tenantId/nc"
          params={{ tenantId }}
          aria-label={t('ncDaGestire.vediTutteNome')}
          className={classeCollegamento}
        >
          {t('ncDaGestire.vediTutte')}
        </Link>
      }
    >
      {nc.data && tutte.length === 0 ? (
        <p className="p-4 text-sm text-neutro-600">{tNc('nessunaAttiva')}</p>
      ) : null}
      {tutte.length > 0 ? (
        <ElencoRighe className="divide-primario/10">
          {tutte.slice(0, RIGHE).map((n) => (
            <li key={n.id}>
              <Link
                to="/t/$tenantId/nc/$ncId"
                params={{ tenantId, ncId: n.id }}
                className={classi(classiRigaElenco, 'flex-wrap gap-y-1')}
              >
                <span className="flex min-w-0 flex-1 basis-56 flex-col">
                  <span className="truncate text-sm font-semibold">{n.titolo}</span>
                  <span className="text-xs text-neutro-600">
                    {n.codice}
                    {' · '}
                    {dataOraNc(n.rilevataIl)}
                    {n.origine === 'automatica' ? ` · ${tNc('automatica')}` : ''}
                  </span>
                </span>
                {n.gravita ? (
                  <IndicatoreGravita gravita={n.gravita} />
                ) : (
                  <Badge>{t('ncDaGestire.senzaGravita')}</Badge>
                )}
              </Link>
            </li>
          ))}
        </ElencoRighe>
      ) : null}
      {tutte.length > RIGHE ? (
        <Altre>{t('ncDaGestire.altre', { count: tutte.length - RIGHE })}</Altre>
      ) : null}
    </SchedaElenco>
  );
}

/**
 * F-229 nel nuovo cruscotto: la preparazione al controllo della sede, come card con la sua
 * illustrazione. Tutta la card è il collegamento.
 */
export function PreparazioneControllo({
  tenantId,
  className,
}: {
  tenantId: string;
  className?: string;
}) {
  const { t } = useTranslation('dashboard');
  const { t: tAuto } = useTranslation('autovalutazione');
  return (
    <Link
      to="/t/$tenantId/preparazione-controllo"
      params={{ tenantId }}
      className={classi(
        'scheda-viva flex min-h-tocco min-w-0 items-center gap-3 rounded-lg bg-superficie p-3 shadow-scheda focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:gap-4 md:p-4',
        className,
      )}
    >
      <IllustrazionePiano className="w-20 md:w-24" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-titolo-scheda">{tAuto('apri')}</span>
        <span className="text-sm text-neutro-600">{tAuto('apriDescrizione')}</span>
        <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-accento">
          {t('preparazione')}
          <ArrowRight aria-hidden="true" className="size-4" />
        </span>
      </span>
    </Link>
  );
}
