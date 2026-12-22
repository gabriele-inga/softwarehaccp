import type { ManualeSede, VersioneDocumento } from '@haccp/shared';
import {
  Avviso,
  Badge,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, FileText, FolderOpen, Pencil, RotateCcw, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryManuale } from '../../api/manuali.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import type { Azione } from '../../componenti/elenco/azioni.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneDocumenti } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { Approvazione } from '../documenti/Approvazione.js';
import { formattaData, Scarica } from '../documenti/comune.js';
import { ProcedureManuale } from '../procedure/ProcedureManuale.js';
import { CaricaManuale, CompilaManuale, ScriviManuale } from './NuovaVersioneManuale.js';

const rotta = getRouteApi('/t/$tenantId/documenti/manuale');

function DettaglioVersione({ v }: { v: VersioneDocumento }) {
  const { t } = useTranslation('manuale');
  return (
    <span className="text-sm text-neutro-600">
      {v.approvataDa && v.approvataIl && v.stato === 'approvata'
        ? t('approvataIl', {
            nome: v.approvataDa.nome,
            data: formattaData(new Date(v.approvataIl)),
          })
        : t('caricataIl', { nome: v.caricataDa.nome, data: formattaData(new Date(v.caricataIl)) })}
    </span>
  );
}

/** F-210: il manuale di autocontrollo generato dai dati diventa una versione di questo manuale. */
function LinkAutocontrollo({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('manualeAutocontrollo');
  return (
    <Scheda className="gap-1 pb-2">
      <h2 className="text-titolo-scheda">{t('titolo')}</h2>
      <p className="text-sm text-neutro-600">{t('apriNota')}</p>
      <Link
        to="/t/$tenantId/documenti/manuale/autocontrollo"
        params={{ tenantId }}
        className={classeCollegamento}
      >
        {t('apri')}
        <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
      </Link>
    </Scheda>
  );
}

const classeCollegamento =
  'flex min-h-tocco items-center gap-1.5 self-start rounded-md font-medium text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-controllo md:text-sm';

/** F-270: versione in vigore, a destra su desktop e in testa sul telefono. */
function InVigore({ tenantId, m }: { tenantId: string; m: ManualeSede }) {
  const { t } = useTranslation('manuale');
  const d = m.dettaglio?.documento;
  if (d?.stato !== 'attivo') return null;
  const corrente = m.dettaglio?.versioni.find((v) => v.corrente) ?? null;
  return (
    <Scheda className="gap-2 pb-2">
      <IntestazioneScheda titolo={d.titolo} descrizione={d.categoria.nome} />
      <h3 className="text-sm font-medium text-neutro-600">{t('inVigore')}</h3>
      {corrente ? (
        <div className="flex flex-col items-start gap-1">
          <Badge tono="successo">{t('versione', { n: corrente.numero })}</Badge>
          <Scarica tenantId={tenantId} fileId={corrente.fileId} nome={corrente.nomeFile} />
          <DettaglioVersione v={corrente} />
        </div>
      ) : (
        <p className="text-neutro-600">{t('nessunaInVigore')}</p>
      )}
      <Link
        to="/t/$tenantId/documenti/$documentoId"
        params={{ tenantId, documentoId: d.id }}
        className={classeCollegamento}
      >
        <FolderOpen aria-hidden="true" className="size-4 shrink-0" />
        {t('apriArchivio')}
      </Link>
    </Scheda>
  );
}

function Versioni({
  tenantId,
  dettaglio,
}: {
  tenantId: string;
  dettaglio: NonNullable<ManualeSede['dettaglio']>;
}) {
  const { t } = useTranslation('manuale');
  const d = dettaglio.documento;
  return (
    <Scheda
      spaziatura="nessuno"
      className="overflow-hidden"
      role="region"
      aria-label={t('versioni')}
    >
      <IntestazioneScheda titolo={t('versioni')} className="px-4 pt-4" />
      <ElencoRighe>
        {dettaglio.versioni.map((v) => (
          <li key={v.id} className="flex flex-col gap-1 px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {t('versione', { n: v.numero })}
                {v.corrente ? <Badge tono="successo">{t('corrente')}</Badge> : null}
                {v.stato === 'bozza' ? <Badge tono="attenzione">{t('inAttesa')}</Badge> : null}
                {v.stato === 'rifiutata' ? <Badge tono="critico">{t('rifiutata')}</Badge> : null}
              </span>
              <DettaglioVersione v={v} />
            </div>
            <Scarica tenantId={tenantId} fileId={v.fileId} nome={v.nomeFile} />
            {v.note ? <span className="text-sm">{v.note}</span> : null}
            {v.notaRifiuto ? (
              <span className="text-sm">{t('motivo', { nota: v.notaRifiuto })}</span>
            ) : null}
            {v.stato === 'bozza' && dettaglio.approvabile ? (
              <Approvazione
                tenantId={tenantId}
                documentoId={d.id}
                titolo={d.titolo}
                sedeId={d.sedeId}
                versione={v}
              />
            ) : null}
          </li>
        ))}
      </ElencoRighe>
    </Scheda>
  );
}

/**
 * F-174: manuale HACCP della sede corrente (carica o compila, versioni, approvazione). F-270:
 * prima la versione in vigore e le versioni; caricare, scrivere e compilare aprono il pannello.
 */
export function PaginaManuale() {
  const { t } = useTranslation('manuale');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const manuale = useQuery({
    ...queryManuale(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const [modulo, setModulo] = useState<'carica' | 'scrivi' | 'compila' | null>(null);
  const [salvato, setSalvato] = useState<string | null>(null);

  const m = manuale.data;
  const dettaglio = m?.dettaglio;
  const d = dettaglio?.documento;
  const attivo = d?.stato === 'attivo' ? d : null;
  const inBozza = attivo ? (dettaglio?.versioni.some((v) => v.stato === 'bozza') ?? false) : false;
  const crea = m?.puoScrivere === true && !inBozza;
  const apri = (quale: 'carica' | 'scrivi' | 'compila') => () => {
    setSalvato(null);
    setModulo(quale);
  };
  const chiudi = () => {
    setModulo(null);
  };
  const preparazioni: Azione[] = [
    {
      id: 'scrivi',
      Icona: Pencil,
      etichetta: t('scrivi'),
      spiegazione: t('scriviBreve'),
      onScegli: apri('scrivi'),
    },
    {
      id: 'compila',
      Icona: FileText,
      etichetta: t('compila'),
      spiegazione: t('compilaBreve'),
      onScegli: apri('compila'),
    },
    ...(attivo && m?.modelloId
      ? [
          {
            id: 'ricompila',
            Icona: RotateCcw,
            etichetta: t('ricompila'),
            spiegazione: t('ricompilaBreve'),
            collegamento: (
              <Link
                to="/t/$tenantId/documenti/modelli/$modelloId/compila"
                params={{ tenantId, modelloId: m.modelloId }}
                search={{ documento: attivo.id }}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={
          attivo ? (
            <AzioniPagina
              azioni={crea ? preparazioni : []}
              aiuto={
                <Aiuto argomento={t('titolo')}>
                  <p>{t('spiegazione')}</p>
                </Aiuto>
              }
            >
              {crea ? (
                <Pulsante onClick={apri('carica')}>
                  <Upload aria-hidden="true" className="size-4" />
                  {t('caricaNuova')}
                </Pulsante>
              ) : null}
            </AzioniPagina>
          ) : null
        }
      />
      {caricate && !sede ? (
        <Avviso>
          <p>{t('scegliSede')}</p>
        </Avviso>
      ) : null}
      {salvato ? (
        <AvvisoOk>{salvato === 'approvata' ? t('salvato') : t('salvatoBozza')}</AvvisoOk>
      ) : null}
      {m?.puoScrivere && inBozza ? (
        <Avviso tono="attenzione">
          <p>{m.dettaglio?.approvabile ? t('inBozzaNoNuove') : t('inBozzaNoNuoveAltri')}</p>
        </Avviso>
      ) : null}

      {manuale.error ? <AvvisoErrore errore={manuale.error} /> : null}
      {sede && manuale.isPending ? <AttesaElenco /> : null}
      {m ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-1">
            <InVigore tenantId={tenantId} m={m} />
            {m.puoScrivere ? <LinkAutocontrollo tenantId={tenantId} /> : null}
          </div>
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
            {attivo && dettaglio && dettaglio.versioni.length > 0 ? (
              <Versioni tenantId={tenantId} dettaglio={dettaglio} />
            ) : null}
            {!attivo ? (
              <ElencoVuoto
                illustrazione={<IllustrazioneDocumenti className="w-20 shrink-0 md:w-24" />}
                titolo={t(d ? 'archiviato' : m.puoScrivere ? 'nessuno' : 'nessunoLettura')}
                testo={m.puoScrivere ? t('comeIniziare') : t('spiegazione')}
                azione={
                  crea ? (
                    <span className="flex flex-wrap gap-2">
                      <Pulsante onClick={apri('carica')}>
                        <Upload aria-hidden="true" className="size-4" />
                        {t('carica')}
                      </Pulsante>
                      {preparazioni.map((a) => (
                        <Pulsante key={a.id} variante="secondario" onClick={a.onScegli}>
                          <a.Icona aria-hidden="true" className="size-4" />
                          {a.etichetta}
                        </Pulsante>
                      ))}
                    </span>
                  ) : undefined
                }
              />
            ) : null}
            {/* F-231: procedure operative in vigore richiamate dal manuale. */}
            <ProcedureManuale tenantId={tenantId} sedeId={m.sedeId} />
          </div>
        </div>
      ) : null}
      {m && modulo === 'carica' ? (
        <CaricaManuale
          tenantId={tenantId}
          sedeId={m.sedeId}
          nuovo={!attivo}
          onChiudi={chiudi}
          onFatto={(stato) => {
            chiudi();
            setSalvato(stato);
          }}
        />
      ) : null}
      {m && modulo === 'scrivi' ? (
        <ScriviManuale tenantId={tenantId} sedeId={m.sedeId} onChiudi={chiudi} />
      ) : null}
      {m && modulo === 'compila' ? (
        <CompilaManuale tenantId={tenantId} sedeId={m.sedeId} onChiudi={chiudi} />
      ) : null}
    </ContenitorePagina>
  );
}
