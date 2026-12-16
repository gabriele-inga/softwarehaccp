import {
  Avviso,
  Badge,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Archive, ArchiveRestore, FilePenLine, History, RefreshCw, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, queryDocumento, useModificaDocumento } from '../../api/documenti.js';
import { queryUltimaCompilazione } from '../../api/modelli-documento.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  RigaDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { Approvazione } from './Approvazione.js';
import { dataIt, formattaData, Scarica, StatoScadenzaDoc } from './comune.js';
import { NuovaVersione } from './NuovaVersione.js';

const rotta = getRouteApi('/t/$tenantId/documenti/$documentoId');

/**
 * F-055: dettaglio del documento con le versioni e il download; F-056: nuova versione. F-270: le
 * versioni a sinistra, a destra il riepilogo con le azioni; la nuova versione nel pannello.
 */
export function PaginaDocumento() {
  const { t } = useTranslation('documenti');
  const { t: tt } = useTranslation('testi');
  const { tenantId, documentoId } = rotta.useParams();
  const { sedi } = useSedeCorrente(tenantId);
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
  const versioni = dettaglio.data?.versioni ?? [];
  const inVigore = versioni.find((v) => v.corrente);
  const scrive = Boolean(d?.modificabile && d.stato === 'attivo');
  const conApprovazione =
    categorie.data?.categorie.find((c) => c.id === d?.categoria.id)?.richiedeApprovazione ?? false;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={d?.titolo ?? t('documento')}
        sottotitolo={
          d ? `${d.categoria.nome} · ${d.sedeId ? t('diSede') : t('aziendale')}` : undefined
        }
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/documenti" params={{ tenantId }} />}
          />
        }
        azioni={
          scrive ? (
            <Pulsante
              onClick={() => {
                setCaricando(true);
                setSalvata(null);
              }}
            >
              <Upload aria-hidden="true" className="size-4" />
              {t('nuovaVersione')}
            </Pulsante>
          ) : null
        }
      />
      {salvata ? (
        <AvvisoOk>{salvata === 'bozza' ? t('versioneInAttesa') : t('versioneSalvata')}</AvvisoOk>
      ) : null}
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {dettaglio.isPending ? <AttesaDettaglio /> : null}
      {d ? (
        <DueColonne
          lato={
            <Riepilogo
              stato={
                d.stato === 'archiviato' || d.statoScadenza !== 'nessuna' ? (
                  <>
                    {d.stato === 'archiviato' ? <Badge>{t('statoArchiviato')}</Badge> : null}
                    <StatoScadenzaDoc stato={d.statoScadenza} scadenza={d.scadenza} />
                  </>
                ) : undefined
              }
              azioni={
                <>
                  {/* F-238: testo scritto nel software (anche per i documenti caricati). */}
                  {scrive ? (
                    <Pulsante asChild variante="secondario" className="w-full">
                      <Link
                        to="/t/$tenantId/documenti/$documentoId/testo"
                        params={{ tenantId, documentoId }}
                      >
                        <FilePenLine aria-hidden="true" className="size-4" />
                        {tt('modifica')}
                      </Link>
                    </Pulsante>
                  ) : null}
                  {compilazione.data && scrive ? (
                    <Pulsante asChild variante="secondario" className="w-full">
                      <Link
                        to="/t/$tenantId/documenti/modelli/$modelloId/compila"
                        params={{ tenantId, modelloId: compilazione.data.modelloId }}
                        search={{ documento: documentoId }}
                      >
                        <RefreshCw aria-hidden="true" className="size-4" />
                        {t('ricompila')}
                      </Link>
                    </Pulsante>
                  ) : null}
                  {d.modificabile ? (
                    <Pulsante
                      variante="fantasma"
                      className="w-full"
                      disabled={modifica.isPending}
                      onClick={() => {
                        modifica.mutate({ stato: d.stato === 'attivo' ? 'archiviato' : 'attivo' });
                      }}
                    >
                      {d.stato === 'attivo' ? (
                        <Archive aria-hidden="true" className="size-4" />
                      ) : (
                        <ArchiveRestore aria-hidden="true" className="size-4" />
                      )}
                      {d.stato === 'attivo' ? t('archivia') : t('ripristina')}
                    </Pulsante>
                  ) : null}
                  {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
                </>
              }
            >
              <Dato etichetta={t('categoria')} largo>
                {d.categoria.nome}
              </Dato>
              <Dato etichetta={t('ambito')} largo>
                {d.sedeId
                  ? (sedi.find((s) => s.id === d.sedeId)?.nome ?? t('diSede'))
                  : t('tuttaAzienda')}
              </Dato>
              <Dato etichetta={t('versioneInVigore')}>
                {inVigore ? t('versione', { n: inVigore.numero }) : '—'}
              </Dato>
              <Dato etichetta={t('scadenza')}>{d.scadenza ? dataIt(d.scadenza) : '—'}</Dato>
            </Riepilogo>
          }
        >
          {d.stato === 'archiviato' ? (
            <Avviso>
              <p>{t('archiviato')}</p>
            </Avviso>
          ) : null}
          {d.descrizione ? (
            <Scheda>
              <p className="whitespace-pre-line [overflow-wrap:anywhere]">{d.descrizione}</p>
            </Scheda>
          ) : null}
          <SchedaElenco
            titolo={t('versioni')}
            Icona={History}
            conteggio={versioni.length}
            inAttesa={false}
          >
            <ElencoRighe className="divide-primario/10">
              {versioni.map((v) => (
                <RigaDettaglio
                  key={v.id}
                  titolo={
                    <>
                      {t('versione', { n: v.numero })}
                      {v.corrente ? ` · ${t('corrente')}` : ''}
                      {v.stato === 'bozza' ? ` · ${t('inApprovazione')}` : ''}
                      {v.stato === 'rifiutata' ? ` · ${t('rifiutata')}` : ''}
                    </>
                  }
                >
                  <Scarica tenantId={tenantId} fileId={v.fileId} nome={v.nomeFile} />
                  <span className="text-sm text-neutro-600">
                    {t('caricata', {
                      nome: v.caricataDa.nome,
                      data: formattaData(new Date(v.caricataIl)),
                    })}
                  </span>
                  {v.note ? (
                    <span className="text-sm [overflow-wrap:anywhere]">{v.note}</span>
                  ) : null}
                  {v.approvataDa && v.approvataIl ? (
                    <span className="text-sm text-neutro-600">
                      {t(v.stato === 'rifiutata' ? 'rifiutataDa' : 'approvataDa', {
                        nome: v.approvataDa.nome,
                        data: formattaData(new Date(v.approvataIl)),
                      })}
                    </span>
                  ) : null}
                  {v.notaRifiuto ? (
                    <span className="text-sm [overflow-wrap:anywhere]">
                      {t('motivo', { nota: v.notaRifiuto })}
                    </span>
                  ) : null}
                  {v.stato === 'bozza' && dettaglio.data?.approvabile && d.stato === 'attivo' ? (
                    <Approvazione
                      tenantId={tenantId}
                      documentoId={documentoId}
                      titolo={d.titolo}
                      sedeId={d.sedeId}
                      versione={v}
                    />
                  ) : null}
                </RigaDettaglio>
              ))}
            </ElencoRighe>
          </SchedaElenco>
        </DueColonne>
      ) : null}
      {caricando && d ? (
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
      ) : null}
    </ContenitorePagina>
  );
}
