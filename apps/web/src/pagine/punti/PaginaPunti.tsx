import type { PuntoControllo } from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus, QrCode } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BASE_API } from '../../api/client.js';
import { queryContesto, queryLocali, queryModelli, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { NuoviPunti } from './NuoviPunti.js';
import { riassuntoFrequenza, riassuntoLimiti } from './riassunto.js';
import { StatoPunto } from './StatoPunto.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/punti-controllo');

/**
 * F-137: punti di controllo della sede corrente, con stato della configurazione. F-270: elenco con
 * registro, limiti e frequenza, «Nuovo punto» nel pannello, etichette QR nella barra.
 */
export function PaginaPunti() {
  const { t } = useTranslation('punti');
  const { t: tQr } = useTranslation('qr');
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const contesto = useQuery(queryContesto(tenantId));
  const punti = useQuery({ ...queryPunti(tenantId, sedeId), enabled: Boolean(sede) });
  const locali = useQuery({ ...queryLocali(tenantId, sedeId), enabled: Boolean(sede) });
  const modelli = useQuery(queryModelli(tenantId));
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca, casella: incompleti } = filtri;
  const [nuovo, setNuovo] = useState(false);
  const [creati, setCreati] = useState(0);
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';

  const tutti = punti.data?.punti;
  // Solo un registro usato qui: cambiando sede quello scelto può non esserci.
  const modello = tutti?.some((p) => p.modelloId === filtri.stato) ? filtri.stato : '';
  const modelloDi = (p: PuntoControllo) => modelli.data?.modelli.find((m) => m.id === p.modelloId);
  const localeDi = (p: PuntoControllo) =>
    locali.data?.locali.find((l) => l.id === p.localeId)?.nome ?? null;
  // Nel filtro solo i registri usati in questa sede.
  const usati = [
    ...new Map(
      (tutti ?? []).flatMap((p) => {
        const m = modelloDi(p);
        return m ? [[m.id, m.nome] as const] : [];
      }),
    ),
  ];
  const voci = tutti?.filter(
    (p) =>
      (modello === '' || p.modelloId === modello) &&
      (!incompleti || !p.configurato || p.valoriEsempio) &&
      contiene(cerca, [p.nome, localeDi(p), modelloDi(p)?.nome]),
  );
  const limiti = (p: PuntoControllo) => riassuntoLimiti(t, modelloDi(p)?.campi, p.limiti);
  const frequenza = (p: PuntoControllo) => riassuntoFrequenza(t, p.frequenza);
  const scheda = (p: PuntoControllo) => ({
    to: '/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId' as const,
    params: { tenantId, sedeId: p.sedeId, puntoId: p.id },
  });

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          gestione && sede ? (
            <Pulsante
              onClick={() => {
                setCreati(0);
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <Avviso tono="attenzione">{t('avviso')}</Avviso>
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {sede && tutti && tutti.length > 0 ? (
        <BarraStrumenti
          ricerca={{
            etichetta: t('cerca'),
            valore: filtri.cerca,
            onCambia: (cerca) => {
              filtri.cambia({ cerca });
            },
          }}
          filtri={
            <>
              <FiltroBarra etichetta={t('filtroRegistro')}>
                <Selezione
                  className="md:w-52"
                  value={modello}
                  onChange={(e) => {
                    filtri.cambia({ stato: e.target.value });
                  }}
                >
                  <option value="">{t('tuttiIRegistri')}</option>
                  {usati.map(([id, nome]) => (
                    <option key={id} value={id}>
                      {nome}
                    </option>
                  ))}
                </Selezione>
              </FiltroBarra>
              <FiltroCasella
                etichetta={t('soloDaCompletare')}
                attivo={incompleti}
                onCambia={(casella) => {
                  filtri.cambia({ casella });
                }}
              />
            </>
          }
          filtriAttivi={(modello ? 1 : 0) + (incompleti ? 1 : 0)}
          onTogliFiltri={() => {
            filtri.cambia({ stato: '', casella: false });
          }}
          azioni={[
            [
              {
                id: 'etichette',
                Icona: QrCode,
                etichetta: t('etichetteBreve'),
                nome: tQr('etichette'),
                spiegazione: t('spiegazioneEtichette'),
                file: sorgenteUrl(
                  tAnteprima('nomi.etichetteQr'),
                  `${BASE_API}/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sede.id)}/punti-controllo/etichette.pdf`,
                ),
              },
            ],
          ]}
        />
      ) : null}
      {creati > 0 ? <AvvisoOk>{t('creati', { count: creati })}</AvvisoOk> : null}
      {punti.error ? <AvvisoErrore errore={punti.error} /> : null}
      {sede && punti.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoConFiltri')} testo={t('cambiaFiltri')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(p) => p.id}
          colonne={[
            {
              id: 'punto',
              titolo: t('colonne.punto'),
              cella: (p) => (
                <>
                  <Link {...scheda(p)} className={classeApriInTabella}>
                    {p.nome}
                  </Link>
                  {localeDi(p) ? (
                    <span className="block text-neutro-600">{localeDi(p)}</span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'registro',
              titolo: t('filtroRegistro'),
              className: 'w-48',
              cella: (p) => modelloDi(p)?.nome ?? <CellaVuota />,
            },
            {
              id: 'limiti',
              titolo: t('limiti'),
              cella: (p) =>
                limiti(p).length > 0 ? (
                  <ul>
                    {limiti(p).map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'frequenza',
              titolo: t('frequenza'),
              className: 'w-48',
              cella: (p) => frequenza(p) ?? <CellaVuota />,
            },
            {
              id: 'stato',
              titolo: t('colonne.stato'),
              className: 'w-64',
              cella: (p) => <StatoPunto punto={p} breve />,
            },
          ]}
          riga={(p) => (
            <>
              <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900">
                {p.nome}
              </span>
              <StatoPunto punto={p} />
              <span className="text-sm text-neutro-600">
                {[modelloDi(p)?.nome, localeDi(p), ...limiti(p), frequenza(p)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </>
          )}
          apri={(p, proprieta) => <Link {...scheda(p)} {...proprieta} />}
          onApri={(p) => {
            void navigate(scheda(p));
          }}
        />
      ) : null}
      {nuovo && sede ? (
        <NuoviPunti
          tenantId={tenantId}
          sede={sede}
          onChiudi={() => {
            setNuovo(false);
          }}
          onCreati={(n) => {
            setNuovo(false);
            setCreati(n);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
