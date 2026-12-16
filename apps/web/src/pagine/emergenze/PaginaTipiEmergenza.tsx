import { PROPOSTE_TIPI_EMERGENZA, type TipoEmergenza } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryTipiEmergenza } from '../../api/emergenze.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { ModuloTipoEmergenza } from './ModuloTipoEmergenza.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/emergenze/tipi');

/**
 * F-209: tipi di emergenza dell'azienda (passi, contatti, gravità, chi avvisare). F-270: elenco
 * con barra strumenti, «Nuovo tipo» e modifica nel pannello.
 */
export function PaginaTipiEmergenza() {
  const { t } = useTranslation('emergenze');
  const { t: tr } = useTranslation('invito');
  const { tenantId } = rotta.useParams();
  const tipi = useQuery(queryTipiEmergenza(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  // Lo stesso permesso che chiede l'api per creare e modificare.
  const configura = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const [aperto, setAperto] = useState<TipoEmergenza | 'nuovo' | null>(null);
  const [salvato, setSalvato] = useState(false);
  const elenco = tipi.data?.tipi;
  const nomi = new Set(elenco?.map((x) => x.nome));
  const avvisati = (x: TipoEmergenza) => x.ruoliAvviso.map((r) => tr(`ruoli.${r}`)).join(', ');
  const voci = elenco?.filter((x) => contiene(cerca, [x.nome, x.descrizione, x.contatti]));
  const apri = (x: TipoEmergenza | 'nuovo') => {
    setSalvato(false);
    setAperto(x);
  };
  const stato = (x: TipoEmergenza) =>
    x.attivo ? (
      <Badge tono="successo">{t('tipi.attivo')}</Badge>
    ) : (
      <Badge tono="neutro">{t('tipi.disattivo')}</Badge>
    );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('tipi.titolo')}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/emergenze" params={{ tenantId }} />}
          />
        }
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('tipi.conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          configura ? (
            <Pulsante
              onClick={() => {
                apri('nuovo');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('tipi.nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('tipi.cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        aiuto={
          <Aiuto argomento={t('tipi.titolo')}>
            <p>{t('tipi.spiegazione')}</p>
          </Aiuto>
        }
      />
      {salvato ? <AvvisoOk>{t('tipi.salvato')}</AvvisoOk> : null}
      {tipi.error ? <AvvisoErrore errore={tipi.error} /> : null}
      {tipi.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto
          titolo={elenco?.length === 0 ? t('tipi.nessuno') : t('tipi.nessunoConRicerca')}
          testo={
            elenco?.length === 0
              ? t(configura ? 'tipi.vuoto' : 'tipi.vuotoLettura')
              : t('tipi.cambiaRicerca')
          }
        />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('tipi.titolo')}
          idProva="tipo-emergenza"
          voci={voci}
          chiave={(x) => x.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('tipi.colonne.tipo'),
              cella: (x) => <CellaNome nome={x.nome} sotto={x.descrizione} />,
            },
            {
              id: 'passi',
              titolo: t('passi'),
              className: 'w-28',
              cella: (x) => t('tipi.numeroPassi', { count: x.passi.length }),
            },
            {
              id: 'contatti',
              titolo: t('contatti'),
              cella: (x) =>
                x.contatti ? (
                  <span className="[overflow-wrap:anywhere] whitespace-pre-line">{x.contatti}</span>
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'ruoli',
              titolo: t('tipi.ruoli'),
              cella: (x) => avvisati(x) || <CellaVuota />,
            },
            { id: 'stato', titolo: t('tipi.colonne.stato'), className: 'w-32', cella: stato },
          ]}
          riga={(x) => (
            <ContenutoRiga
              nome={x.nome}
              stato={x.attivo ? null : stato(x)}
              dati={[t('tipi.numeroPassi', { count: x.passi.length }), avvisati(x)]}
            />
          )}
          apribile={() => configura}
          apri={(x, proprieta) => (
            <button
              type="button"
              aria-label={t('tipi.modifica', { nome: x.nome })}
              onClick={() => {
                apri(x);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={(x, forma) =>
            // Sul telefono ripeterebbe il tocco sulla riga.
            configura && forma === 'tabella' ? (
              <AzioniRiga
                nome={x.nome}
                principali={[
                  {
                    id: 'modifica',
                    Icona: Pencil,
                    etichetta: t('tipi.modificaBreve'),
                    nome: t('tipi.modifica', { nome: x.nome }),
                    onScegli: () => {
                      apri(x);
                    },
                  },
                ]}
              />
            ) : null
          }
        />
      ) : null}
      {aperto ? (
        <ModuloTipoEmergenza
          tenantId={tenantId}
          tipo={aperto === 'nuovo' ? undefined : aperto}
          proposte={PROPOSTE_TIPI_EMERGENZA.filter((p) => !nomi.has(p.nome))}
          onChiudi={() => {
            setAperto(null);
          }}
          onSalvato={() => {
            setAperto(null);
            setSalvato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
