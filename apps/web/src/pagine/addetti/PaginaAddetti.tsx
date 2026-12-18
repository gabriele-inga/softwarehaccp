import { COLONNE_CSV_ADDETTI, modelloCsv, type Addetto } from '@haccp/shared';
import {
  Badge,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAddetti, urlCsvAddetti } from '../../api/addetti.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga } from '../../componenti/elenco/azioni.js';
import { useImportaEsporta } from '../../componenti/csv/ImportaEsporta.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazionePersone } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { formattaData } from '../documenti/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { ModuloAddetto, NuovoResponsabile } from './ModuliAddetti.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/addetti');
const data = (iso: string) => formattaData(new Date(`${iso}T12:00:00`));

/**
 * F-019: addetti dell'azienda e storico dei Responsabili HACCP. F-270: addetti in elenco con barra
 * strumenti, Responsabile HACCP accanto, moduli nel pannello.
 */
export function PaginaAddetti() {
  const { t } = useTranslation('addetti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca, casella: tutti } = filtri;
  const elenco = useQuery(queryAddetti(tenantId, tutti));
  const contesto = useQuery(queryContesto(tenantId));
  const livello = contesto.data?.permessi.anagrafica.livello;
  const scrive = livello === 'scrittura' || livello === 'gestione';
  const sedi = useQuery(querySedi(tenantId));
  const [aperto, setAperto] = useState<Addetto | 'nuovo' | 'responsabile' | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  // F-282: «Importa» (solo chi può creare addetti) ed «Esporta», affiancati nella barra.
  const csv = useImportaEsporta({
    tenantId,
    esporta:
      livello === undefined || livello === 'nessuno'
        ? null
        : { nome: t('nomeCsv'), url: urlCsvAddetti(tenantId), spiegazione: t('spiegazioneCsv') },
    importa: scrive
      ? {
          percorso: '/addetti/importa',
          titolo: t('importa.titolo'),
          colonne: t('importa.colonne'),
          modello: modelloCsv(COLONNE_CSV_ADDETTI),
          fileModello: t('importa.fileModello'),
        }
      : null,
  });
  const nomeSede = (id: string) => sedi.data?.sedi.find((s) => s.id === id)?.nome ?? '';
  const nomiSedi = (a: Addetto) => a.sedi.map(nomeSede).filter(Boolean).join(', ');
  const nomeDi = (a: Addetto) => `${a.nome} ${a.cognome}`;
  const voci = elenco.data?.addetti.filter((a) =>
    contiene(cerca, [nomeDi(a), a.mansione, nomiSedi(a)]),
  );
  const responsabili = elenco.data?.responsabili ?? [];
  const apri = (p: Addetto | 'nuovo' | 'responsabile') => {
    setEsito(null);
    setAperto(p);
  };
  const chiudi = () => {
    setAperto(null);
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
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        filtri={
          <FiltroCasella
            etichetta={t('ancheCessati')}
            attivo={tutti}
            onCambia={(casella) => {
              filtri.cambia({ casella });
            }}
          />
        }
        filtriAttivi={tutti ? 1 : 0}
        azioni={[csv.azioni]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('spiegazioneNomina')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {csv.esito}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {elenco.isPending ? <AttesaElenco /> : null}
          {elenco.data?.addetti.length === 0 ? (
            <ElencoVuoto
              illustrazione={<IllustrazionePersone className="w-20 shrink-0 md:w-24" />}
              titolo={t('nessuno')}
              testo={t('vuoto')}
            />
          ) : voci?.length === 0 ? (
            <ElencoVuoto titolo={t('nessunoConRicerca')} testo={t('cambiaRicerca')} />
          ) : null}
          {voci && voci.length > 0 ? (
            <TabellaElenco
              etichetta={t('titolo')}
              voci={voci}
              chiave={(a) => a.id}
              colonne={[
                {
                  id: 'nome',
                  titolo: t('addetto'),
                  cella: (a) => (
                    <CellaNome
                      nome={a.attivo ? nomeDi(a) : `${nomeDi(a)} · ${t('cessato')}`}
                      sotto={a.utente ? t('conAccount', { nome: a.utente.nome }) : null}
                    />
                  ),
                },
                {
                  id: 'mansione',
                  titolo: t('colonne.mansione'),
                  cella: (a) => a.mansione ?? <CellaVuota />,
                },
                {
                  id: 'sedi',
                  titolo: t('colonne.sedi'),
                  cella: (a) => nomiSedi(a) || t('senzaSede'),
                },
              ]}
              riga={(a) => (
                <ContenutoRiga
                  nome={a.attivo ? nomeDi(a) : `${nomeDi(a)} · ${t('cessato')}`}
                  dati={[
                    a.mansione,
                    nomiSedi(a) || t('senzaSede'),
                    a.utente ? t('conAccount', { nome: a.utente.nome }) : null,
                  ]}
                />
              )}
              apribile={() => scrive}
              apri={(a, proprieta) => (
                <button
                  type="button"
                  aria-label={t('modifica', { nome: nomeDi(a) })}
                  onClick={() => {
                    apri(a);
                  }}
                  {...proprieta}
                />
              )}
              onApri={apri}
              azioni={
                scrive
                  ? (a, forma) =>
                      forma === 'righe' ? null : (
                        <AzioniRiga
                          nome={nomeDi(a)}
                          principali={[
                            {
                              id: 'modifica',
                              Icona: Pencil,
                              etichetta: t('modificaBreve'),
                              nome: t('modifica', { nome: nomeDi(a) }),
                              onScegli: () => {
                                apri(a);
                              },
                            },
                          ]}
                        />
                      )
                  : undefined
              }
            />
          ) : null}
        </div>
        {elenco.data ? (
          <Scheda role="region" aria-label={t('responsabili')}>
            <IntestazioneScheda titolo={t('responsabili')} />
            {responsabili.length === 0 ? (
              <p className="text-sm text-neutro-600">{t('nessunResponsabile')}</p>
            ) : (
              <ul className="-mx-4 flex flex-col divide-y divide-primario/10">
                {responsabili.map((r) => (
                  <li key={r.id} className="flex flex-col gap-0.5 px-4 py-2.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.addetto.nome}</span>
                      {r.al ? null : <Badge tono="info">{t('attuale')}</Badge>}
                    </span>
                    <span className="text-sm text-neutro-600">
                      {r.sedeId ? nomeSede(r.sedeId) : t('aziendale')}
                    </span>
                    <span className="text-sm text-neutro-600">
                      {r.al
                        ? t('periodo', { dal: data(r.dal), al: data(r.al) })
                        : t('inCarica', { dal: data(r.dal) })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {scrive ? (
              <Pulsante
                variante="secondario"
                onClick={() => {
                  apri('responsabile');
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                {t('nomina')}
              </Pulsante>
            ) : null}
          </Scheda>
        ) : null}
      </div>
      {aperto === 'responsabile' ? (
        <NuovoResponsabile
          tenantId={tenantId}
          addetti={elenco.data?.addetti ?? []}
          onChiudi={chiudi}
          onSalvato={() => {
            chiudi();
            setEsito(t('nominato'));
          }}
        />
      ) : aperto ? (
        <ModuloAddetto
          tenantId={tenantId}
          iniziale={aperto === 'nuovo' ? undefined : aperto}
          onChiudi={chiudi}
          onSalvato={(a) => {
            chiudi();
            setEsito(t('salvato', { nome: nomeDi(a) }));
          }}
        />
      ) : null}
      {csv.pannello}
    </ContenitorePagina>
  );
}
