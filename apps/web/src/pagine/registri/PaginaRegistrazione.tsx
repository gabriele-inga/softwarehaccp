import type { Versioni, VersioneRegistrazione } from '@haccp/shared';
import { classi, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCompilazione, queryVersioni, useCorreggi } from '../../api/registrazioni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { LinkAllegato } from '../compila/CampoAllegato.js';
import { Miniatura } from '../compila/CampoFoto.js';
import { ModuloCompilazione } from '../compila/ModuloCompilazione.js';
import { statoDaValori } from '../compila/modulo-compila.js';
import { dataOra, StatoEsito } from './PaginaRegistri.js';
import { StrumentoUsato } from '../strumenti/StrumentoUsato.js';
import { Valori } from './Valori.js';

const rotta = getRouteApi('/t/$tenantId/registri/$registrazioneId');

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
  return (
    <li
      className={classi(
        'flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda',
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
      <Valori campi={campi} valori={v.valori} fuoriLimite={v.fuoriLimite} />
      {v.strumento ? <StrumentoUsato nome={v.strumento.nome} /> : null}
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
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {v.azioneCorrettiva ? (
          <>
            <dt className="text-neutro-600">{t('azioneCorrettiva')}:</dt>
            <dd>{v.azioneCorrettiva}</dd>
          </>
        ) : null}
        {v.motivoCorrezione ? (
          <>
            <dt className="text-neutro-600">{t('motivoCorrezione')}:</dt>
            <dd>{v.motivoCorrezione}</dd>
          </>
        ) : null}
        <dt className="text-neutro-600">{v.versione > 1 ? t('correttaDa') : t('eseguitaDa')}:</dt>
        <dd>{v.eseguitaDa.nome}</dd>
        <dt className="text-neutro-600">{t('eseguitaIl')}:</dt>
        <dd>{dataOra(v.eseguitaIl)}</dd>
        <dt className="text-neutro-600">{t('ricevutaIl')}:</dt>
        <dd>{dataOra(v.ricevutaIl)}</dd>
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

/**
 * F-049: dettaglio di una registrazione con la catena delle versioni (l'originale resta
 * visibile) e, se consentito, la correzione con motivo (F-031).
 */
export function PaginaRegistrazione() {
  const { t } = useTranslation('registri');
  const { tenantId, registrazioneId } = rotta.useParams();
  const versioni = useQuery(queryVersioni(tenantId, registrazioneId));
  const [correggendo, setCorreggendo] = useState(false);
  const [corretta, setCorretta] = useState(false);
  const d = versioni.data;
  const ultima = d?.versioni.at(-1);

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={d?.puntoNome ?? t('registrazione')}
        sottotitolo={ultima ? dataOra(ultima.eseguitaIl) : undefined}
        indietro={
          <Link
            to="/t/$tenantId/registri"
            params={{ tenantId }}
            aria-label={t('tornaStorico')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {versioni.error ? <AvvisoErrore errore={versioni.error} /> : null}
      {corretta ? <AvvisoOk>{t('correzioneSalvata')}</AvvisoOk> : null}
      {d?.nc ? (
        <Link
          to="/t/$tenantId/nc/$ncId"
          params={{ tenantId, ncId: d.nc.id }}
          className="min-h-tocco content-center self-start font-semibold underline"
        >
          {t('ncCollegata', { codice: d.nc.codice })}
        </Link>
      ) : null}
      {d && ultima ? (
        <>
          {correggendo ? (
            <section className="flex flex-col gap-3 rounded-lg border-2 border-accento bg-superficie p-4 shadow-scheda">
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
          ) : d.correggibile ? (
            <Pulsante
              variante="secondario"
              className="self-start"
              onClick={() => {
                setCorreggendo(true);
                setCorretta(false);
              }}
            >
              {t('correggi')}
            </Pulsante>
          ) : null}
          <ol className="flex flex-col-reverse gap-3" aria-label={t('versioni')}>
            {d.versioni.map((v) => (
              <Versione key={v.id} tenantId={tenantId} v={v} campi={d.campi} />
            ))}
          </ol>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
