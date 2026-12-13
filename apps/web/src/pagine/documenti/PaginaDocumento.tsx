import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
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
  const { t: tt } = useTranslation('testi');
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={d?.titolo ?? t('documento')}
        sottotitolo={
          d ? `${d.categoria.nome} · ${d.sedeId ? t('diSede') : t('aziendale')}` : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/documenti"
            params={{ tenantId }}
            aria-label={t('torna')}
            className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {d && dettaglio.data ? (
        <>
          <StatoScadenzaDoc stato={d.statoScadenza} scadenza={d.scadenza} />
          {d.descrizione ? (
            <Scheda>
              <p className="whitespace-pre-line">{d.descrizione}</p>
            </Scheda>
          ) : null}
          {d.stato === 'archiviato' ? (
            <Avviso>
              <p>{t('archiviato')}</p>
            </Avviso>
          ) : null}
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
          {/* F-238 (corsia A): testo scritto nel software (anche per i documenti caricati). */}
          {d.modificabile && d.stato === 'attivo' ? (
            <Pulsante asChild variante="secondario" className="self-start">
              <Link
                to="/t/$tenantId/documenti/$documentoId/testo"
                params={{ tenantId, documentoId }}
              >
                {tt('modifica')}
              </Link>
            </Pulsante>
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
            <h2 className="text-titolo-sezione">{t('versioni')}</h2>
            <ul className="flex flex-col gap-2">
              {dettaglio.data.versioni.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda"
                >
                  <span className="font-medium">
                    {t('versione', { n: v.numero })}
                    {v.corrente ? ` · ${t('corrente')}` : ''}
                    {v.stato === 'bozza' ? ` · ${t('inApprovazione')}` : ''}
                    {v.stato === 'rifiutata' ? ` · ${t('rifiutata')}` : ''}
                  </span>
                  <Scarica tenantId={tenantId} fileId={v.fileId} nome={v.nomeFile} />
                  <span className="text-sm text-neutro-600">
                    {t('caricata', {
                      nome: v.caricataDa.nome,
                      data: formattaData(new Date(v.caricataIl)),
                    })}
                  </span>
                  {v.note ? <span className="text-sm">{v.note}</span> : null}
                  {v.approvataDa && v.approvataIl ? (
                    <span className="text-sm text-neutro-600">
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
    </ContenitorePagina>
  );
}
