import {
  schemaDispositivo,
  schemaDispositivoCreato,
  schemaElencoDispositivi,
  type Dispositivo,
} from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Plus, Unplug } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloConferma } from '../../componenti/elenco/PannelloConferma.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { formattaData } from '../documenti/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/dispositivi');

/**
 * F-022: dispositivi condivisi (tablet) delle sedi: abbinamento con codice e revoca. F-270: elenco
 * con barra strumenti, «Nuovo dispositivo» nel pannello, il codice da digitare resta in pagina.
 */
export function PaginaDispositivi() {
  const { t } = useTranslation('dispositivo');
  const { tenantId } = rotta.useParams();
  const queryClient = useQueryClient();
  const { sede } = useSedeCorrente(tenantId);
  const sedi = useQuery(querySedi(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.utenti.livello === 'gestione';
  const base = `/t/${encodeURIComponent(tenantId)}`;
  const chiave = ['t', tenantId, 'dispositivi'] as const;
  const elenco = useQuery({
    queryKey: chiave,
    queryFn: ({ signal }) => api.get(`${base}/dispositivi`, schemaElencoDispositivi, signal),
  });
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const [nuovo, setNuovo] = useState(false);
  const [nome, setNome] = useState('');
  const [tentato, setTentato] = useState(false);
  const [daRevocare, setDaRevocare] = useState<Dispositivo | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const crea = useMutation({
    mutationFn: () =>
      api.post(
        `${base}/sedi/${encodeURIComponent(sede?.id ?? '')}/dispositivi`,
        { nome: nome.trim() },
        schemaDispositivoCreato,
      ),
    onSuccess: async () => {
      setNuovo(false);
      await queryClient.invalidateQueries({ queryKey: chiave });
    },
  });
  const revoca = useMutation({
    mutationFn: (id: string) =>
      api.post(
        `${base}/dispositivi/${encodeURIComponent(id)}/revoca`,
        undefined,
        schemaDispositivo,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave }),
  });
  const nomeSede = (id: string) => sedi.data?.sedi.find((s) => s.id === id)?.nome ?? '';
  const tutti = elenco.data?.dispositivi;
  const voci = tutti?.filter((d) => contiene(cerca, [d.nome, nomeSede(d.sedeId)]));
  const ultimo = (d: Dispositivo) =>
    d.ultimoAccessoIl ? formattaData(new Date(d.ultimoAccessoIl)) : null;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titoloGestione')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          gestione && sede ? (
            <Pulsante
              onClick={() => {
                crea.reset();
                setNome('');
                setTentato(false);
                setEsito(null);
                setNuovo(true);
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
          <Aiuto argomento={t('titoloGestione')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {crea.data ? (
        <Avviso tono="successo" role="status">
          <div className="flex flex-col gap-1">
            <span>{t('codiceDaDigitare')}</span>
            <span className="font-mono text-3xl font-bold tracking-widest">{crea.data.codice}</span>
            <span className="text-sm">
              {t('scade', {
                ora: new Date(crea.data.codiceScadeIl).toLocaleTimeString('it-IT', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              })}
            </span>
          </div>
        </Avviso>
      ) : null}
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunDispositivo')} testo={t('spiegazione')} />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoConRicerca')} testo={t('cambiaRicerca')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titoloGestione')}
          voci={voci}
          chiave={(d) => d.id}
          colonne={[
            { id: 'nome', titolo: t('nome'), cella: (d) => <CellaNome nome={d.nome} /> },
            { id: 'sede', titolo: t('sede'), cella: (d) => nomeSede(d.sedeId) },
            {
              id: 'stato',
              titolo: t('stato'),
              className: 'w-40',
              cella: (d) => t(`stati.${d.stato}`),
            },
            {
              id: 'ultimo',
              titolo: t('colonnaUltimoAccesso'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (d) => ultimo(d) ?? <CellaVuota />,
            },
          ]}
          riga={(d) => (
            <ContenutoRiga
              nome={d.nome}
              dati={[
                nomeSede(d.sedeId),
                t(`stati.${d.stato}`),
                d.ultimoAccessoIl ? t('ultimoAccesso', { data: ultimo(d) ?? '' }) : null,
              ]}
            />
          )}
          azioni={
            gestione
              ? (d) =>
                  d.stato === 'revocato' ? null : (
                    <AzioniRiga
                      nome={d.nome}
                      principali={[
                        {
                          id: 'revoca',
                          Icona: Unplug,
                          etichetta: t('revocaBreve'),
                          nome: t('revoca', { nome: d.nome }),
                          spiegazione: t('spiegazioneRevoca'),
                          onScegli: () => {
                            revoca.reset();
                            setEsito(null);
                            setDaRevocare(d);
                          },
                        },
                      ]}
                    />
                  )
              : undefined
          }
        />
      ) : null}
      {nuovo && sede ? (
        <PannelloModulo
          titolo={t('nuovo')}
          descrizione={t('perSede', { sede: sede.nome })}
          onChiudi={() => {
            setNuovo(false);
          }}
          onInvia={() => {
            setTentato(true);
            if (nome.trim()) crea.mutate();
          }}
          azione={t('crea')}
          azioneInCorso={t('attendere')}
          inCorso={crea.isPending}
          avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
        >
          <Campo
            etichetta={t('nome')}
            aiuto={t('aiutoNome')}
            data-autofocus=""
            value={nome}
            maxLength={80}
            errori={tentato && !nome.trim() ? [t('nomeObbligatorio')] : undefined}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
        </PannelloModulo>
      ) : null}
      {daRevocare ? (
        <PannelloConferma
          titolo={t('revocaBreve')}
          descrizione={daRevocare.nome}
          azione={t('revocaBreve')}
          inCorso={revoca.isPending}
          errore={revoca.error}
          onChiudi={() => {
            setDaRevocare(null);
          }}
          onConferma={() => {
            revoca.mutate(daRevocare.id, {
              onSuccess: () => {
                setDaRevocare(null);
                setEsito(t('revocatoEsito', { nome: daRevocare.nome }));
              },
            });
          }}
        >
          <p>{t('confermaRevoca', { nome: daRevocare.nome })}</p>
        </PannelloConferma>
      ) : null}
    </ContenitorePagina>
  );
}
