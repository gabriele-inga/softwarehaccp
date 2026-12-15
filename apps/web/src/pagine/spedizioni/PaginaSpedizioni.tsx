import type { Spedizione } from '@haccp/shared';
import { CampoTesto, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileDown, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import {
  queryClientiSpedizioni,
  querySpedizioni,
  urlCsvSpedizioni,
  useSpedizioni,
} from '../../api/spedizioni.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { SottotitoloElenco } from '../lotti/comune-elenco.js';
import { dataIt, num } from '../lotti/comune-produzione.js';
import { ricercaSpedizioni, type RicercaSpedizioni } from '../lotti/ricerca.js';
import { DettaglioSpedizione } from './DettaglioSpedizione.js';
import { NuovaSpedizione } from './NuovaSpedizione.js';

const rotta = getRouteApi('/t/$tenantId/spedizioni');
/** Lotti mostrati in una cella: gli altri si leggono nel dettaglio. */
const LOTTI_IN_RIGA = 3;

/**
 * F-205: spedizioni della sede ai clienti, con i lotti di produzione spediti. F-270: elenco a
 * tutta larghezza con la barra strumenti; «Nuova spedizione» e il dettaglio nel pannello.
 */
export function PaginaSpedizioni() {
  const { t } = useTranslation('spedizioni');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaSpedizioni>(rotta.useSearch());
  const cambia = (nuovi: RicercaSpedizioni) => {
    const puliti = ricercaSpedizioni({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const clienti = useQuery(queryClientiSpedizioni(tenantId, { tutti: true }));
  const attivi = {
    cerca: filtri.cerca?.trim().slice(0, 80) || undefined,
    clienteId: filtri.cliente,
    dal: filtri.dal,
    al: filtri.al,
  };
  const elenco = useQuery({
    ...querySpedizioni(tenantId, sede?.id ?? '', attivi),
    enabled: sede !== undefined,
    // Mentre si scrive resta l'elenco di prima, ma solo quello della stessa sede.
    placeholderData: (prima, query) => (query?.queryKey[3] === sede?.id ? prima : undefined),
  });
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.spedizioni.livello ?? 'nessuno');
  const approva = permessi?.spedizioni.approvazione ?? false;
  const filtrato = Object.values(attivi).some(Boolean);
  const [nuova, setNuova] = useState(false);
  const [scelta, setScelta] = useState<Spedizione | null>(null);
  const [daEliminare, setDaEliminare] = useState<Spedizione | null>(null);
  const { elimina } = useSpedizioni(tenantId, sede?.id ?? '');
  const [esito, setEsito] = useState<string | null>(null);

  const spedizioni = elenco.data?.spedizioni;
  const nomeDi = (s: Spedizione) => ({ data: dataIt(s.speditaIl), cliente: s.cliente });
  const apri = (s: Spedizione) => {
    setEsito(null);
    setScelta(s);
  };
  const lotti = (s: Spedizione) => (
    <>
      {s.righe.slice(0, LOTTI_IN_RIGA).map((r) => (
        <span key={r.lottoProduzioneId} className="block">
          {t('riga', {
            prodotto: r.prodotto,
            codice: r.codice,
            quantita: num(r.quantita),
            unita: r.unita,
          })}
        </span>
      ))}
      {s.righe.length > LOTTI_IN_RIGA ? (
        <span className="block text-neutro-600">
          {t('altriLotti', { count: s.righe.length - LOTTI_IN_RIGA })}
        </span>
      ) : null}
    </>
  );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <SottotitoloElenco
              sede={sede.nome}
              conteggio={spedizioni ? t('conteggio', { count: spedizioni.length }) : null}
            />
          ) : undefined
        }
        azioni={
          scrive && sede ? (
            <Pulsante
              onClick={() => {
                setEsito(null);
                setNuova(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuova')}
            </Pulsante>
          ) : null
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={
          <FiltroBarra etichetta={t('filtroCliente')}>
            <Selezione
              className="md:w-48"
              value={filtri.cliente ?? ''}
              onChange={(e) => {
                cambia({ cliente: e.target.value });
              }}
            >
              <option value="">{t('tuttiClienti')}</option>
              {clienti.data?.clienti.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ragioneSociale}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        altriFiltri={
          <>
            {(['dal', 'al'] as const).map((k) => (
              <FiltroBarra key={k} etichetta={t(k)}>
                <CampoTesto
                  type="date"
                  value={filtri[k] ?? ''}
                  onChange={(e) => {
                    cambia({ [k]: e.target.value });
                  }}
                />
              </FiltroBarra>
            ))}
          </>
        }
        filtriAttivi={[filtri.cliente, filtri.dal, filtri.al].filter(Boolean).length}
        onTogliFiltri={() => {
          cambia({ cliente: '', dal: '', al: '' });
        }}
        azioni={[
          sede
            ? [
                {
                  id: 'csv',
                  Icona: FileDown,
                  etichetta: t('scaricaCsv'),
                  spiegazione: t('spiegazioneCsv'),
                  file: sorgenteUrl(t('nomeCsv'), urlCsvSpedizioni(tenantId, sede.id, attivi)),
                },
              ]
            : [],
        ]}
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {spedizioni?.length === 0 ? (
        filtrato ? (
          <ElencoVuoto titolo={t('nessunaFiltro')} testo={t('senzaRisultati')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
            titolo={t('nessuna')}
            testo={scrive ? `${t('vuoto')} ${t('invito')}` : t('vuoto')}
          />
        )
      ) : null}
      {spedizioni && spedizioni.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          idProva="spedizione"
          voci={spedizioni}
          chiave={(s) => s.id}
          colonne={[
            {
              id: 'data',
              titolo: t('colonne.data'),
              className: 'w-28 whitespace-nowrap tabular-nums',
              cella: (s) => dataIt(s.speditaIl),
            },
            {
              id: 'cliente',
              titolo: t('colonne.cliente'),
              cella: (s) => (
                <>
                  <button
                    type="button"
                    className={classeApriInTabella}
                    aria-label={t('apriDi', nomeDi(s))}
                    aria-haspopup="dialog"
                    onClick={() => {
                      apri(s);
                    }}
                  >
                    {s.cliente}
                  </button>
                  {s.citta ? <span className="block text-neutro-600">{s.citta}</span> : null}
                </>
              ),
            },
            {
              id: 'documento',
              titolo: t('colonne.documento'),
              className: 'w-40 [overflow-wrap:anywhere]',
              cella: (s) => s.documento ?? <CellaVuota />,
            },
            {
              id: 'lotti',
              titolo: t('colonne.lotti'),
              className: 'w-[44%] tabular-nums',
              cella: lotti,
            },
            {
              id: 'operatore',
              titolo: t('colonne.operatore'),
              className: 'w-36',
              cella: (s) => s.operatore,
            },
          ]}
          riga={(s) => (
            <ContenutoRiga
              nome={t('intestazione', nomeDi(s))}
              dati={[
                s.citta,
                s.documento && t('documentoRiga', { documento: s.documento }),
                t('operatore', { nome: s.operatore }),
              ]}
            >
              <span className="text-sm [overflow-wrap:anywhere] text-neutro-900">{lotti(s)}</span>
            </ContenutoRiga>
          )}
          apri={(s, proprieta) => (
            <button
              type="button"
              aria-label={t('apriDi', nomeDi(s))}
              aria-haspopup="dialog"
              onClick={() => {
                apri(s);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
        />
      ) : null}
      {nuova && sede ? (
        <NuovaSpedizione
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuova(false);
          }}
          onSalvata={() => {
            setNuova(false);
            setEsito(t('salvata'));
          }}
        />
      ) : null}
      {scelta ? (
        <DettaglioSpedizione
          spedizione={scelta}
          onChiudi={() => {
            setScelta(null);
          }}
          onElimina={
            approva
              ? () => {
                  // Mai un pannello sopra l'altro: la conferma prende il posto del dettaglio.
                  elimina.reset();
                  setDaEliminare(scelta);
                  setScelta(null);
                }
              : undefined
          }
        />
      ) : null}
      {daEliminare ? (
        <PannelloConferma
          titolo={t('elimina')}
          descrizione={t('intestazione', nomeDi(daEliminare))}
          azione={t('elimina')}
          inCorso={elimina.isPending}
          errore={elimina.error}
          onChiudi={() => {
            setDaEliminare(null);
          }}
          onConferma={() => {
            elimina.mutate(daEliminare.id, {
              onSuccess: () => {
                setDaEliminare(null);
                setEsito(t('eliminata', nomeDi(daEliminare)));
              },
            });
          }}
        >
          <p>{t('confermaElimina', nomeDi(daEliminare))}</p>
        </PannelloConferma>
      ) : null}
    </ContenitorePagina>
  );
}
