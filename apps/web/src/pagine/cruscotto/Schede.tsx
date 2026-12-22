import type { NonConformita, Oggi, Scadenza } from '@haccp/shared';
import { Badge, classi, classiRigaElenco, ElencoRighe, IndicatoreStato } from '@haccp/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Calendar, ClipboardList, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RigaScadenza } from '../../componenti/RigaScadenza.js';
import {
  classeCollegamentoScheda as classeCollegamento,
  SchedaElenco,
  VuotoElenco as Vuoto,
} from '../../componenti/SchedaElenco.js';
import { useDesktop } from '../../componenti/useDesktop.js';
import {
  IllustrazioneCalendario,
  IllustrazioneControlli,
  IllustrazionePiano,
} from '../../componenti/illustrazioni/index.js';
import { dataOraNc } from '../nc/comune.js';
import { IndicatoreGravita } from '../nc/PaginaGravita.js';
import { SenzaControlli, senzaControlli } from './SenzaControlli.js';

/** Righe mostrate in ogni scheda: il resto si apre dal collegamento in alto. */
const RIGHE = 5;

const ora = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** Riga finale «Ci sono altre N…»: il resto dell'elenco sta nella pagina del collegamento. */
function Altre({ children }: { children: ReactNode }) {
  return (
    <p className="border-t border-primario/10 px-4 py-2.5 text-sm text-neutro-600">{children}</p>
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
          {tutte.slice(0, RIGHE).map((s) => (
            <li key={`${s.tipo}-${s.id}`}>
              <RigaScadenza tenantId={tenantId} scadenza={s} />
            </li>
          ))}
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
  sedeId,
  oggi,
  className,
}: {
  tenantId: string;
  sedeId: string;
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
      giro="da-fare"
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
      {senzaControlli(oggi.data) ? (
        <div className="p-4">
          <SenzaControlli tenantId={tenantId} sedeId={sedeId} compatto />
        </div>
      ) : oggi.data && daFare.length === 0 ? (
        <Vuoto illustrazione={<IllustrazioneControlli className="w-20" />}>
          {t('daFareOggi.nessuno')}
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
