import { dataLocale, lottoScaduto, type Lotto } from '@haccp/shared';
import {
  Badge,
  ContenitorePagina,
  CorpoPannello,
  IntestazionePagina,
  PannelloLaterale,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarX, Lock, PackageCheck, PackageX, Printer, Truck, GitBranch } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryLotti, querySchedaLotto, useLotti } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniRiga, type Azione } from '../../componenti/elenco/azioni.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { FoglioEtichettaLotto, ModuloEtichettaLotto, type StampaLotto } from './EtichettaLotto.js';
import { contiene, ricercaLotti, type RicercaLotti } from './ricerca.js';
import { ScorteMinime } from './ScorteMinime.js';

const rotta = getRouteApi('/t/$tenantId/lotti');
const data = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const giorno = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

interface VoceLotto {
  l: Lotto;
  scaduto: boolean;
}

/**
 * F-139: lotti ricevuti nella sede corrente, in giacenza finché non sono segnati esauriti. F-270:
 * elenco a tutta larghezza con la barra strumenti, scorte minime in un riquadro compatto, una
 * azione in vista per riga e le altre nel menu, etichetta da stampare nel pannello laterale.
 */
export function PaginaLotti() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const [filtri, setFiltri] = useState<RicercaLotti>(rotta.useSearch());
  const cambia = (nuovi: { cerca?: string; esauriti?: boolean }) => {
    const puliti = ricercaLotti({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const tutti = filtri.esauriti === true;
  // F-242: un modulo di stampa aperto alla volta e un solo foglio da stampare.
  const [inStampa, setInStampa] = useState<Lotto | null>(null);
  const [foglio, setFoglio] = useState<StampaLotto | null>(null);
  const [esito, setEsito] = useState<string | null>(null);
  const sedeId = sede?.id ?? '';
  const lotti = useQuery({ ...queryLotti(tenantId, sedeId, !tutti), enabled: sede !== undefined });
  // Collaudo M-04: i lotti scaduti (giorno locale Europe/Rome, come la proposta FEFO) in fondo,
  // con l'etichetta di stato; l'ordine dell'api (materia, scadenza) resta per gli altri.
  const oggi = dataLocale(new Date());
  const elenco: VoceLotto[] = (lotti.data?.lotti ?? [])
    .filter((l) =>
      contiene(filtri.cerca ?? '', [l.materia, l.codice, l.codiceInterno, l.fornitore]),
    )
    .map((l) => ({ l, scaduto: lottoScaduto(l.scadenza, oggi) }))
    .sort((a, b) => Number(a.scaduto) - Number(b.scaduto));
  const scaduti = elenco.filter((x) => x.scaduto).length;
  const op = useLotti(tenantId, sedeId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  const scriveMinimi = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );

  const nomeDi = (l: Lotto) => t('voce', { materia: l.materia, codice: l.codice });
  const scheda = (l: Lotto) => ({
    to: '/t/$tenantId/lotti/$sedeId/$lottoId' as const,
    params: { tenantId, sedeId: l.sedeId, lottoId: l.id },
  });
  const nomeScheda = (l: Lotto) => t('scheda.apriDi', { codice: l.codice, materia: l.materia });
  const quantita = (l: Lotto) =>
    l.quantita === null ? null : `${String(l.quantita).replace('.', ',')} ${l.unita ?? ''}`.trim();
  const etichettaScaduto = (l: Lotto) => (
    <Badge tono="critico" icona={<CalendarX className="size-3.5" />}>
      {t(l.tipoScadenza === 'tmc' ? 'giacenza.tmcSuperato' : 'giacenza.scaduto')}
    </Badge>
  );
  /** F-206: perché il lotto non si può usare; il motivo va a capo, non si taglia. */
  const bloccato = (l: Lotto) =>
    l.bloccato ? (
      <span className="flex items-start gap-1.5 font-medium text-tono-critico">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t('giacenza.bloccato', { motivo: l.motivoBlocco ?? '—' })}
      </span>
    ) : null;

  const azioni = (l: Lotto): { principali: Azione[]; altre: Azione[] } => {
    const tracciabilita: Azione[] = [
      {
        id: 'tracciabilita',
        Icona: GitBranch,
        etichetta: t('tracciabilita.apri'),
        nome: t('tracciabilita.apriDi', { nome: nomeDi(l) }),
        spiegazione: t('giacenza.spiegazioneTracciabilita'),
        collegamento: (
          <Link to="/t/$tenantId/tracciabilita" params={{ tenantId }} search={{ lotto: l.id }} />
        ),
      },
      {
        id: 'clienti',
        Icona: Truck,
        etichetta: t('tracciabilita.clienti'),
        nome: t('tracciabilita.clientiDi', { nome: nomeDi(l) }),
        spiegazione: t('giacenza.spiegazioneClienti'),
        collegamento: (
          <Link
            to="/t/$tenantId/tracciabilita/clienti"
            params={{ tenantId }}
            search={{ lotto: l.id }}
          />
        ),
      },
    ];
    if (!scrive) return { principali: [], altre: tracciabilita };
    return {
      principali: [
        {
          id: 'etichetta',
          Icona: Printer,
          etichetta: t('etichetta.stampa'),
          nome: t('etichetta.stampaDi', { codice: l.codice, materia: l.materia }),
          spiegazione: t('giacenza.spiegazioneEtichetta'),
          onScegli: () => {
            setFoglio(null);
            setEsito(null);
            setInStampa(l);
          },
        },
      ],
      altre: [
        {
          id: 'esaurito',
          Icona: l.esaurito ? PackageCheck : PackageX,
          etichetta: l.esaurito ? t('giacenza.rimetti') : t('giacenza.segnaEsaurito'),
          nome: t(l.esaurito ? 'giacenza.rimettiDi' : 'giacenza.segnaEsauritoDi', {
            codice: l.codice,
            materia: l.materia,
          }),
          disattivata: op.esaurito.isPending,
          onScegli: () => {
            setEsito(null);
            op.esaurito.mutate(
              { id: l.id, esaurito: !l.esaurito },
              {
                onSuccess: () => {
                  // Il lotto sparisce dall'elenco: si dice che cosa è successo.
                  setEsito(
                    t(l.esaurito ? 'giacenza.rimesso' : 'giacenza.esauritoSegnato', {
                      codice: l.codice,
                      materia: l.materia,
                    }),
                  );
                },
              },
            );
          },
        },
        ...tracciabilita,
      ],
    };
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('giacenza.titolo')}
        accessori={
          scaduti > 0 ? (
            <Badge tono="critico" icona={<CalendarX className="size-3.5" />}>
              {t('giacenza.scadutiNumero', { count: scaduti })}
            </Badge>
          ) : null
        }
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {lotti.data ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {lotti.data ? t('giacenza.conteggio', { count: elenco.length }) : null}
              </span>
            </>
          ) : undefined
        }
      />
      {sede ? (
        <ScorteMinime tenantId={tenantId} sedeId={sede.id} scriveMinimi={scriveMinimi} />
      ) : null}
      <BarraStrumenti
        ricerca={{
          etichetta: t('giacenza.cerca'),
          valore: filtri.cerca ?? '',
          onCambia: (cerca) => {
            cambia({ cerca });
          },
        }}
        filtri={
          <FiltroCasella
            etichetta={t('giacenza.ancheEsauriti')}
            attivo={tutti}
            onCambia={(esauriti) => {
              cambia({ esauriti });
            }}
          />
        }
        filtriAttivi={tutti ? 1 : 0}
        aiuto={
          <Aiuto argomento={t('giacenza.titolo')}>
            <p>{t('giacenza.spiegazione')}</p>
            <p>{t('giacenza.aiutoRighe')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {foglio && foglio.e.scheda.sedeId === sedeId ? (
        <FoglioEtichettaLotto
          key={`${foglio.e.scheda.id}-${String(foglio.e.scheda.stampe)}`}
          tenantId={tenantId}
          {...foglio}
          puoStampare={scrive}
          onStampata={setFoglio}
        />
      ) : null}
      {lotti.error ? <AvvisoErrore errore={lotti.error} /> : null}
      {op.esaurito.error ? <AvvisoErrore errore={op.esaurito.error} /> : null}
      {sede && lotti.isPending ? <AttesaElenco /> : null}
      {lotti.data && elenco.length === 0 ? (
        filtri.cerca ? (
          <ElencoVuoto
            titolo={t('giacenza.nessunoConFiltri')}
            testo={t('giacenza.senzaRisultati')}
          />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
            titolo={t('giacenza.nessuno')}
            testo={t('giacenza.vuoto')}
          />
        )
      ) : null}
      {elenco.length > 0 ? (
        <TabellaElenco
          etichetta={t('giacenza.lotti')}
          voci={elenco}
          chiave={({ l }) => l.id}
          colonne={[
            {
              id: 'materia',
              titolo: t('giacenza.colonne.materia'),
              cella: ({ l }) => (
                <>
                  <Link {...scheda(l)} aria-label={nomeScheda(l)} className={classeApriInTabella}>
                    {l.materia}
                  </Link>
                  {l.fornitore ? (
                    <span className="block text-neutro-600">{l.fornitore}</span>
                  ) : null}
                  {bloccato(l)}
                </>
              ),
            },
            {
              id: 'lotto',
              titolo: t('giacenza.colonne.lotto'),
              className: 'w-56 [overflow-wrap:anywhere] tabular-nums',
              cella: ({ l }) => (
                <>
                  <span className="text-neutro-900">{l.codice}</span>
                  {l.codiceInterno ? (
                    <span className="block text-neutro-600">
                      {t('interno', { codice: l.codiceInterno })}
                    </span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'quantita',
              titolo: t('giacenza.colonne.quantita'),
              className: 'w-28 whitespace-nowrap tabular-nums',
              cella: ({ l }) => (
                <>
                  {quantita(l) ?? <CellaVuota />}
                  {l.esaurito ? (
                    <span className="block text-neutro-600">{t('giacenza.esaurito')}</span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'scadenza',
              titolo: t('giacenza.colonne.scadenza'),
              className: 'w-36 whitespace-nowrap tabular-nums',
              cella: ({ l, scaduto }) =>
                l.scadenza ? (
                  <span className="flex flex-col items-start gap-0.5">
                    {l.tipoScadenza === 'tmc'
                      ? t('giacenza.ilTmc', { data: data(l.scadenza) })
                      : data(l.scadenza)}
                    {scaduto ? etichettaScaduto(l) : null}
                  </span>
                ) : (
                  <CellaVuota />
                ),
            },
            {
              id: 'ricevuto',
              titolo: t('giacenza.colonne.ricevuto'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: ({ l }) => giorno(l.ricevutoIl),
            },
          ]}
          riga={({ l, scaduto }) => (
            <>
              <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900">
                {l.materia}
              </span>
              <span className="text-sm [overflow-wrap:anywhere] text-neutro-900">
                {[
                  t('giacenza.lottoRiga', { codice: l.codice }),
                  l.codiceInterno ? t('interno', { codice: l.codiceInterno }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {scaduto ? <span className="flex">{etichettaScaduto(l)}</span> : null}
              <span className="text-sm text-neutro-600">
                {[
                  l.scadenza
                    ? t(l.tipoScadenza === 'tmc' ? 'giacenza.tmcIl' : 'giacenza.scade', {
                        data: data(l.scadenza),
                      })
                    : t('giacenza.senzaScadenza'),
                  quantita(l),
                  l.fornitore,
                  t('giacenza.ricevuto', { data: giorno(l.ricevutoIl) }),
                  l.esaurito ? t('giacenza.esaurito') : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {l.bloccato ? <span className="text-sm">{bloccato(l)}</span> : null}
            </>
          )}
          apri={({ l }, proprieta) => (
            <Link {...scheda(l)} aria-label={nomeScheda(l)} {...proprieta} />
          )}
          onApri={({ l }) => {
            void navigate(scheda(l));
          }}
          azioni={({ l }) => <AzioniRiga nome={nomeDi(l)} {...azioni(l)} />}
          divisore={({ scaduto }, prima) =>
            scaduto && !prima?.scaduto ? (
              <span className="text-neutro-700">{t('giacenza.scadutiInFondo')}</span>
            ) : null
          }
        />
      ) : null}
      {inStampa ? (
        <EtichettaDaElenco
          tenantId={tenantId}
          lotto={inStampa}
          onStampata={(x) => {
            setInStampa(null);
            setFoglio(x);
          }}
          onChiudi={() => {
            setInStampa(null);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}

/** F-242: stampa dall'elenco; il QR e i dati dell'etichetta arrivano dalla scheda del lotto. */
function EtichettaDaElenco({
  tenantId,
  lotto,
  onStampata,
  onChiudi,
}: {
  tenantId: string;
  lotto: Lotto;
  onStampata: (x: StampaLotto) => void;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('lotti');
  const testi = useTestiPannello();
  const scheda = useQuery(querySchedaLotto(tenantId, lotto.sedeId, lotto.id));
  return (
    <PannelloLaterale
      aperto
      onChiudi={onChiudi}
      titolo={t('etichetta.titolo')}
      descrizione={t('voce', { materia: lotto.materia, codice: lotto.codice })}
      testi={testi}
    >
      {scheda.data ? (
        <ModuloEtichettaLotto
          nelPannello
          tenantId={tenantId}
          sedeId={lotto.sedeId}
          s={scheda.data}
          onStampata={onStampata}
          onAnnulla={onChiudi}
        />
      ) : (
        <CorpoPannello>
          {scheda.error ? <AvvisoErrore errore={scheda.error} /> : <p>{t('scheda.caricamento')}</p>}
        </CorpoPannello>
      )}
    </PannelloLaterale>
  );
}
