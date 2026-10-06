import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parametriAudit, queryAudit, verificaAudit, type FiltriAuditWeb } from '../../api/audit.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/audit');

const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'medium',
  });
const json = (v: unknown) => JSON.stringify(v, null, 2);

/**
 * F-081: registro delle attività (audit log) con filtri, dettaglio prima/dopo, export CSV e
 * verifica dell'integrità della catena. Solo con `audit` in lettura.
 */
export function PaginaAudit() {
  const { t } = useTranslation('audit');
  const { tenantId } = rotta.useParams();
  const [filtri, setFiltri] = useState<FiltriAuditWeb>({});
  const voci = useInfiniteQuery(queryAudit(tenantId, filtri));
  const verifica = useMutation({ mutationFn: () => verificaAudit(tenantId) });
  const elenco = (voci.data?.pages ?? []).flatMap((p) => p.voci);
  const imposta = (k: keyof FiltriAuditWeb, v: string) => {
    setFiltri((f) => ({ ...f, [k]: v.trim() === '' ? undefined : v.trim() }));
  };
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <fieldset className="grid gap-3 rounded-lg bg-white p-4 sm:grid-cols-2">
        <legend className="sr-only">{t('filtri')}</legend>
        <Campo
          etichetta={t('azione')}
          aiuto={t('aiutoAzione')}
          onBlur={(e) => {
            imposta('azione', e.target.value);
          }}
        />
        <Campo
          etichetta={t('entita')}
          aiuto={t('aiutoEntita')}
          onBlur={(e) => {
            imposta('entitaTipo', e.target.value);
          }}
        />
        <Campo
          etichetta={t('dal')}
          type="date"
          onChange={(e) => {
            imposta('dal', e.target.value);
          }}
        />
        <Campo
          etichetta={t('al')}
          type="date"
          onChange={(e) => {
            imposta('al', e.target.value);
          }}
        />
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <a
          href={`/api/v1/t/${encodeURIComponent(tenantId)}/audit.csv${parametriAudit(filtri)}`}
          download
          className="min-h-tocco content-center underline"
        >
          {t('csv')}
        </a>
        <button
          type="button"
          className="min-h-tocco underline"
          onClick={() => {
            verifica.mutate();
          }}
        >
          {verifica.isPending ? t('verificaInCorso') : t('verifica')}
        </button>
      </div>
      {verifica.data ? (
        verifica.data.valida ? (
          <AvvisoOk>{t('catenaValida', { count: verifica.data.righe })}</AvvisoOk>
        ) : (
          <p role="alert" className="rounded-md bg-stato-critico-sfondo p-3 text-stato-critico">
            {t('catenaRotta', { n: verifica.data.primoAnelloRotto ?? 0 })}
          </p>
        )
      ) : null}
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      {voci.error ? <AvvisoErrore errore={voci.error} /> : null}
      {voci.isSuccess && elenco.length === 0 ? <p>{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.map((v) => (
          <li key={v.progressivo} className="rounded-lg bg-white">
            <details className="p-3">
              <summary className="min-h-tocco cursor-pointer content-center">
                <span className="font-medium">
                  {v.azione} · {v.entitaTipo}
                </span>{' '}
                <span className="text-sm text-neutro-700">
                  {dataOra(v.il)} · {v.utente?.nome ?? t('sistema')} ·{' '}
                  {t('numero', { n: v.progressivo })}
                </span>
              </summary>
              <dl className="mt-2 grid gap-2 text-sm">
                {v.entitaId ? (
                  <div>
                    <dt className="text-neutro-700">{t('idEntita')}</dt>
                    <dd className="break-all font-mono">{v.entitaId}</dd>
                  </div>
                ) : null}
                {v.motivo ? (
                  <div>
                    <dt className="text-neutro-700">{t('motivo')}</dt>
                    <dd>{v.motivo}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-neutro-700">{t('prima')}</dt>
                  <dd>
                    <pre
                      className="overflow-x-auto rounded bg-neutro-100 p-2 text-xs focus-visible:outline-2 focus-visible:outline-primario"
                      tabIndex={0}
                    >
                      {v.prima === null ? '—' : json(v.prima)}
                    </pre>
                  </dd>
                </div>
                <div>
                  <dt className="text-neutro-700">{t('dopo')}</dt>
                  <dd>
                    <pre
                      className="overflow-x-auto rounded bg-neutro-100 p-2 text-xs focus-visible:outline-2 focus-visible:outline-primario"
                      tabIndex={0}
                    >
                      {v.dopo === null ? '—' : json(v.dopo)}
                    </pre>
                  </dd>
                </div>
              </dl>
            </details>
          </li>
        ))}
      </ul>
      {voci.hasNextPage ? (
        <button
          type="button"
          className="min-h-tocco self-start underline"
          onClick={() => {
            void voci.fetchNextPage();
          }}
        >
          {t('altre')}
        </button>
      ) : null}
    </div>
  );
}
