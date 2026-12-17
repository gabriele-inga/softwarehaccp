import {
  dataLocale,
  FILTRI_STATO_LOTTO,
  lottoScaduto,
  type VoceLottoProduzione,
} from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarX, FileDown, GitBranch, Plus, Settings2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLottiProduzione, urlCsvLottiProduzione } from '../../api/lotti-produzione.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CompletaLotto } from './CompletaLotto.js';
import { dataIt, num, TONI_LOTTO } from './comune-produzione.js';
import { DettaglioLottoProduzione } from './DettaglioLottoProduzione.js';
import { NuovoLotto } from './NuovoLotto.js';
import { ricercaLottiProduzione, type RicercaLottiProduzione } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/lotti-produzione');

/**
 * F-204: lotti di produzione della sede con codice da formato configurabile. F-270: elenco a tutta
 * larghezza con la barra strumenti (ricerca, stato, CSV, formato dei codici); «Nuovo lotto» e il
 * dettaglio si aprono nel pannello laterale.
 */
export function PaginaLottiProduzione() {
  const { t } = useTranslation('lottiProduzione');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaLottiProduzione>(rotta.useSearch());
  const cambia = (nuovi: { cerca?: string; stato?: string }) => {
    const puliti = ricercaLottiProduzione({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryLottiProduzione(tenantId, sede?.id ?? '', {
      stato: filtri.stato,
      cerca: filtri.cerca?.trim(),
    }),
    enabled: sede !== undefined,
    // Mentre si scrive resta l'elenco di prima, ma solo quello della stessa sede.
    placeholderData: (prima, query) => (query?.queryKey[3] === sede?.id ? prima : undefined),
  });
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.produzione.livello ?? 'nessuno');
  const approva = permessi?.produzione.approvazione ?? false;
  const filtrato = Boolean(filtri.stato ?? filtri.cerca);
  const [nuovo, setNuovo] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);
  // Il lotto del dettaglio resta anche se con il nuovo stato esce dal filtro.
  const [scelto, setScelto] = useState<VoceLottoProduzione | null>(null);

  const lotti = elenco.data?.lotti;
  const [completa, setCompleta] = useState(false);
  const aperto = scelto ? (lotti?.find((l) => l.id === scelto.id) ?? scelto) : null;
  const oggi = dataLocale(new Date());
  const prodottoDi = (l: VoceLottoProduzione) =>
    l.codiceProdotto ? `${l.prodotto} (${l.codiceProdotto})` : l.prodotto;
  const etichettaScaduto = (l: VoceLottoProduzione) =>
    l.statoEffettivo !== 'esaurito' && lottoScaduto(l.scadenza, oggi) ? (
      <Badge tono="critico" icona={<CalendarX className="size-3.5" />}>
        {l.tipoScadenza === 'tmc' ? t('tmcSuperato') : t('scaduto')}
      </Badge>
    ) : null;
  const etichettaStato = (l: VoceLottoProduzione) => (
    <>
      <Badge tono={TONI_LOTTO[l.statoEffettivo]}>{t(`stati.${l.statoEffettivo}`)}</Badge>
      {l.daCompletare ? (
        <Badge tono="attenzione" icona={<GitBranch className="size-3.5" />}>
          {t('daCompletare')}
        </Badge>
      ) : null}
    </>
  );
  const linea = (l: VoceLottoProduzione) => (l.linea ? t('rigaLinea', { linea: l.linea }) : null);
  const confezioni = (l: VoceLottoProduzione) =>
    l.confezioni ? t('rigaConfezioni', { count: l.confezioni }) : null;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {lotti ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {lotti ? t('conteggio', { count: lotti.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          scrive && sede ? (
            <Pulsante
              onClick={() => {
                setEsito(null);
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovoBreve')}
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
          <FiltroBarra etichetta={t('filtroStato')}>
            <Selezione
              className="md:w-44"
              value={filtri.stato ?? ''}
              onChange={(e) => {
                cambia({ stato: e.target.value });
              }}
            >
              <option value="">{t('tuttiStati')}</option>
              {FILTRI_STATO_LOTTO.map((s) => (
                <option key={s} value={s}>
                  {s === 'da_completare' ? t('daCompletare') : t(`stati.${s}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={filtri.stato ? 1 : 0}
        onTogliFiltri={() => {
          cambia({ stato: '' });
        }}
        azioni={[
          sede
            ? [
                {
                  id: 'csv',
                  Icona: FileDown,
                  etichetta: t('scaricaCsv'),
                  spiegazione: t('spiegazioneCsv'),
                  file: sorgenteUrl(t('titolo'), urlCsvLottiProduzione(tenantId, sede.id)),
                },
              ]
            : [],
          permessi && permessi.config_registri.livello !== 'nessuno'
            ? [
                {
                  id: 'codici',
                  Icona: Settings2,
                  etichetta: t('impostaCodici'),
                  spiegazione: t('spiegazioneCodici'),
                  collegamento: <Link to="/t/$tenantId/codici-lotto" params={{ tenantId }} />,
                },
              ]
            : [],
        ]}
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {lotti?.length === 0 ? (
        filtrato ? (
          <ElencoVuoto titolo={t('nessunoFiltro')} testo={t('senzaRisultati')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
            titolo={t('nessuno')}
            testo={scrive ? `${t('vuoto')} ${t('invito')}` : t('vuoto')}
          />
        )
      ) : null}
      {lotti && lotti.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          idProva="lotto-produzione"
          voci={lotti}
          chiave={(l) => l.id}
          colonne={[
            {
              id: 'codice',
              titolo: t('colonne.codice'),
              className: 'w-40 tabular-nums',
              cella: (l) => (
                <button
                  type="button"
                  className={classeApriInTabella}
                  aria-label={t('apriDi', { codice: l.codice, prodotto: l.prodotto })}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setScelto(l);
                  }}
                >
                  {l.codice}
                </button>
              ),
            },
            {
              id: 'prodotto',
              titolo: t('colonne.prodotto'),
              cella: (l) => (
                <>
                  <span className="text-neutro-900">{prodottoDi(l)}</span>
                  {l.linea ? <span className="block text-neutro-600">{linea(l)}</span> : null}
                </>
              ),
            },
            {
              id: 'quantita',
              titolo: t('colonne.quantita'),
              className: 'w-32 tabular-nums',
              cella: (l) => (
                <>
                  <span className="text-neutro-900">
                    {`${num(l.quantita)} ${t(`unitaValori.${l.unita}`)}`}
                  </span>
                  <span className="block text-neutro-600">
                    {t('residuo', { residuo: num(l.residuo) })}
                  </span>
                </>
              ),
            },
            {
              id: 'stato',
              titolo: t('colonne.stato'),
              className: 'w-36',
              cella: (l) => (
                <span className="flex flex-col items-start gap-1">{etichettaStato(l)}</span>
              ),
            },
            {
              id: 'prodottoIl',
              titolo: t('colonne.prodottoIl'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: (l) => dataIt(l.prodottoIl),
            },
            {
              id: 'scadenza',
              titolo: t('colonne.scadenza'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: (l) =>
                l.scadenza ? (
                  <span className="flex flex-col items-start gap-0.5">
                    {l.tipoScadenza === 'tmc'
                      ? t('tmc', { data: dataIt(l.scadenza) })
                      : dataIt(l.scadenza)}
                    {etichettaScaduto(l)}
                  </span>
                ) : (
                  <CellaVuota />
                ),
            },
          ]}
          riga={(l) => (
            <>
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900 tabular-nums">
                  {l.codice}
                </span>
                {etichettaStato(l)}
                {etichettaScaduto(l)}
              </span>
              <span>{prodottoDi(l)}</span>
              <span className="text-sm text-neutro-600">
                {t('riga', {
                  data: dataIt(l.prodottoIl),
                  quantita: num(l.quantita),
                  unita: t(`unitaValori.${l.unita}`),
                  residuo: num(l.residuo),
                })}
              </span>
              <span className="text-sm text-neutro-600 empty:hidden">
                {[
                  l.scadenza ? t('rigaScadenza', { data: dataIt(l.scadenza) }) : null,
                  linea(l),
                  confezioni(l),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </>
          )}
          apri={(l, proprieta) => (
            <button
              type="button"
              aria-label={t('apriDi', { codice: l.codice, prodotto: l.prodotto })}
              aria-haspopup="dialog"
              onClick={() => {
                setScelto(l);
              }}
              {...proprieta}
            />
          )}
          onApri={setScelto}
        />
      ) : null}
      {nuovo && sede ? (
        <NuovoLotto
          tenantId={tenantId}
          sedeId={sede.id}
          approva={approva}
          onChiudi={() => {
            setNuovo(false);
          }}
          onSalvato={({ codice, daCompletare }) => {
            setNuovo(false);
            setEsito(t(daCompletare ? 'salvatoDaCompletare' : 'salvato', { codice }));
          }}
        />
      ) : null}
      {aperto && sede && completa ? (
        <CompletaLotto
          tenantId={tenantId}
          sedeId={sede.id}
          lotto={aperto}
          onChiudi={() => {
            setCompleta(false);
          }}
          onSalvato={() => {
            setCompleta(false);
            setEsito(t('completa.salvato', { codice: aperto.codice }));
          }}
        />
      ) : null}
      {aperto && sede && !completa ? (
        <DettaglioLottoProduzione
          key={aperto.id}
          tenantId={tenantId}
          sedeId={sede.id}
          lotto={aperto}
          approva={approva}
          onCompleta={
            scrive
              ? () => {
                  setEsito(null);
                  setCompleta(true);
                }
              : undefined
          }
          onChiudi={() => {
            setScelto(null);
          }}
          onEliminato={() => {
            setScelto(null);
            setEsito(t('eliminato', { codice: aperto.codice }));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
