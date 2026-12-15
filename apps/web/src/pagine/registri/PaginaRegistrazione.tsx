import type { Versioni, VersioneRegistrazione } from '@haccp/shared';
import {
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Scheletro,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, ChevronRight, Pencil, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCompilazione, queryVersioni, useCorreggi } from '../../api/registrazioni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { LinkAllegato } from '../compila/CampoAllegato.js';
import { Miniatura } from '../compila/CampoFoto.js';
import { ModuloCompilazione } from '../compila/ModuloCompilazione.js';
import { statoDaValori } from '../compila/modulo-compila.js';
import { StrumentoUsato } from '../strumenti/StrumentoUsato.js';
import { dataOra, Segni, StatoEsito } from './comune.js';
import { Valori } from './Valori.js';

const rotta = getRouteApi('/t/$tenantId/registri/$registrazioneId');

/** Una voce del riepilogo: etichetta piccola sopra, valore sotto. */
function Dato({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs font-medium text-neutro-600">{etichetta}</dt>
      <dd className="[overflow-wrap:anywhere] font-medium text-neutro-900">{children}</dd>
    </div>
  );
}

function Versione({
  tenantId,
  v,
  campi,
}: {
  tenantId: string;
  v: VersioneRegistrazione;
  campi: Versioni['campi'];
}) {
  const { t } = useTranslation('registri');
  const note: [string, string][] = [
    ...(v.azioneCorrettiva
      ? [[t('azioneCorrettiva'), v.azioneCorrettiva] as [string, string]]
      : []),
    ...(v.motivoCorrezione
      ? [[t('motivoCorrezione'), v.motivoCorrezione] as [string, string]]
      : []),
  ];
  return (
    <li
      className={classi(
        'flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda md:p-5',
        v.sostituita &&
          'border border-dashed border-bordo-controllo bg-superficie-tenue shadow-none',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-titolo-sezione">
          {t('versione', { n: v.versione })}
          {v.sostituita ? ` · ${t('sostituita')}` : ` · ${t('corrente')}`}
        </h2>
        <StatoEsito esito={v.esito} />
      </div>
      <div className="flex flex-col gap-2">
        <Valori campi={campi} valori={v.valori} fuoriLimite={v.fuoriLimite} />
        {v.strumento ? <StrumentoUsato nome={v.strumento.nome} /> : null}
      </div>
      {campi
        .filter((c) => c.tipo === 'foto')
        .flatMap((c) => {
          const ids = v.valori[c.chiave];
          return Array.isArray(ids) && ids.length > 0
            ? [
                <ul key={c.chiave} className="flex flex-wrap gap-2" aria-label={c.etichetta}>
                  {ids.map((id, i) => (
                    <li key={String(id)}>
                      <Miniatura
                        tenantId={tenantId}
                        fileId={String(id)}
                        etichetta={`${c.etichetta} ${String(i + 1)}`}
                      />
                    </li>
                  ))}
                </ul>,
              ]
            : [];
        })}
      {campi
        .filter((c) => c.tipo === 'allegato')
        .flatMap((c) => {
          const ids = v.valori[c.chiave];
          return Array.isArray(ids) && ids.length > 0
            ? [
                <ul key={c.chiave} className="flex flex-col gap-1" aria-label={c.etichetta}>
                  {ids.map((id, i) => (
                    <li key={String(id)}>
                      <LinkAllegato
                        tenantId={tenantId}
                        fileId={String(id)}
                        testo={t('allegato', { etichetta: c.etichetta, n: i + 1 })}
                      />
                    </li>
                  ))}
                </ul>,
              ]
            : [];
        })}
      {note.length > 0 ? (
        <dl className="flex flex-col gap-3">
          {note.map(([etichetta, testo]) => (
            <div key={etichetta} className="flex flex-col gap-0.5">
              <dt className="text-sm font-medium text-neutro-600">{etichetta}:</dt>
              <dd className="whitespace-pre-line">{testo}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-primario/10 pt-3 text-sm">
        <dt className="text-neutro-600">{v.versione > 1 ? t('correttaDa') : t('eseguitaDa')}:</dt>
        <dd>{v.eseguitaDa.nome}</dd>
        <dt className="text-neutro-600">{t('eseguitaIl')}:</dt>
        <dd className="tabular-nums">{dataOra(v.eseguitaIl)}</dd>
        <dt className="text-neutro-600">{t('ricevutaIl')}:</dt>
        <dd className="tabular-nums">{dataOra(v.ricevutaIl)}</dd>
        {v.tardiva ? (
          <>
            <dt className="text-neutro-600">{t('tardiva')}:</dt>
            <dd>{v.motivoRitardo ?? ''}</dd>
          </>
        ) : null}
        {v.offline ? (
          <>
            <dt className="text-neutro-600">{t('offline')}</dt>
            <dd />
          </>
        ) : null}
        <dt className="text-neutro-600">{t('impronta')}:</dt>
        <dd className="font-mono text-xs break-all">{v.hash}</dd>
      </dl>
    </li>
  );
}

function Correzione({
  tenantId,
  dati,
  ultima,
  onFatto,
}: {
  tenantId: string;
  dati: Versioni;
  ultima: VersioneRegistrazione;
  onFatto: () => void;
}) {
  const compilazione = useQuery(queryCompilazione(tenantId, ultima.sedeId, ultima.puntoId));
  const correggi = useCorreggi(tenantId, ultima.sedeId);
  const [id] = useState(() => crypto.randomUUID());
  if (compilazione.error) return <AvvisoErrore errore={compilazione.error} />;
  if (!compilazione.data) return null;
  return (
    <ModuloCompilazione
      tenantId={tenantId}
      // La correzione usa la versione del modello compilata dall'originale.
      dati={{
        ...compilazione.data,
        campi: dati.campi,
        // F-221: lo strumento della versione corretta resta selezionabile anche se disattivato.
        strumenti: [
          ...(compilazione.data.strumenti ?? []),
          ...(ultima.strumento &&
          !(compilazione.data.strumenti ?? []).some((s) => s.id === ultima.strumento?.id)
            ? [{ ...ultima.strumento, stato: 'non_programmato' as const }]
            : []),
        ],
      }}
      iniziali={{
        stato: statoDaValori(dati.campi, ultima.valori),
        azione: ultima.azioneCorrettiva,
        strumentoId: ultima.strumento?.id ?? null,
      }}
      conMotivo
      inCorso={correggi.isPending}
      errore={correggi.error}
      onConferma={({ valori, azioneCorrettiva, motivo, strumentoId }) => {
        correggi.mutate(
          { registrazioneId: ultima.id, id, valori, azioneCorrettiva, motivo, strumentoId },
          { onSuccess: onFatto },
        );
      }}
    />
  );
}

/** Cronologia delle versioni, dalla più recente: chi ha registrato o corretto, e quando. */
function Cronologia({ versioni }: { versioni: readonly VersioneRegistrazione[] }) {
  const { t } = useTranslation('registri');
  return (
    <Scheda className="gap-3">
      <h2 className="text-titolo-scheda">{t('cronologia')}</h2>
      <ol className="flex flex-col">
        {[...versioni].reverse().map((v, i, tutte) => (
          <li key={v.id} className="relative flex gap-3 pb-4 last:pb-0">
            {i < tutte.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-4 bottom-0 left-[0.3125rem] w-px bg-primario/20"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={classi(
                'relative mt-1.5 size-[0.6875rem] shrink-0 rounded-full border-2',
                v.sostituita
                  ? 'border-bordo-controllo bg-superficie'
                  : 'border-primario bg-primario',
              )}
            />
            <span className="flex min-w-0 flex-col text-sm">
              <span className="font-semibold text-neutro-900">
                {t('versione', { n: v.versione })}
              </span>
              <span className="text-neutro-600 tabular-nums">
                {t(v.versione > 1 ? 'cronologiaCorretta' : 'cronologiaRegistrata', {
                  nome: v.eseguitaDa.nome,
                  quando: dataOra(v.ricevutaIl),
                })}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Scheda>
  );
}

/**
 * F-049: dettaglio di una registrazione con la catena delle versioni (l'originale resta
 * visibile) e, se consentito, la correzione con motivo (F-031). F-266: da 1024 px due colonne,
 * a sinistra le versioni con valori, note e allegati, a destra il riepilogo che resta fermo
 * (esito, chi e quando, azioni, cronologia); su telefono una colonna con il riepilogo in testa.
 */
export function PaginaRegistrazione() {
  const { t } = useTranslation('registri');
  const { t: tComune } = useTranslation('comune');
  const { tenantId, registrazioneId } = rotta.useParams();
  const versioni = useQuery(queryVersioni(tenantId, registrazioneId));
  const [correggendo, setCorreggendo] = useState(false);
  const [corretta, setCorretta] = useState(false);
  const d = versioni.data;
  const ultima = d?.versioni.at(-1);
  const prima = d?.versioni[0];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={d?.puntoNome ?? t('registrazione')}
        sottotitolo={ultima ? dataOra(ultima.eseguitaIl) : undefined}
        indietro={
          <Link
            to="/t/$tenantId/registri"
            params={{ tenantId }}
            aria-label={t('tornaStorico')}
            className="flex size-12 shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {versioni.error ? <AvvisoErrore errore={versioni.error} /> : null}
      {corretta ? <AvvisoOk>{t('correzioneSalvata')}</AvvisoOk> : null}
      {versioni.isPending ? (
        <div
          aria-busy="true"
          className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]"
        >
          <span className="sr-only">{tComune('caricamento')}</span>
          <Scheda className="gap-3 lg:col-start-2 lg:row-start-1">
            <Scheletro className="h-6 w-28 rounded-lg" />
            <Scheletro className="h-4 w-2/3" />
            <Scheletro className="h-4 w-1/2" />
          </Scheda>
          <Scheda className="gap-3 lg:col-start-1 lg:row-start-1">
            <Scheletro className="h-6 w-48" />
            <Scheletro className="h-4 w-3/5" />
            <Scheletro className="h-4 w-2/5" />
            <Scheletro className="h-4 w-1/2" />
          </Scheda>
        </div>
      ) : null}
      {d && ultima && prima ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Prima nel documento, così su telefono sta in testa; da 1024 px è la colonna destra. */}
          <section
            aria-label={t('riepilogo')}
            className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-22 lg:col-start-2 lg:row-start-1"
          >
            <Scheda className="gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatoEsito esito={ultima.esito} />
                <Segni
                  corretta={ultima.versione > 1}
                  tardiva={ultima.tardiva}
                  offline={ultima.offline}
                />
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm lg:grid-cols-1">
                <Dato etichetta={t('punto')}>{d.puntoNome}</Dato>
                <Dato etichetta={t('eseguitaIl')}>
                  <span className="tabular-nums">{dataOra(ultima.eseguitaIl)}</span>
                </Dato>
                <Dato etichetta={t('eseguitaDa')}>{prima.eseguitaDa.nome}</Dato>
                {ultima.versione > 1 ? (
                  <Dato etichetta={t('correttaDa')}>{ultima.eseguitaDa.nome}</Dato>
                ) : null}
              </dl>
              {d.nc ? (
                <Link
                  to="/t/$tenantId/nc/$ncId"
                  params={{ tenantId, ncId: d.nc.id }}
                  className="-mx-2 flex min-h-tocco items-center gap-2 rounded-md px-2 text-sm font-semibold text-accento hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-controllo"
                >
                  <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                  <span className="min-w-0 flex-1">
                    {t('ncCollegata', { codice: d.nc.codice })}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
                </Link>
              ) : null}
              {d.correggibile && !correggendo ? (
                <Pulsante
                  variante="secondario"
                  className="w-full"
                  onClick={() => {
                    setCorreggendo(true);
                    setCorretta(false);
                  }}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                  {t('correggi')}
                </Pulsante>
              ) : null}
            </Scheda>
            {d.versioni.length > 1 ? <Cronologia versioni={d.versioni} /> : null}
          </section>
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
            {correggendo ? (
              <section className="flex animate-comparsa flex-col gap-3 rounded-lg border-2 border-accento bg-superficie p-4 shadow-scheda motion-reduce:animate-dissolvenza md:p-5">
                <h2 className="text-titolo-sezione">{t('correggi')}</h2>
                <p className="text-sm text-neutro-600">{t('spiegazioneCorrezione')}</p>
                <Correzione
                  tenantId={tenantId}
                  dati={d}
                  ultima={ultima}
                  onFatto={() => {
                    setCorreggendo(false);
                    setCorretta(true);
                  }}
                />
                <Pulsante
                  variante="fantasma"
                  onClick={() => {
                    setCorreggendo(false);
                  }}
                >
                  {t('annulla')}
                </Pulsante>
              </section>
            ) : null}
            <ol className="flex flex-col-reverse gap-4" aria-label={t('versioni')}>
              {d.versioni.map((v) => (
                <Versione key={v.id} tenantId={tenantId} v={v} campi={d.campi} />
              ))}
            </ol>
          </div>
        </div>
      ) : null}
    </ContenitorePagina>
  );
}
