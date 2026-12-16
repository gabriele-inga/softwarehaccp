import type { VoceRegistroEtichette } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Printer, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryRegistroEtichette } from '../../api/etichette-interne.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { AttesaElenco, ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneStampa } from '../../componenti/illustrazioni/index.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';
import { dataBreve, dataOra } from './date.js';
import { Foglio, type Stampata } from './Foglio.js';
import { ImpostazioniEtichetta } from './ImpostazioniEtichetta.js';
import { ModuloRistampa } from './ModuloRistampa.js';
import { StampaEtichette } from './StampaEtichette.js';

const rotta = getRouteApi('/t/$tenantId/etichette-interne');

/**
 * F-103: etichette interne delle preparazioni della sede corrente, stampate dal browser e
 * registrate (docs/ricerche/F-103-etichette-interne.md). Durata e conservazione vengono dalla
 * ricetta; senza, l'etichetta ha lo spazio da compilare a mano. F-270: in pagina il registro
 * delle stampe; stampa, ristampa e impostazioni dell'etichetta nel pannello laterale.
 */
export function PaginaEtichetteInterne() {
  const { t } = useTranslation('etichetteInterne');
  const tf = useTranslation('formatiStampa').t;
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { preparazione, ...ricerca } = rotta.useSearch();
  const filtri = useRicercaElenco(ricerca, ({ cerca: scritta }) => {
    void navigate({
      search: (prima) => ({ ...prima, cerca: scritta }),
      replace: true,
    });
  });
  const { cerca } = filtri;
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  const configura = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const registro = useQuery({
    ...queryRegistroEtichette(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  // Con la preparazione nell'indirizzo (dall'elenco delle preparazioni) si stampa subito.
  const [stampa, setStampa] = useState(preparazione !== undefined);
  const [impostazioni, setImpostazioni] = useState(false);
  const [ristampa, setRistampa] = useState<VoceRegistroEtichette | null>(null);
  // F-145: un solo foglio da stampare alla volta (stampa nuova o ristampa dal registro).
  const [foglio, setFoglio] = useState<Stampata | null>(null);

  const tutte = registro.data?.etichette;
  const voci = tutte?.filter((e) => contiene(cerca, [e.nome, e.lottoInterno, e.operatore]));
  const scadenza = (e: VoceRegistroEtichette) => (e.scadenza ? dataBreve(e.scadenza) : t('aMano'));
  const stampata = (s: Stampata) => {
    setStampa(false);
    setRistampa(null);
    setFoglio(s);
  };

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
          scrive && sede ? (
            <Pulsante
              onClick={() => {
                setStampa(true);
              }}
            >
              <Printer aria-hidden="true" className="size-4" />
              {t('stampaEtichette')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: cerca,
          onCambia: (x) => {
            filtri.cambia({ cerca: x });
          },
        }}
        azioni={[
          configura
            ? [
                {
                  id: 'impostazioni',
                  Icona: Settings2,
                  etichetta: t('impostazioni'),
                  spiegazione: t('spiegazioneImpostazioni'),
                  onScegli: () => {
                    setImpostazioni(true);
                  },
                },
              ]
            : [],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {foglio && foglio.e.sedeId === sede?.id ? (
        <Foglio
          key={foglio.e.id}
          tenantId={tenantId}
          {...foglio}
          scrive={scrive}
          onStampata={setFoglio}
        />
      ) : null}
      {registro.error ? <AvvisoErrore errore={registro.error} /> : null}
      {sede && registro.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneStampa className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessunaStampa')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConRicerca')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('registro')}
          idProva="etichette-stampate"
          voci={voci}
          chiave={(e) => e.id}
          colonne={[
            {
              id: 'quando',
              titolo: t('colonne.quando'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (e) => dataOra(e.stampataIl),
            },
            {
              id: 'nome',
              titolo: t('colonne.nome'),
              cella: (e) => (
                <CellaNome nome={e.nome} sotto={t('etichetta.lotto', { lotto: e.lottoInterno })} />
              ),
            },
            {
              id: 'copie',
              titolo: t('colonne.copie'),
              className: 'w-44 tabular-nums',
              cella: (e) => (
                <span className="flex flex-wrap items-center gap-2">
                  {t('numeroEtichette', { count: e.copie })}
                  {e.ristampaDi ? <Badge>{tf('ristampa.breve')}</Badge> : null}
                </span>
              ),
            },
            {
              id: 'scadenza',
              titolo: t('colonne.scadenza'),
              className: 'w-44 whitespace-nowrap tabular-nums',
              cella: scadenza,
            },
            {
              id: 'operatore',
              titolo: t('colonne.operatore'),
              className: 'w-40',
              cella: (e) => e.operatore,
            },
          ]}
          riga={(e) => (
            <ContenutoRiga
              nome={e.nome}
              stato={e.ristampaDi ? <Badge>{tf('ristampa.breve')}</Badge> : null}
              dati={[
                t('rigaStampa', {
                  quando: dataOra(e.stampataIl),
                  scadenza: scadenza(e),
                  operatore: e.operatore,
                }),
              ]}
            >
              <span className="text-sm text-neutro-900">
                {[
                  t('etichetta.lotto', { lotto: e.lottoInterno }),
                  t('numeroEtichette', { count: e.copie }),
                ].join(' · ')}
              </span>
            </ContenutoRiga>
          )}
          {...(scrive
            ? {
                azioni: (e: VoceRegistroEtichette) => (
                  <AzioniRiga
                    nome={e.nome}
                    principali={[
                      {
                        id: 'ristampa',
                        Icona: Printer,
                        etichetta: tf('ristampa.apri'),
                        nome: tf('ristampa.apriDi', {
                          nome: e.nome,
                          quando: dataOra(e.stampataIl),
                        }),
                        spiegazione: tf('ristampa.spiegazione'),
                        onScegli: () => {
                          setRistampa(e);
                        },
                      },
                    ]}
                  />
                ),
              }
            : {})}
        />
      ) : null}
      {stampa && sede ? (
        <StampaEtichette
          key={sede.id}
          tenantId={tenantId}
          sedeId={sede.id}
          iniziale={preparazione ?? ''}
          scrive={scrive}
          onStampata={stampata}
          onChiudi={() => {
            setStampa(false);
          }}
        />
      ) : null}
      {ristampa && sede ? (
        <ModuloRistampa
          key={ristampa.id}
          tenantId={tenantId}
          sedeId={sede.id}
          voce={ristampa}
          onStampata={stampata}
          onChiudi={() => {
            setRistampa(null);
          }}
        />
      ) : null}
      {impostazioni ? (
        <ImpostazioniEtichetta
          tenantId={tenantId}
          onChiudi={() => {
            setImpostazioni(false);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
