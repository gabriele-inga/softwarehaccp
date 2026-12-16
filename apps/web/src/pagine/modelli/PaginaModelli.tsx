import { TIPI_MODELLO, type ModelloRegistro } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryModelli } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { AttesaElenco, ElencoVuoto, TabellaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneModelli } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { EditorModello } from './EditorModello.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/modelli');

/**
 * F-027: modelli di registro dell'azienda ("altri controlli configurabili"): elenco, nuovo
 * modello personalizzato e modifica (nuova versione) con anteprima del form di compilazione.
 * F-270: elenco con barra strumenti, editor nel pannello largo.
 */
export function PaginaModelli() {
  const { t } = useTranslation('modelli');
  const { tenantId } = rotta.useParams();
  const modelli = useQuery(queryModelli(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const tipo = TIPI_MODELLO.find((x) => x === filtri.stato) ?? '';
  const [aperto, setAperto] = useState<ModelloRegistro | 'nuovo' | null>(null);
  const [salvato, setSalvato] = useState(false);
  const tutti = modelli.data?.modelli;
  const tipiUsati = TIPI_MODELLO.filter((x) => tutti?.some((m) => m.tipo === x));
  const voci = tutti?.filter(
    (m) =>
      (tipo === '' || m.tipo === tipo) && contiene(cerca, [m.nome, t(`tipiModello.${m.tipo}`)]),
  );
  const apri = (m: ModelloRegistro | 'nuovo') => {
    setSalvato(false);
    setAperto(m);
  };
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci ? t('conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          gestione ? (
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
        filtri={
          <FiltroBarra etichetta={t('tipoModello')}>
            <Selezione
              className="md:w-56"
              value={tipo}
              onChange={(e) => {
                filtri.cambia({ stato: e.target.value });
              }}
            >
              <option value="">{t('tuttiITipi')}</option>
              {tipiUsati.map((x) => (
                <option key={x} value={x}>
                  {t(`tipiModello.${x}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={tipo ? 1 : 0}
        onTogliFiltri={() => {
          filtri.cambia({ stato: '' });
        }}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('nuovaVersione')}</p>
          </Aiuto>
        }
      />
      {salvato ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {modelli.error ? <AvvisoErrore errore={modelli.error} /> : null}
      {modelli.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneModelli className="w-20 shrink-0 md:w-24" />}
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
          chiave={(m) => m.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.modello'),
              className: 'w-72',
              cella: (m) => <CellaNome nome={m.nome} />,
            },
            {
              id: 'tipo',
              titolo: t('tipoModello'),
              className: 'w-56',
              cella: (m) => t(`tipiModello.${m.tipo}`),
            },
            {
              id: 'campi',
              titolo: t('colonne.campi'),
              cella: (m) => (
                <span className="line-clamp-2 text-neutro-600">
                  {m.campi.map((c) => c.etichetta).join(', ')}
                </span>
              ),
            },
            {
              id: 'versione',
              titolo: t('colonne.versione'),
              className: 'w-48',
              cella: (m) => (
                <>
                  <span className="block tabular-nums">{t('versione', { n: m.versione })}</span>
                  {m.template ? (
                    <span className="block text-neutro-600">{t('daTemplate')}</span>
                  ) : null}
                </>
              ),
            },
          ]}
          riga={(m) => (
            <ContenutoRiga
              nome={m.nome}
              dati={[
                t(`tipiModello.${m.tipo}`),
                t('versione', { n: m.versione }),
                t('campiN', { count: m.campi.length }),
                m.template ? t('daTemplate') : null,
              ]}
            />
          )}
          apribile={() => gestione}
          apri={(m, proprieta) => (
            <button
              type="button"
              aria-label={t('modifica', { nome: m.nome })}
              onClick={() => {
                apri(m);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          azioni={
            gestione
              ? (m, forma) =>
                  forma === 'righe' ? null : (
                    <AzioniRiga
                      nome={m.nome}
                      principali={[
                        {
                          id: 'modifica',
                          Icona: Pencil,
                          etichetta: t('modificaBreve'),
                          nome: t('modifica', { nome: m.nome }),
                          spiegazione: t('spiegazioneModifica'),
                          onScegli: () => {
                            apri(m);
                          },
                        },
                      ]}
                    />
                  )
              : undefined
          }
        />
      ) : null}
      {aperto ? (
        <EditorModello
          tenantId={tenantId}
          iniziale={aperto === 'nuovo' ? undefined : aperto}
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
