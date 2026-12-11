import { PERIODI_DASHBOARD, type PeriodoDashboard } from '@haccp/shared';
import {
  classi,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDashboard } from '../api/dashboard.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { SezioneAndamento } from './Andamento.js';
import { TutteLeSedi } from './TutteLeSedi.js';

const classeRiquadro =
  'flex h-full flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda group-hover:bg-superficie-tenue';

function Riquadro({
  titolo,
  children,
  collegamento,
}: {
  titolo: string;
  children: ReactNode;
  collegamento: ReactNode;
}) {
  return (
    <li className="group relative">
      <div className={classeRiquadro}>
        <h2 className="text-sm font-semibold text-neutro-600">{titolo}</h2>
        {children}
      </div>
      {collegamento}
    </li>
  );
}

/** Collegamento che copre il riquadro (tutto cliccabile, un solo nome accessibile). */
const copri =
  'absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';

/**
 * F-072: cruscotto del responsabile/amministratore (docs/07 W-03) sulla sede corrente: controlli
 * eseguiti e mancati, fuori limite, NC aperte per gravità, scadenze, configurazione incompleta.
 */
export function PaginaDashboard({
  tenantId,
  sedeId,
  sedeNome,
  registra,
}: {
  tenantId: string;
  sedeId: string;
  sedeNome: string;
  /** Chi registra i controlli ha anche il collegamento ai controlli di oggi. */
  registra: boolean;
}) {
  const { t } = useTranslation('dashboard');
  const { t: tAuto } = useTranslation('autovalutazione');
  const [periodo, setPeriodo] = useState<PeriodoDashboard>('oggi');
  const dati = useQuery(queryDashboard(tenantId, sedeId, periodo));
  const { sedi } = useSedeCorrente(tenantId);
  const d = dati.data;
  const ncTotale = d?.ncAperte.reduce((n, g) => n + g.n, 0) ?? 0;

  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sedeNome}
        azioni={
          <div role="group" aria-label={t('periodo')} className="flex gap-1">
            {PERIODI_DASHBOARD.map((p) => (
              <Pulsante
                key={p}
                variante={periodo === p ? 'primario' : 'secondario'}
                aria-pressed={periodo === p}
                onClick={() => {
                  setPeriodo(p);
                }}
              >
                {t(`periodi.${p}`)}
              </Pulsante>
            ))}
          </div>
        }
      />
      {registra ? (
        <Link
          to="/t/$tenantId/oggi"
          params={{ tenantId }}
          className="flex min-h-tocco items-center justify-between rounded-lg bg-superficie px-4 font-medium shadow-scheda hover:bg-superficie-tenue focus-visible:outline-2 focus-visible:outline-accento"
        >
          {t('controlliOggi')}
          <ChevronRight aria-hidden="true" className="size-5 text-neutro-600" />
        </Link>
      ) : null}
      {/* F-229: preparazione al controllo della sede (autovalutazione dai dati). */}
      <Link
        to="/t/$tenantId/preparazione-controllo"
        params={{ tenantId }}
        className="flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-superficie px-4 py-2 shadow-scheda hover:bg-superficie-tenue focus-visible:outline-2 focus-visible:outline-accento"
      >
        <span className="flex flex-col">
          <span className="font-medium">{tAuto('apri')}</span>
          <span className="text-sm text-neutro-600">{tAuto('apriDescrizione')}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
      </Link>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {d ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <li className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda sm:col-span-2 lg:col-span-3">
            <h2 className="text-sm font-semibold text-neutro-600">{t('indice')}</h2>
            <p className="text-3xl font-bold tabular-nums">
              {d.indice === null ? t('nessunControllo') : t('percentuale', { valore: d.indice })}
            </p>
            <p className="text-sm text-neutro-600">
              {t('spiegazioneIndice', { inFinestra: d.inFinestra, attesi: d.attesi })}
              {d.tardivi > 0 ? ` ${t('tardivi', { count: d.tardivi })}` : ''}
            </p>
          </li>
          <Riquadro
            titolo={t('eseguiti')}
            collegamento={
              <Link
                to="/t/$tenantId/registri"
                params={{ tenantId }}
                aria-label={t('apriEseguiti')}
                className={copri}
              />
            }
          >
            <IndicatoreStato stato="ok" className="self-start text-lg">
              {t('suAttesi', { eseguiti: d.eseguiti, attesi: d.attesi })}
            </IndicatoreStato>
          </Riquadro>
          <Riquadro
            titolo={t('mancati')}
            collegamento={
              registra ? (
                <Link
                  to="/t/$tenantId/oggi"
                  params={{ tenantId }}
                  aria-label={t('apriMancati')}
                  className={copri}
                />
              ) : null
            }
          >
            <IndicatoreStato
              stato={d.mancati > 0 ? 'critico' : 'ok'}
              className="self-start text-lg"
            >
              {String(d.mancati)}
            </IndicatoreStato>
          </Riquadro>
          <Riquadro
            titolo={t('fuoriLimite')}
            collegamento={
              <Link
                to="/t/$tenantId/registri"
                params={{ tenantId }}
                search={{ esito: 'non_conforme' }}
                aria-label={t('apriFuoriLimite')}
                className={copri}
              />
            }
          >
            <IndicatoreStato
              stato={d.fuoriLimite > 0 ? 'critico' : 'ok'}
              className="self-start text-lg"
            >
              {String(d.fuoriLimite)}
            </IndicatoreStato>
          </Riquadro>
          <Riquadro
            titolo={t('ncAperte')}
            collegamento={
              <Link
                to="/t/$tenantId/nc"
                params={{ tenantId }}
                aria-label={t('apriNc')}
                className={copri}
              />
            }
          >
            <IndicatoreStato stato={ncTotale > 0 ? 'critico' : 'ok'} className="self-start text-lg">
              {String(ncTotale)}
            </IndicatoreStato>
            {d.ncAperte.length > 0 ? (
              <span className="text-sm text-neutro-600">
                {d.ncAperte
                  .map((g) => `${String(g.n)} ${g.gravita?.nome ?? t('senzaGravita')}`)
                  .join(' · ')}
              </span>
            ) : null}
          </Riquadro>
          {d.inScadenza !== null ? (
            <Riquadro
              titolo={t('inScadenza')}
              collegamento={
                <Link
                  to="/t/$tenantId/documenti"
                  params={{ tenantId }}
                  aria-label={t('apriScadenze')}
                  className={copri}
                />
              }
            >
              <IndicatoreStato
                stato={d.inScadenza > 0 ? 'attenzione' : 'ok'}
                className="self-start text-lg"
              >
                {String(d.inScadenza)}
              </IndicatoreStato>
            </Riquadro>
          ) : null}
          {d.puntiIncompleti !== null ? (
            <Riquadro
              titolo={t('configurazione')}
              collegamento={
                <Link
                  to="/t/$tenantId/impostazioni/punti-controllo"
                  params={{ tenantId }}
                  aria-label={t('apriConfigurazione')}
                  className={copri}
                />
              }
            >
              <IndicatoreStato
                stato={d.puntiIncompleti > 0 ? 'attenzione' : 'ok'}
                className={classi('self-start', d.puntiIncompleti > 0 ? '' : 'text-lg')}
              >
                {d.puntiIncompleti > 0
                  ? t('puntiIncompleti', { count: d.puntiIncompleti })
                  : t('tuttiConfigurati')}
              </IndicatoreStato>
            </Riquadro>
          ) : null}
        </ul>
      ) : null}
      {sedi.length > 1 ? (
        <TutteLeSedi tenantId={tenantId} periodo={periodo} sedeCorrente={sedeId} />
      ) : null}
      <SezioneAndamento tenantId={tenantId} sedeId={sedeId} />
      <p className="text-sm text-neutro-600">{t('nota')}</p>
    </ContenitorePagina>
  );
}
