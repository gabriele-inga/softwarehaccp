import { ALLERGENI_UE, TIPI_RICETTA, type Ricetta, type TipoRicetta } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileText, Plus, Power, PowerOff, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatriceAllergeni } from '../../api/allergeni.js';
import { queryMateriePrime } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { queryRicette, useRicette } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { CellaNome, ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useCollegamentiRicetta } from './collegamenti.js';
import { ErroreRicetta } from './ErroreRicetta.js';
import { useCsvRicette } from './ImportaCsv.js';
import { NuovaRicetta } from './NuovaRicetta.js';
import { ricercaRicette, STATI_RICETTA, type RicercaRicette } from './ricerca.js';
import { SchedaRicetta } from './SchedaRicetta.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette');
const nomeAllergene = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));
const nomi = (codici: readonly string[]) => codici.map((c) => nomeAllergene.get(c) ?? c).join(', ');
const testoNumero = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 2 });

/**
 * F-142/F-300: ricette e prodotti con composizione, semilavorati, resa e porzioni. F-270: elenco a
 * tutta larghezza con gli allergeni in breve; CSV e schede in PDF nella barra strumenti, «Nuova
 * ricetta» e la ricetta aperta nel pannello laterale.
 */
export function PaginaRicette() {
  const { t } = useTranslation('ricette');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaRicette>(rotta.useSearch());
  const cambia = (nuovi: Record<string, string>) => {
    const puliti = ricercaRicette({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const contesto = useQuery(queryContesto(tenantId));
  const ricette = useQuery(queryRicette(tenantId, true));
  const materie = useQuery(queryMateriePrime(tenantId));
  // Gli allergeni in breve vengono dalla matrice: una richiesta sola per tutto l'elenco.
  const matrice = useQuery(queryMatriceAllergeni(tenantId, null));
  const op = useRicette(tenantId);
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.config_registri.livello ?? 'nessuno');
  const esporta = (permessi?.export.livello ?? 'nessuno') !== 'nessuno';
  const [nuova, setNuova] = useState(false);
  const [aperta, setAperta] = useState<Ricetta | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const csv = useCsvRicette(tenantId, 'ricette', scrive);
  const pdf = useEsportaPdf(tenantId);
  const collegamenti = useCollegamentiRicetta(tenantId);

  const tutte = ricette.data?.ricette;
  const voci = tutte?.filter(
    (r) =>
      contiene(filtri.cerca ?? '', [r.nome]) &&
      (!filtri.tipo || r.tipo === filtri.tipo) &&
      (!filtri.stato || r.attiva === (filtri.stato === 'in_uso')),
  );
  const nomiRicette = new Map(tutte?.map((r) => [r.id, r.nome]));
  const allergeni = new Map(matrice.data?.righe.map((r) => [r.ricettaId, r]));

  const apri = (r: Ricetta) => {
    setEsito(null);
    op.modifica.reset();
    setAperta(r);
  };
  const resaEPorzioni = (r: Ricetta) =>
    [
      r.porzioniPerRicetta === null ? null : t('porzioniRiga', { count: r.porzioniPerRicetta }),
      r.pesoPorzioneG === null ? null : t('pesoRiga', { peso: testoNumero(r.pesoPorzioneG) }),
      r.resaPercentuale === null ? null : t('resaRiga', { resa: testoNumero(r.resaPercentuale) }),
    ].filter((x) => x !== null);
  const etichettaStato = (r: Ricetta) => (
    <Badge tono={r.attiva ? 'successo' : 'neutro'}>
      {r.attiva ? t('inUso') : t('disattivata')}
    </Badge>
  );
  /** Allergeni e tracce della ricetta; `null` finché non si sanno (o per le disattivate). */
  const allergeniInBreve = (r: Ricetta) => {
    const a = allergeni.get(r.id);
    if (!a) return null;
    return (
      <span className="flex flex-col items-start gap-0.5">
        {a.contiene.length > 0 ? (
          <span className="text-neutro-900">{nomi(a.contiene)}</span>
        ) : a.completo ? (
          <span className="text-neutro-600">{t('senzaAllergeni')}</span>
        ) : null}
        {a.tracce.length > 0 ? (
          <span className="text-neutro-600">{t('tracceRiga', { elenco: nomi(a.tracce) })}</span>
        ) : null}
        {a.completo ? null : (
          <Badge tono="attenzione" icona={<TriangleAlert className="size-3.5" />}>
            {t('datiIncompleti')}
          </Badge>
        )}
      </span>
    );
  };
  const azioni = (r: Ricetta): { principali: Azione[]; altre: Azione[] } => {
    const pagine = collegamenti(r).map((a) => ({
      ...a,
      nome: t('azioneDi', { azione: a.etichetta, nome: r.nome }),
    }));
    const stato: Azione = {
      id: 'stato',
      Icona: r.attiva ? PowerOff : Power,
      etichetta: r.attiva ? t('disattiva') : t('riattiva'),
      nome: t(r.attiva ? 'disattivaDi' : 'riattivaDi', { nome: r.nome }),
      onScegli: () => {
        setEsito(null);
        op.modifica.mutate(
          { id: r.id, attiva: !r.attiva },
          {
            onSuccess: () => {
              setEsito(t(r.attiva ? 'disattivataOra' : 'riattivataOra', { nome: r.nome }));
            },
          },
        );
      },
    };
    const prodotto = r.tipo === 'prodotto';
    return {
      principali: prodotto ? pagine.slice(0, 1) : [],
      altre: [...(prodotto ? pagine.slice(1) : pagine), stato],
    };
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
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={
          <>
            <FiltroBarra etichetta={t('filtroTipo')}>
              <Selezione
                className="md:w-48"
                value={filtri.tipo ?? ''}
                onChange={(e) => {
                  cambia({ tipo: e.target.value });
                }}
              >
                <option value="">{t('tuttiTipi')}</option>
                {TIPI_RICETTA.map((x: TipoRicetta) => (
                  <option key={x} value={x}>
                    {t(`soloTipo.${x}`)}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
            <FiltroBarra etichetta={t('filtroStato')}>
              <Selezione
                className="md:w-32"
                value={filtri.stato ?? ''}
                onChange={(e) => {
                  cambia({ stato: e.target.value });
                }}
              >
                <option value="">{t('tuttiStati')}</option>
                {STATI_RICETTA.map((x) => (
                  <option key={x} value={x}>
                    {t(`statiFiltro.${x}`)}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
          </>
        }
        filtriAttivi={(filtri.tipo ? 1 : 0) + (filtri.stato ? 1 : 0)}
        onTogliFiltri={() => {
          cambia({ tipo: '', stato: '' });
        }}
        azioni={[
          csv.azioni,
          esporta
            ? [
                {
                  id: 'schede',
                  Icona: FileText,
                  etichetta: t('schedeTuttePdf'),
                  spiegazione: t('spiegazioni.schedeTutte'),
                  disattivata: pdf.inCorso,
                  onScegli: () => {
                    pdf.chiedi({ tipo: 'scheda_prodotto' }, t('schedeTuttePdf'));
                  },
                },
              ]
            : [],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('aiutoTipo')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {csv.esito}
      {pdf.esito}
      {op.modifica.error ? <ErroreRicetta errore={op.modifica.error} nomi={nomiRicette} /> : null}
      {ricette.error ? <AvvisoErrore errore={ricette.error} /> : null}
      {/* Senza la matrice la colonna resterebbe vuota: meglio dirlo che sembrare «nessuno». */}
      {matrice.error && !ricette.error ? <AvvisoErrore errore={matrice.error} /> : null}
      {ricette.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={scrive ? `${t('vuoto')} ${t('invito')}` : t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(r) => r.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.nome'),
              cella: (r) =>
                scrive ? (
                  <button
                    type="button"
                    className={classeApriInTabella}
                    aria-label={t('apriDi', { nome: r.nome })}
                    aria-haspopup="dialog"
                    onClick={() => {
                      apri(r);
                    }}
                  >
                    {r.nome}
                  </button>
                ) : (
                  <CellaNome nome={r.nome} />
                ),
            },
            {
              id: 'tipo',
              titolo: t('colonne.tipo'),
              className: 'w-32',
              cella: (r) => t(`tipi.${r.tipo}`),
            },
            {
              id: 'porzioni',
              titolo: t('colonne.porzioni'),
              className: 'w-44 tabular-nums',
              cella: (r) => {
                const parti = resaEPorzioni(r);
                return parti.length > 0 ? (
                  parti.map((p) => (
                    <span key={p} className="block first:text-neutro-900 not-first:text-neutro-600">
                      {p}
                    </span>
                  ))
                ) : (
                  <CellaVuota />
                );
              },
            },
            {
              id: 'allergeni',
              titolo: t('colonne.allergeni'),
              className: 'w-80',
              cella: (r) => allergeniInBreve(r) ?? <CellaVuota />,
            },
            {
              id: 'stato',
              titolo: t('colonne.stato'),
              className: 'w-32',
              cella: etichettaStato,
            },
          ]}
          riga={(r) => (
            <ContenutoRiga
              nome={r.nome}
              stato={r.attiva ? null : etichettaStato(r)}
              dati={[t(`tipi.${r.tipo}`), ...resaEPorzioni(r)]}
            >
              {allergeni.has(r.id) ? <span className="text-sm">{allergeniInBreve(r)}</span> : null}
            </ContenutoRiga>
          )}
          apri={(r, proprieta) => (
            <button
              type="button"
              aria-label={t('apriDi', { nome: r.nome })}
              aria-haspopup="dialog"
              onClick={() => {
                apri(r);
              }}
              {...proprieta}
            />
          )}
          onApri={apri}
          apribile={() => scrive}
          {...(scrive
            ? { azioni: (r: Ricetta) => <AzioniRiga nome={r.nome} {...azioni(r)} /> }
            : {})}
        />
      ) : null}
      {csv.pannello}
      {nuova ? (
        <NuovaRicetta
          tenantId={tenantId}
          nomi={nomiRicette}
          onChiudi={() => {
            setNuova(false);
          }}
          onCreata={(r) => {
            setNuova(false);
            apri(r);
          }}
        />
      ) : null}
      {aperta ? (
        <SchedaRicetta
          key={aperta.id}
          tenantId={tenantId}
          ricetta={aperta}
          ricette={(tutte ?? []).filter((x) => x.attiva)}
          materie={materie.data?.materie ?? []}
          nomi={nomiRicette}
          onChiudi={() => {
            setAperta(null);
          }}
          onSalvata={() => {
            setAperta(null);
            setEsito(t('salvata'));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
