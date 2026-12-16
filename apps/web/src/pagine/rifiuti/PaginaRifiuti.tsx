import type { ContenitoreRifiuti } from '@haccp/shared';
import { ContenitorePagina, IndicatoreStato, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarClock, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryRifiuti } from '../../api/rifiuti.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { ModuloContenitore } from './ModuloContenitore.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/rifiuti');

/**
 * F-224: contenitori dei rifiuti della sede corrente, ognuno con il suo registro. F-270: elenco con
 * barra strumenti, «Nuovo contenitore» e modifica nel pannello.
 */
export function PaginaRifiuti() {
  const { t } = useTranslation('rifiuti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const elenco = useQuery({
    ...queryRifiuti(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const [aperto, setAperto] = useState<ContenitoreRifiuti | 'nuovo' | null>(null);
  const [salvato, setSalvato] = useState(false);
  const contenitori = elenco.data?.contenitori;
  const voci = contenitori?.filter((c) =>
    contiene(cerca, [c.nome, c.locale, c.tipoRifiuto, c.deposito]),
  );
  const nomeDi = (c: ContenitoreRifiuti) => [c.nome, c.locale].filter(Boolean).join(' · ');
  const apri = (c: ContenitoreRifiuti | 'nuovo') => {
    setSalvato(false);
    setAperto(c);
  };
  const stato = (c: ContenitoreRifiuti) =>
    !c.attivo ? (
      <IndicatoreStato stato="attenzione">{t('disattivato')}</IndicatoreStato>
    ) : c.configurato ? (
      <IndicatoreStato stato="ok">{t('configurato')}</IndicatoreStato>
    ) : (
      <IndicatoreStato stato="attenzione">{t('daConfigurare')}</IndicatoreStato>
    );
  const chiudibile = (c: ContenitoreRifiuti) =>
    c.chiudibile === null ? null : c.chiudibile ? t('chiudibileSi') : t('chiudibileNo');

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
                apri('nuovo');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('spiegazioneFrequenza')}</p>
          </Aiuto>
        }
      />
      {salvato ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {voci?.length === 0 ? (
        <ElencoVuoto
          titolo={contenitori?.length === 0 ? t('nessuno') : t('nessunoConRicerca')}
          testo={contenitori?.length === 0 ? t('vuoto') : t('cambiaRicerca')}
        />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(c) => c.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.contenitore'),
              cella: (c) => <CellaNome nome={nomeDi(c)} sotto={c.note} />,
            },
            {
              id: 'tipo',
              titolo: t('colonne.tipo'),
              cella: (c) => c.tipoRifiuto || <CellaVuota />,
            },
            {
              id: 'deposito',
              titolo: t('colonne.deposito'),
              cella: (c) => c.deposito || <CellaVuota />,
            },
            {
              id: 'chiudibile',
              titolo: t('colonne.chiusura'),
              className: 'w-36',
              cella: (c) => chiudibile(c) ?? <CellaVuota />,
            },
            { id: 'stato', titolo: t('colonne.frequenza'), className: 'w-56', cella: stato },
          ]}
          riga={(c) => (
            <ContenutoRiga nome={nomeDi(c)} stato={stato(c)}>
              {c.tipoRifiuto ? (
                <span className="text-sm">{t('conTipo', { tipo: c.tipoRifiuto })}</span>
              ) : null}
              {c.deposito ? (
                <span className="text-sm">{t('conDeposito', { deposito: c.deposito })}</span>
              ) : null}
              {chiudibile(c) ? (
                <span className="text-sm text-neutro-600">{chiudibile(c)}</span>
              ) : null}
              {c.note ? <span className="text-sm text-neutro-600">{c.note}</span> : null}
            </ContenutoRiga>
          )}
          apribile={() => gestione}
          apri={(c, proprieta) => (
            <button
              type="button"
              aria-label={t('modifica', { nome: c.nome })}
              onClick={() => {
                apri(c);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={(c, forma) =>
            sede ? (
              <AzioniRiga
                nome={nomeDi(c)}
                principali={[
                  ...(gestione && forma === 'tabella'
                    ? [
                        {
                          id: 'modifica',
                          Icona: Pencil,
                          etichetta: t('modificaBreve'),
                          nome: t('modifica', { nome: c.nome }),
                          onScegli: () => {
                            apri(c);
                          },
                        },
                      ]
                    : []),
                  {
                    id: 'frequenza',
                    Icona: CalendarClock,
                    etichetta: t('frequenzaBreve'),
                    nome: t('frequenza', { nome: c.nome }),
                    spiegazione: t('spiegazioneFrequenzaPunto'),
                    collegamento: (
                      <Link
                        to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                        params={{ tenantId, sedeId: sede.id, puntoId: c.puntoId }}
                      />
                    ),
                  },
                ]}
              />
            ) : null
          }
        />
      ) : null}
      {aperto && sede ? (
        <ModuloContenitore
          tenantId={tenantId}
          sedeId={sede.id}
          contenitore={aperto === 'nuovo' ? undefined : aperto}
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
