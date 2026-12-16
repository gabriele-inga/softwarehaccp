import type { Dashboard, PeriodoDashboard, Scadenza } from '@haccp/shared';
import { classi, IconaSfondo, IndicatoreStato, Scheletro, type ColoreRiquadro } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import {
  Calendar,
  ClipboardCheck,
  Thermometer,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/** Collegamento che copre la card (tutta cliccabile, un solo nome accessibile). */
export const classeCollegamentoCard =
  'absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';

/**
 * Indicatore (linee guida §7.3): etichetta, numero grande a cifre allineate, al massimo una barra
 * di avanzamento e una riga di dettaglio; l'icona è grande, in trasparenza sullo sfondo con la sua
 * luce (F-270). La card porta alla pagina relativa. Finché i numeri non arrivano, al loro posto ci sono le sagome. F-270: usata
 * anche dal cruscotto di produzione.
 */
export function Indicatore({
  titolo,
  Icona,
  colore,
  valore,
  accanto,
  barra,
  dettaglio,
  collegamento,
  inAttesa,
}: {
  titolo: string;
  Icona: LucideIcon;
  colore: ColoreRiquadro;
  valore: ReactNode;
  /** Testo piccolo accanto al numero («su 16»). */
  accanto?: ReactNode;
  /** Percentuale 0–100 della barra di avanzamento; senza, niente barra. */
  barra?: number | undefined;
  dettaglio: ReactNode;
  collegamento: ReactNode;
  inAttesa: boolean;
}) {
  return (
    <li className="scheda-viva relative isolate flex min-h-28 min-w-0 flex-col rounded-lg bg-superficie p-3 shadow-scheda md:p-4">
      {/* Telefono: accanto al numero, così il dettaglio sotto resta libero. */}
      <IconaSfondo
        colore={colore}
        className="top-8 right-2.5 size-11 md:top-1/2 md:right-4 md:size-20 md:-translate-y-1/2"
      >
        <Icona />
      </IconaSfondo>
      <h3 className="text-xs leading-4 font-semibold text-neutro-700 md:text-sm md:leading-[1.125rem]">
        {titolo}
      </h3>
      {inAttesa ? (
        <>
          <Scheletro className="mt-3 h-7 w-20 md:h-[2.125rem]" />
          <Scheletro className="mt-2.5 h-3.5 w-28 max-w-full" />
        </>
      ) : (
        <>
          <p className="mt-2 text-2xl font-[750] tracking-[-0.03em] text-neutro-900 tabular-nums md:mt-2.5 md:text-indicatore">
            {valore}
            {accanto ? (
              <span className="ml-1.5 text-sm font-semibold tracking-normal text-neutro-500 md:text-[1.0625rem]">
                {accanto}
              </span>
            ) : null}
          </p>
          {barra !== undefined ? (
            <span
              aria-hidden="true"
              className="mt-2.5 block h-1.5 overflow-hidden md:mr-22 rounded-full bg-primario/15"
            >
              <span
                className="block h-full rounded-full bg-linear-to-r from-dato-alto to-dato-basso transition-[width] duration-200 ease-uscita motion-reduce:transition-none"
                style={{ width: `${String(Math.max(0, Math.min(100, barra)))}%` }}
              />
            </span>
          ) : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs md:pr-22 leading-[1.125rem] text-neutro-600">
            {dettaglio}
          </div>
        </>
      )}
      {collegamento}
    </li>
  );
}

/**
 * F-262: i quattro indicatori del cruscotto (controlli eseguiti sul previsto, non conformità
 * aperte per gravità, valori fuori limite, scadenze), dal periodo scelto. Senza punti di controllo
 * o senza controlli previsti dicono che cosa manca in piccolo, non a caratteri enormi (M-10).
 */
export function Indicatori({
  tenantId,
  periodo,
  dati,
  scadenze,
  inAttesa,
  inAggiornamento,
}: {
  tenantId: string;
  periodo: PeriodoDashboard;
  dati: Dashboard | undefined;
  /** Elenco delle scadenze, se chi guarda può leggerlo ed è già arrivato. */
  scadenze: readonly Scadenza[] | undefined;
  /** Primo caricamento: sagome al posto dei numeri. */
  inAttesa: boolean;
  /** Cambio di periodo: restano i numeri di prima, attenuati, finché arrivano i nuovi. */
  inAggiornamento: boolean;
}) {
  const { t } = useTranslation('dashboard');
  const idTitolo = useId();
  const d = dati;
  const ncTotale = d?.ncAperte.reduce((n, g) => n + g.n, 0) ?? 0;
  const scadute = scadenze?.filter((s) => s.stato === 'scaduto').length;
  // Senza permesso sulle scadenze il quarto indicatore non c'è: le card si dividono la riga.
  const conScadenze = inAttesa || (d !== undefined && d.inScadenza !== null);

  return (
    <section aria-labelledby={idTitolo}>
      <h2 id={idTitolo} className="sr-only">
        {t('indicatori')}
      </h2>
      <ul
        aria-busy={inAttesa || inAggiornamento}
        className={classi(
          'grid grid-cols-2 gap-2 transition-opacity duration-200 ease-uscita md:gap-4',
          conScadenze ? 'xl:grid-cols-4' : 'xl:grid-cols-3',
          inAggiornamento && 'opacity-60',
        )}
      >
        <Indicatore
          titolo={t('eseguiti')}
          Icona={ClipboardCheck}
          colore="azzurro"
          inAttesa={inAttesa}
          valore={d?.eseguiti}
          accanto={d ? t('suAttesi', { attesi: d.attesi }) : null}
          barra={d && d.attesi > 0 ? (d.eseguiti * 100) / d.attesi : 0}
          dettaglio={
            d ? (
              d.attesi === 0 ? (
                <span>{t(`nessunControllo.${periodo}`)}</span>
              ) : (
                <>
                  {d.indice !== null ? (
                    <span>{t('entroFinestra', { valore: d.indice })}</span>
                  ) : null}
                  {d.tardivi > 0 ? <span>{t('tardivi', { count: d.tardivi })}</span> : null}
                  {d.mancati > 0 ? (
                    <IndicatoreStato stato="critico" className="px-2 text-xs">
                      {t('mancati', { count: d.mancati })}
                    </IndicatoreStato>
                  ) : null}
                </>
              )
            ) : null
          }
          collegamento={
            <Link
              to="/t/$tenantId/registri"
              params={{ tenantId }}
              aria-label={t('apriEseguiti')}
              className={classeCollegamentoCard}
            />
          }
        />
        <Indicatore
          titolo={t('ncAperte')}
          Icona={TriangleAlert}
          colore="rosso"
          inAttesa={inAttesa}
          valore={ncTotale}
          dettaglio={
            d && d.ncAperte.length > 0 ? (
              <span>
                {d.ncAperte
                  .map((g) => `${String(g.n)} ${g.gravita?.nome ?? t('senzaGravita')}`)
                  .join(' · ')}
              </span>
            ) : (
              <span>{t('ncNessuna')}</span>
            )
          }
          collegamento={
            <Link
              to="/t/$tenantId/nc"
              params={{ tenantId }}
              aria-label={t('apriNc')}
              className={classeCollegamentoCard}
            />
          }
        />
        <Indicatore
          titolo={t('fuoriLimite')}
          Icona={Thermometer}
          colore="ambra"
          inAttesa={inAttesa}
          valore={d?.fuoriLimite}
          dettaglio={<span>{t(`nelPeriodo.${periodo}`)}</span>}
          collegamento={
            <Link
              to="/t/$tenantId/registri"
              params={{ tenantId }}
              search={{ esito: 'non_conforme' }}
              aria-label={t('apriFuoriLimite')}
              className={classeCollegamentoCard}
            />
          }
        />
        {conScadenze ? (
          <Indicatore
            titolo={t('scadenze')}
            Icona={Calendar}
            colore="acciaio"
            inAttesa={inAttesa}
            valore={d?.inScadenza}
            dettaglio={
              d?.inScadenza === 0 ? (
                <span>{t('scadenzeNessuna')}</span>
              ) : scadute === undefined ? null : scadute > 0 ? (
                <IndicatoreStato stato="critico" className="px-2 text-xs">
                  {t('giaScadute', { count: scadute })}
                </IndicatoreStato>
              ) : (
                <span>{t('nessunaScaduta')}</span>
              )
            }
            collegamento={
              <Link
                to="/t/$tenantId/documenti"
                params={{ tenantId }}
                aria-label={t('apriScadenze')}
                className={classeCollegamentoCard}
              />
            }
          />
        ) : null}
      </ul>
    </section>
  );
}
