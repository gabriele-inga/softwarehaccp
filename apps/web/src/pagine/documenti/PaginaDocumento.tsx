import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, queryDocumento, useModificaDocumento } from '../../api/documenti.js';
import { queryUltimaCompilazione } from '../../api/modelli-documento.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { formattaData, Scarica, StatoScadenzaDoc } from './comune.js';
import { Approvazione } from './Approvazione.js';
import { NuovaVersione } from './NuovaVersione.js';

const rotta = getRouteApi('/t/$tenantId/documenti/$documentoId');

/** F-055: dettaglio del documento con le versioni e il download; F-056: nuova versione. */
export function PaginaDocumento() {
  const { t } = useTranslation('documenti');
  const { tenantId, documentoId } = rotta.useParams();
  const dettaglio = useQuery(queryDocumento(tenantId, documentoId));
  const modifica = useModificaDocumento(tenantId, documentoId);
  const categorie = useQuery(queryCategorie(tenantId));
  // F-167: documento nato da un modello compilato: si può ricompilare dagli ultimi valori.
  const compilazione = useQuery({
    ...queryUltimaCompilazione(tenantId, documentoId),
    retry: false,
  });
  const [caricando, setCaricando] = useState(false);
  const [salvata, setSalvata] = useState<'bozza' | 'approvata' | 'rifiutata' | null>(null);
  const d = dettaglio.data?.documento;
  const conApprovazione =
    categorie.data?.categorie.find((c) => c.id === d?.categoria.id)?.richiedeApprovazione ?? false;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <header className="flex items-start gap-2">
        <Link
          to="/t/$tenantId/documenti"
          params={{ tenantId }}
          aria-label={t('torna')}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-100"
        >
          <ArrowLeft aria-hidden="true" className="size-6" />
        </Link>
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold">{d?.titolo ?? t('documento')}</h1>
          {d ? (
            <p className="text-neutro-700">
              {d.categoria.nome} · {d.sedeId ? t('diSede') : t('aziendale')}
            </p>
          ) : null}
        </div>
      </header>
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {d && dettaglio.data ? (
        <>
          <StatoScadenzaDoc stato={d.statoScadenza} scadenza={d.scadenza} />
          {d.descrizione ? <p className="whitespace-pre-line">{d.descrizione}</p> : null}
          {d.stato === 'archiviato' ? <p>{t('archiviato')}</p> : null}
          {salvata ? (
            <AvvisoOk>
              {salvata === 'bozza' ? t('versioneInAttesa') : t('versioneSalvata')}
            </AvvisoOk>
          ) : null}
          {d.modificabile && d.stato === 'attivo' ? (
            caricando ? (
              <NuovaVersione
                tenantId={tenantId}
                documentoId={documentoId}
                sedeId={d.sedeId}
                conApprovazione={conApprovazione}
                onFatto={(stato) => {
                  setCaricando(false);
                  setSalvata(stato);
                }}
                onAnnulla={() => {
                  setCaricando(false);
                }}
              />
            ) : (
              <Pulsante
                className="self-start"
                onClick={() => {
                  setCaricando(true);
                  setSalvata(null);
                }}
              >
                {t('nuovaVersione')}
              </Pulsante>
            )
          ) : null}
          {compilazione.data && d.modificabile && d.stato === 'attivo' ? (
            <Pulsante asChild variante="secondario" className="self-start">
              <Link
                to="/t/$tenantId/documenti/modelli/$modelloId/compila"
                params={{ tenantId, modelloId: compilazione.data.modelloId }}
                search={{ documento: documentoId }}
              >
                {t('ricompila')}
              </Link>
            </Pulsante>
          ) : null}
          <section className="flex flex-col gap-2" aria-label={t('versioni')}>
            <h2 className="text-lg font-semibold">{t('versioni')}</h2>
            <ul className="flex flex-col gap-2">
              {dettaglio.data.versioni.map((v) => (
                <li key={v.id} className="flex flex-col gap-1 rounded-lg bg-white p-4">
                  <span className="font-medium">
                    {t('versione', { n: v.numero })}
                    {v.corrente ? ` · ${t('corrente')}` : ''}
                    {v.stato === 'bozza' ? ` · ${t('inApprovazione')}` : ''}
                    {v.stato === 'rifiutata' ? ` · ${t('rifiutata')}` : ''}
                  </span>
                  <Scarica tenantId={tenantId} fileId={v.fileId} nome={v.nomeFile} />
                  <span className="text-sm text-neutro-700">
                    {t('caricata', {
                      nome: v.caricataDa.nome,
                      data: formattaData(new Date(v.caricataIl)),
                    })}
                  </span>
                  {v.note ? <span className="text-sm">{v.note}</span> : null}
                  {v.approvataDa && v.approvataIl ? (
                    <span className="text-sm text-neutro-700">
                      {t(v.stato === 'rifiutata' ? 'rifiutataDa' : 'approvataDa', {
                        nome: v.approvataDa.nome,
                        data: formattaData(new Date(v.approvataIl)),
                      })}
                    </span>
                  ) : null}
                  {v.notaRifiuto ? (
                    <span className="text-sm">{t('motivo', { nota: v.notaRifiuto })}</span>
                  ) : null}
                  {v.stato === 'bozza' && dettaglio.data.approvabile && d.stato === 'attivo' ? (
                    <Approvazione
                      tenantId={tenantId}
                      documentoId={documentoId}
                      titolo={d.titolo}
                      sedeId={d.sedeId}
                      versione={v}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
          {d.modificabile ? (
            <Pulsante
              variante="secondario"
              className="self-start"
              disabled={modifica.isPending}
              onClick={() => {
                modifica.mutate({ stato: d.stato === 'attivo' ? 'archiviato' : 'attivo' });
              }}
            >
              {d.stato === 'attivo' ? t('archivia') : t('ripristina')}
            </Pulsante>
          ) : null}
          {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
        </>
      ) : null}
    </div>
  );
}
