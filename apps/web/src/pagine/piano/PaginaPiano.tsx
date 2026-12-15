import { Avviso, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPiano } from '../../api/piano.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  AttesaDettaglio,
  DueColonne,
  IndiceSezioni,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { RiquadroRiesame } from '../riesame/PaginaRiesame.js';
import { ANCORE } from './comune.js';
import { EditorDiagramma } from './EditorDiagramma.js';
import { EsportaPiano } from './EsportaPiano.js';
import { Fasi } from './Fasi.js';
import { Pericoli } from './Pericoli.js';
import { ProdottiPiano } from './ProdottiPiano.js';
import { Proposte } from './Proposte.js';
import { PuntiCritici } from './PuntiCritici.js';
import { QuestionarioPiano } from './QuestionarioPiano.js';
import { Revisioni } from './Revisioni.js';
import { Sezioni } from './Sezioni.js';

const rotta = getRouteApi('/t/$tenantId/piano/$pianoId');

/**
 * F-060: piano HACCP con le sezioni della versione corrente; modificabile solo in bozza. F-270:
 * due colonne, a sinistra il piano nell'ordine in cui si legge, a destra versione, approvazione,
 * indice della pagina e riesame. I moduli si aprono nel pannello laterale.
 */
export function PaginaPiano() {
  const { t } = useTranslation(['piano', 'prodottiPiano', 'pericoli', 'puntiCritici']);
  const { tenantId, pianoId } = rotta.useParams();
  const [versione, setVersione] = useState<string | undefined>(undefined);
  const dettaglio = useQuery(queryPiano(tenantId, pianoId, versione));
  const contesto = useQuery(queryContesto(tenantId));
  const permesso = contesto.data?.permessi.piano;
  const scrittura = permesso?.livello === 'scrittura' || permesso?.livello === 'gestione';
  const esporta = ['scrittura', 'gestione'].includes(contesto.data?.permessi.export.livello ?? '');
  const d = dettaglio.data;
  const v = d?.piano.versione;
  const fasi = d?.fasi ?? [];
  const pericoli = d?.pericoli ?? [];
  const punti = d?.puntiCritici ?? [];
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={d?.piano.titolo ?? '…'}
        sottotitolo={v ? t('versione', { n: v.numero, stato: t(`stati.${v.stato}`) }) : undefined}
        indietro={
          <Indietro
            nome={t('indietro')}
            collegamento={<Link to="/t/$tenantId/piano" params={{ tenantId }} />}
          />
        }
      />
      <Avviso tono="attenzione">
        <p>{t('avviso')}</p>
      </Avviso>
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {dettaglio.isPending ? <AttesaDettaglio /> : null}
      {d ? (
        <DueColonne
          lato={
            <>
              <Revisioni
                tenantId={tenantId}
                dettaglio={d}
                scrittura={scrittura}
                approvazione={permesso?.approvazione === true}
                onVersione={setVersione}
                azioni={
                  v && esporta ? (
                    <EsportaPiano
                      key={v.id}
                      tenantId={tenantId}
                      versioneId={v.id}
                      numero={v.numero}
                    />
                  ) : null
                }
              />
              {v ? (
                <IndiceSezioni
                  voci={[
                    { id: ANCORE.sezioni, etichetta: t('sezioni') },
                    ...d.sezioni.map((s) => ({
                      id: ANCORE.sezione(s.id),
                      etichetta: s.titolo,
                      sotto: true,
                    })),
                    { id: ANCORE.prodotti, etichetta: t('prodottiPiano:titolo') },
                    { id: ANCORE.fasi, etichetta: t('fasi'), conteggio: fasi.length },
                    ...(fasi.length > 0
                      ? [{ id: ANCORE.diagramma, etichetta: t('diagrammaFasi.titolo') }]
                      : []),
                    {
                      id: ANCORE.pericoli,
                      etichetta: t('pericoli:titolo'),
                      conteggio: pericoli.length,
                    },
                    {
                      id: ANCORE.puntiCritici,
                      etichetta: t('puntiCritici:titolo'),
                      conteggio: punti.length,
                    },
                  ]}
                />
              ) : null}
              {/* F-228: riesame periodico del piano. */}
              <RiquadroRiesame tenantId={tenantId} pianoId={pianoId} />
            </>
          }
        >
          <Proposte
            tenantId={tenantId}
            pianoId={pianoId}
            sezioni={d.sezioni}
            scrittura={scrittura}
            onBozza={setVersione}
          />
          {/* F-153: struttura della bozza dalle risposte al questionario. */}
          {d.modificabile && v ? (
            <QuestionarioPiano
              key={v.id}
              tenantId={tenantId}
              versioneId={v.id}
              fasiPresenti={fasi.length > 0}
            />
          ) : null}
          {v ? (
            <>
              <Sezioni
                tenantId={tenantId}
                versioneId={v.id}
                sezioni={d.sezioni}
                modificabile={d.modificabile}
              />
              {/* F-330: descrizione dei prodotti, prima del diagramma di flusso. */}
              <ProdottiPiano tenantId={tenantId} versioneId={v.id} />
              <Fasi
                tenantId={tenantId}
                versioneId={v.id}
                sedeId={d.piano.sedeId}
                fasi={fasi}
                diagrammaFileId={d.diagrammaFileId ?? null}
                modificabile={d.modificabile}
              />
              <EditorDiagramma
                tenantId={tenantId}
                versioneId={v.id}
                fasi={fasi}
                punti={punti}
                modificabile={d.modificabile}
              />
              <Pericoli
                tenantId={tenantId}
                versioneId={v.id}
                fasi={fasi}
                pericoli={pericoli}
                modificabile={d.modificabile}
              />
              <PuntiCritici
                tenantId={tenantId}
                versioneId={v.id}
                fasi={fasi}
                pericoli={pericoli}
                punti={punti}
                modificabile={d.modificabile}
              />
            </>
          ) : null}
        </DueColonne>
      ) : null}
    </ContenitorePagina>
  );
}
