import {
  Avviso,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parametriAudit, queryAudit, verificaAudit, type FiltriAuditWeb } from '../../api/audit.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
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
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId } = rotta.useParams();
  const [filtri, setFiltri] = useState<FiltriAuditWeb>({});
  const voci = useInfiniteQuery(queryAudit(tenantId, filtri));
  const verifica = useMutation({ mutationFn: () => verificaAudit(tenantId) });
  const elenco = (voci.data?.pages ?? []).flatMap((p) => p.voci);
  const imposta = (k: keyof FiltriAuditWeb, v: string) => {
    setFiltri((f) => ({ ...f, [k]: v.trim() === '' ? undefined : v.trim() }));
  };
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      <fieldset className="grid gap-3 rounded-lg bg-superficie p-4 shadow-scheda sm:grid-cols-2">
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
      <div className="flex flex-wrap items-center gap-2">
        <Pulsante asChild variante="secondario">
          <ApriFile
            sorgente={sorgenteUrl(
              tAnteprima('nomi.registroAudit'),
              `/api/v1/t/${encodeURIComponent(tenantId)}/audit.csv${parametriAudit(filtri)}`,
            )}
          >
            {t('csv')}
          </ApriFile>
        </Pulsante>
        <Pulsante
          variante="secondario"
          onClick={() => {
            verifica.mutate();
          }}
        >
          {verifica.isPending ? t('verificaInCorso') : t('verifica')}
        </Pulsante>
      </div>
      {verifica.data ? (
        verifica.data.valida ? (
          <AvvisoOk>{t('catenaValida', { count: verifica.data.righe })}</AvvisoOk>
        ) : (
          <Avviso tono="critico" role="alert">
            {t('catenaRotta', { n: verifica.data.primoAnelloRotto ?? 0 })}
          </Avviso>
        )
      ) : null}
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      {voci.error ? <AvvisoErrore errore={voci.error} /> : null}
      {voci.isSuccess && elenco.length === 0 ? (
        <p className="text-neutro-600">{t('nessuna')}</p>
      ) : null}
      {elenco.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.map((v) => (
              <li key={v.progressivo}>
                <details className="px-4 py-2">
                  <summary className="min-h-tocco cursor-pointer content-center hover:text-accento">
                    <span className="font-medium">
                      {v.azione} · {v.entitaTipo}
                    </span>{' '}
                    <span className="text-sm text-neutro-600">
                      {dataOra(v.il)} · {v.utente?.nome ?? t('sistema')} ·{' '}
                      {t('numero', { n: v.progressivo })}
                    </span>
                  </summary>
                  <dl className="mt-2 grid gap-2 text-sm">
                    {v.entitaId ? (
                      <div>
                        <dt className="text-neutro-600">{t('idEntita')}</dt>
                        <dd className="break-all font-mono">{v.entitaId}</dd>
                      </div>
                    ) : null}
                    {v.motivo ? (
                      <div>
                        <dt className="text-neutro-600">{t('motivo')}</dt>
                        <dd>{v.motivo}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-neutro-600">{t('prima')}</dt>
                      <dd>
                        <pre
                          className="overflow-x-auto rounded bg-superficie-tenue p-2 text-xs focus-visible:outline-2 focus-visible:outline-accento"
                          tabIndex={0}
                        >
                          {v.prima === null ? '—' : json(v.prima)}
                        </pre>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-neutro-600">{t('dopo')}</dt>
                      <dd>
                        <pre
                          className="overflow-x-auto rounded bg-superficie-tenue p-2 text-xs focus-visible:outline-2 focus-visible:outline-accento"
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
          </ElencoRighe>
        </Scheda>
      ) : null}
      {voci.hasNextPage ? (
        <Pulsante
          variante="secondario"
          className="self-start"
          onClick={() => {
            void voci.fetchNextPage();
          }}
        >
          {t('altre')}
        </Pulsante>
      ) : null}
    </ContenitorePagina>
  );
}
