import { COLONNE_CSV_CLIENTI_SPEDIZIONI, modelloCsv, type ClienteSpedizioni } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Pencil, Plus, Power, PowerOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  queryClientiSpedizioni,
  urlCsvClientiSpedizioni,
  useClientiSpedizioni,
} from '../../api/spedizioni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { useImportaEsporta } from '../../componenti/csv/ImportaEsporta.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazionePersone } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { SottotitoloElenco } from '../lotti/comune-elenco.js';
import { ricercaClientiSpedizioni, type RicercaClientiSpedizioni } from '../lotti/ricerca.js';
import { ModuloCliente, SchedaCliente } from './ModuloCliente.js';

const rotta = getRouteApi('/t/$tenantId/spedizioni/clienti');

/**
 * F-205: clienti delle spedizioni (anagrafica aziendale, contatti per i richiami). F-270: elenco a
 * tutta larghezza con la barra strumenti; «Nuovo cliente» e la modifica nel pannello laterale.
 */
export function PaginaClientiSpedizioni() {
  const { t } = useTranslation('clientiSpedizioni');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaClientiSpedizioni>(rotta.useSearch());
  const cambia = (nuovi: { cerca?: string; disattivati?: boolean }) => {
    const puliti = ricercaClientiSpedizioni({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const contesto = useQuery(queryContesto(tenantId));
  const tutti = filtri.disattivati ?? false;
  const cerca = filtri.cerca?.trim().slice(0, 80) || undefined;
  const elenco = useQuery({
    ...queryClientiSpedizioni(tenantId, { cerca, tutti }),
    placeholderData: (prima, query) => (query?.queryKey[1] === tenantId ? prima : undefined),
  });
  const { modifica } = useClientiSpedizioni(tenantId);
  const livello = contesto.data?.permessi.anagrafica.livello ?? 'nessuno';
  const scrive = livello === 'scrittura' || livello === 'gestione';
  /** `nuovo`, il cliente aperto o nessun pannello. */
  const [aperto, setAperto] = useState<'nuovo' | ClienteSpedizioni | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  // F-279: «Importa» (solo chi può creare clienti) ed «Esporta», affiancati nella barra.
  const csv = useImportaEsporta({
    tenantId,
    esporta:
      livello === 'nessuno'
        ? null
        : {
            nome: t('nomeCsv'),
            url: urlCsvClientiSpedizioni(tenantId),
            spiegazione: t('spiegazioneCsv'),
          },
    importa: scrive
      ? {
          percorso: '/clienti-spedizioni/importa',
          titolo: t('importa.titolo'),
          colonne: t('importa.colonne'),
          modello: modelloCsv(COLONNE_CSV_CLIENTI_SPEDIZIONI),
          fileModello: t('importa.fileModello'),
        }
      : null,
  });

  const clienti = elenco.data?.clienti;
  const apri = (c: 'nuovo' | ClienteSpedizioni) => {
    setEsito(null);
    setAperto(c);
  };
  const chiudi = () => {
    setAperto(null);
  };
  const luogo = (c: ClienteSpedizioni) =>
    [c.indirizzo, [c.cap, c.citta].filter(Boolean).join(' '), c.provincia, c.nazione]
      .filter(Boolean)
      .join(', ');
  const contatti = (c: ClienteSpedizioni) =>
    [c.referente, c.email, c.telefono].filter(Boolean).join(' · ');
  const stato = (c: ClienteSpedizioni) =>
    c.attivo ? null : <Badge tono="neutro">{t('disattivato')}</Badge>;
  const nomeApri = (c: ClienteSpedizioni) =>
    t(scrive ? 'modificaDi' : 'apriDi', { nome: c.ragioneSociale });
  const attiva = (c: ClienteSpedizioni): Azione => ({
    id: 'attivo',
    Icona: c.attivo ? PowerOff : Power,
    etichetta: c.attivo ? t('disattiva') : t('riattiva'),
    nome: t(c.attivo ? 'disattivaDi' : 'riattivaDi', { nome: c.ragioneSociale }),
    spiegazione: c.attivo ? t('spiegazioneDisattiva') : t('spiegazioneRiattiva'),
    disattivata: modifica.isPending,
    onScegli: () => {
      setEsito(null);
      modifica.mutate(
        { id: c.id, attivo: !c.attivo },
        {
          onSuccess: () => {
            setEsito(t(c.attivo ? 'disattivatoOk' : 'riattivatoOk', { nome: c.ragioneSociale }));
          },
        },
      );
    },
  });

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <SottotitoloElenco
            conteggio={clienti ? t('conteggio', { count: clienti.length }) : null}
          />
        }
        azioni={
          scrive ? (
            <Pulsante
              onClick={() => {
                apri('nuovo');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {csv.esito}
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (v) => {
            cambia({ cerca: v });
          },
        }}
        filtri={
          <FiltroCasella
            etichetta={t('mostraDisattivati')}
            attivo={tutti}
            onCambia={(disattivati) => {
              cambia({ disattivati });
            }}
          />
        }
        filtriAttivi={tutti ? 1 : 0}
        azioni={[csv.azioni]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      {elenco.isPending ? <AttesaElenco /> : null}
      {clienti?.length === 0 ? (
        cerca ? (
          <ElencoVuoto titolo={t('nessunoFiltro')} testo={t('senzaRisultati')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazionePersone className="w-20 shrink-0 md:w-24" />}
            titolo={t('nessuno')}
            testo={scrive ? `${t('vuoto')} ${t('invito')}` : t('vuoto')}
          />
        )
      ) : null}
      {clienti && clienti.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          idProva="cliente-spedizioni"
          voci={clienti}
          chiave={(c) => c.id}
          colonne={[
            {
              id: 'cliente',
              titolo: t('colonne.cliente'),
              className: 'w-[26%]',
              cella: (c) => (
                <CellaNome
                  nome={
                    // Chi scrive apre la modifica dalla matita a destra: qui un secondo pulsante
                    // con lo stesso nome sarebbe un doppione per i lettori di schermo.
                    scrive ? (
                      c.ragioneSociale
                    ) : (
                      <button
                        type="button"
                        className={classeApriInTabella}
                        aria-label={nomeApri(c)}
                        aria-haspopup="dialog"
                        onClick={() => {
                          apri(c);
                        }}
                      >
                        {c.ragioneSociale}
                      </button>
                    )
                  }
                  sotto={
                    c.partitaIva || !c.attivo ? (
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                        {c.partitaIva}
                        {stato(c)}
                      </span>
                    ) : null
                  }
                />
              ),
            },
            {
              id: 'indirizzo',
              titolo: t('colonne.indirizzo'),
              cella: (c) => luogo(c) || <CellaVuota />,
            },
            {
              id: 'contatti',
              titolo: t('colonne.contatti'),
              className: 'w-[30%] [overflow-wrap:anywhere]',
              cella: (c) => contatti(c) || <CellaVuota />,
            },
            {
              id: 'spedizioni',
              titolo: t('colonne.spedizioni'),
              className: 'w-28 text-right tabular-nums',
              cella: (c) => c.spedizioni,
            },
          ]}
          riga={(c) => (
            <ContenutoRiga
              nome={c.ragioneSociale}
              stato={stato(c)}
              dati={[luogo(c), contatti(c), c.partitaIva, t('spedizioni', { count: c.spedizioni })]}
            />
          )}
          apri={(c, proprieta) => (
            <button
              type="button"
              aria-label={nomeApri(c)}
              aria-haspopup="dialog"
              onClick={() => {
                apri(c);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          {...(scrive
            ? {
                azioni: (c: ClienteSpedizioni, forma: 'tabella' | 'righe') => (
                  <AzioniRiga
                    nome={c.ragioneSociale}
                    principali={[
                      // Sul telefono tutta la riga apre già la modifica.
                      ...(forma === 'tabella'
                        ? [
                            {
                              id: 'modifica',
                              Icona: Pencil,
                              etichetta: t('modifica'),
                              nome: t('modificaDi', { nome: c.ragioneSociale }),
                              onScegli: () => {
                                apri(c);
                              },
                            },
                          ]
                        : []),
                      attiva(c),
                    ]}
                  />
                ),
              }
            : {})}
        />
      ) : null}
      {aperto === 'nuovo' || (aperto && scrive) ? (
        <ModuloCliente
          key={aperto === 'nuovo' ? 'nuovo' : aperto.id}
          tenantId={tenantId}
          cliente={aperto === 'nuovo' ? null : aperto}
          onChiudi={chiudi}
          onSalvato={() => {
            chiudi();
            setEsito(t('salvato'));
          }}
        />
      ) : aperto ? (
        <SchedaCliente cliente={aperto} onChiudi={chiudi} />
      ) : null}
      {csv.pannello}
    </ContenitorePagina>
  );
}
