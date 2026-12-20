import {
  COLONNE_CSV_MATERIE_PRIME,
  modelloCsv,
  schemaElencoFornitori,
  type MateriaPrima,
} from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, getRouteApi } from '@tanstack/react-router';
import { Pencil, Plus, Power, PowerOff, Salad } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { queryMateriePrime, urlCsvMateriePrime, useMateriePrime } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { useImportaEsporta } from '../../componenti/csv/ImportaEsporta.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { SottotitoloElenco } from './comune-elenco.js';
import { ModificaDurata, NuovaMateriaPrima } from './ModuliMateriaPrima.js';
import { contiene, ricercaMateriePrime, type RicercaMateriePrime } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/materie-prime');

/**
 * F-139: anagrafica delle materie prime (nessun elenco precaricato). F-270: elenco a tutta
 * larghezza con la barra strumenti; «Nuova materia prima» e la durata (F-241) nel pannello.
 */
export function PaginaMateriePrime() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaMateriePrime>(rotta.useSearch());
  const cambia = (nuovi: { cerca?: string; disattivate?: boolean }) => {
    const puliti = ricercaMateriePrime({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const contesto = useQuery(queryContesto(tenantId));
  const disattivate = filtri.disattivate ?? false;
  const materie = useQuery(queryMateriePrime(tenantId, disattivate));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );
  // I fornitori servono al modulo della nuova materia e alla loro colonna: chi non scrive
  // l'anagrafica (es. il Dipendente) non li chiede, altrimenti riceverebbe 403 (issue #186).
  const fornitori = useQuery({
    queryKey: ['t', tenantId, 'fornitori', 'attivi'],
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/fornitori`, schemaElencoFornitori, signal),
    enabled: scrive,
  });
  const { modifica } = useMateriePrime(tenantId);
  // F-283: «Importa» (solo chi può creare materie prime) ed «Esporta», affiancati nella barra.
  // L'export contiene i nomi dei fornitori: serve almeno la lettura dell'anagrafica.
  const csv = useImportaEsporta({
    tenantId,
    esporta:
      (contesto.data?.permessi.anagrafica.livello ?? 'nessuno') === 'nessuno'
        ? null
        : {
            nome: t('materie.nomeCsv'),
            url: urlCsvMateriePrime(tenantId),
            spiegazione: t('materie.spiegazioneCsv'),
          },
    importa: scrive
      ? {
          percorso: '/materie-prime/anagrafica/importa',
          titolo: t('materie.importa.titolo'),
          colonne: t('materie.importa.colonne'),
          modello: modelloCsv(COLONNE_CSV_MATERIE_PRIME),
          fileModello: t('materie.importa.fileModello'),
        }
      : null,
  });
  /** `nuova`, la materia di cui si cambia la durata o nessun pannello. */
  const [aperta, setAperta] = useState<'nuova' | MateriaPrima | null>(null);
  const [esito, setEsito] = useState<ReactNode>(null);
  // F-297: la scheda (allergeni, valori nutrizionali, «Cerca ingrediente») di una materia prima.
  const versoScheda = (nome: string) =>
    ({
      to: '/t/$tenantId/impostazioni/schede-materie',
      params: { tenantId },
      search: { cerca: nome },
    }) as const;

  const tutte = materie.data?.materie;
  const voci = tutte?.filter((m) => contiene(filtri.cerca ?? '', [m.nome, m.categoria]));
  const apri = (m: 'nuova' | MateriaPrima) => {
    setEsito(null);
    setAperta(m);
  };
  const chiudi = () => {
    setAperta(null);
  };
  const durata = (m: MateriaPrima) =>
    m.durataGiorni === null ? null : t('materie.durataVoce', { count: m.durataGiorni });
  const fornitoriDi = (m: MateriaPrima) =>
    (fornitori.data?.fornitori ?? [])
      .filter((f) => m.fornitori.includes(f.id))
      .map((f) => f.ragioneSociale)
      .join(', ');
  const stato = (m: MateriaPrima) => (m.attiva ? null : <Badge>{t('materie.disattivata')}</Badge>);
  const attiva = (m: MateriaPrima): Azione => ({
    id: 'attiva',
    Icona: m.attiva ? PowerOff : Power,
    etichetta: m.attiva ? t('materie.disattiva') : t('materie.riattiva'),
    nome: t(m.attiva ? 'materie.disattivaDi' : 'materie.riattivaDi', { nome: m.nome }),
    spiegazione: m.attiva ? t('materie.spiegazioneDisattiva') : t('materie.spiegazioneRiattiva'),
    disattivata: modifica.isPending,
    onScegli: () => {
      setEsito(null);
      modifica.mutate(
        { id: m.id, attiva: !m.attiva },
        {
          onSuccess: () => {
            setEsito(
              t(m.attiva ? 'materie.disattivataOk' : 'materie.riattivataOk', { nome: m.nome }),
            );
          },
        },
      );
    },
  });
  const azioni = (m: MateriaPrima, forma: 'tabella' | 'righe') => (
    <AzioniRiga
      nome={m.nome}
      principali={[
        {
          id: 'scheda',
          Icona: Salad,
          etichetta: t('materie.bancaDati.scheda'),
          nome: t('materie.bancaDati.schedaDi', { nome: m.nome }),
          spiegazione: t('materie.bancaDati.spiegazioneScheda'),
          collegamento: <Link {...versoScheda(m.nome)} />,
        },
        // Sul telefono tutta la riga apre già la durata.
        ...(forma === 'tabella'
          ? [
              {
                id: 'durata',
                Icona: Pencil,
                etichetta: t('materie.modificaDurata'),
                nome: t('materie.modificaDurataDi', { nome: m.nome }),
                spiegazione: t('materie.spiegazioneDurata'),
                onScegli: () => {
                  apri(m);
                },
              },
            ]
          : []),
        attiva(m),
      ]}
    />
  );

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('materie.titolo')}
        sottotitolo={
          <SottotitoloElenco
            conteggio={voci ? t('materie.conteggio', { count: voci.length }) : null}
          />
        }
        azioni={
          scrive ? (
            <Pulsante
              onClick={() => {
                apri('nuova');
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('materie.nuova')}
            </Pulsante>
          ) : null
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {csv.esito}
      <BarraStrumenti
        azioni={[csv.azioni]}
        ricerca={{
          etichetta: t('materie.cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={
          <FiltroCasella
            etichetta={t('materie.ancheDisattivate')}
            attivo={disattivate}
            onCambia={(v) => {
              cambia({ disattivate: v });
            }}
          />
        }
        filtriAttivi={disattivate ? 1 : 0}
        aiuto={
          <Aiuto argomento={t('materie.titolo')}>
            <p>{t('materie.spiegazione')}</p>
            <p>{t('materie.aiutoDurata')}</p>
          </Aiuto>
        }
      />
      {materie.error ? <AvvisoErrore errore={materie.error} /> : null}
      {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
      {materie.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
          titolo={t('materie.nessuna')}
          testo={scrive ? `${t('materie.vuoto')} ${t('materie.invito')}` : t('materie.vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('materie.nessunaConRicerca')} testo={t('materie.senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('materie.titolo')}
          idProva="materia-prima"
          voci={voci}
          chiave={(m) => m.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('materie.colonne.nome'),
              cella: (m) => <CellaNome nome={m.nome} sotto={stato(m)} />,
            },
            {
              id: 'categoria',
              titolo: t('materie.colonne.categoria'),
              className: 'w-44',
              cella: (m) => m.categoria ?? <CellaVuota />,
            },
            {
              id: 'unita',
              titolo: t('materie.colonne.unita'),
              className: 'w-24',
              cella: (m) => m.unita ?? <CellaVuota />,
            },
            {
              id: 'durata',
              titolo: t('materie.colonne.durata'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (m) =>
                m.durataGiorni === null ? (
                  <CellaVuota />
                ) : (
                  t('materie.giorni', { count: m.durataGiorni })
                ),
            },
            ...(scrive
              ? [
                  {
                    id: 'fornitori',
                    titolo: t('materie.colonne.fornitori'),
                    className: 'w-[26%]',
                    cella: (m: MateriaPrima) => fornitoriDi(m) || <CellaVuota />,
                  },
                ]
              : []),
          ]}
          riga={(m) => (
            <ContenutoRiga
              nome={m.nome}
              stato={stato(m)}
              dati={[m.categoria, m.unita, durata(m), fornitoriDi(m)]}
            />
          )}
          apribile={() => scrive}
          apri={(m, proprieta) => (
            <button
              type="button"
              aria-label={t('materie.modificaDurataDi', { nome: m.nome })}
              aria-haspopup="dialog"
              onClick={() => {
                apri(m);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          {...(scrive ? { azioni } : {})}
        />
      ) : null}
      {aperta === 'nuova' ? (
        <NuovaMateriaPrima
          tenantId={tenantId}
          fornitori={fornitori.data?.fornitori ?? []}
          onChiudi={chiudi}
          onCreata={(creata, valori) => {
            chiudi();
            setEsito(
              valori === 'nessuno' ? (
                t('materie.creata', { nome: creata })
              ) : (
                <>
                  {t(
                    valori === 'salvati'
                      ? 'materie.bancaDati.creataConValori'
                      : 'materie.bancaDati.creataSenzaValori',
                    { nome: creata },
                  )}{' '}
                  <Link {...versoScheda(creata)} className="font-medium underline">
                    {t('materie.bancaDati.apriScheda', { nome: creata })}
                  </Link>
                </>
              ),
            );
          }}
        />
      ) : aperta ? (
        <ModificaDurata
          key={aperta.id}
          tenantId={tenantId}
          materia={aperta}
          onChiudi={chiudi}
          onSalvata={() => {
            chiudi();
            setEsito(t('materie.durataSalvata', { nome: aperta.nome }));
          }}
        />
      ) : null}
      {csv.pannello}
    </ContenitorePagina>
  );
}
