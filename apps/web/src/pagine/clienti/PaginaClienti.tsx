import { schemaClienti, type Cliente } from '@haccp/shared';
import {
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Scheda,
  Segmenti,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
  type Colonna,
} from '../../componenti/elenco/TabellaElenco.js';
import { contiene } from '../lotti/ricerca.js';
import { DaFare, SogliaFerme } from './DaFare.js';
import { ScadenziarioClienti } from './ScadenziarioClienti.js';
import { useGiorniFerme } from './soglia-ferme.js';
import {
  CHIAVI_ORDINE,
  direzioneIniziale,
  giorniDallUltima,
  haProblemi,
  ordinaClienti,
  type ChiaveOrdine,
  type Ordine,
} from './ordina.js';

/** F-433: la soglia delle registrazioni ferme scelta dal consulente va al server. */
const queryClienti = (giorniFermo: number) => ({
  queryKey: ['consulente', 'clienti', giorniFermo] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.get(`/consulente/clienti?giorniFermo=${String(giorniFermo)}`, schemaClienti, signal),
});

/**
 * F-433: quando è stata fatta l'ultima registrazione, in parole («oggi», «6 giorni fa»); se il
 * cliente è fermo lo dice in rosso. Mai chi l'ha fatta (nessun nome di dipendente).
 */
function UltimaRegistrazione({ c }: { c: Cliente }) {
  const { t } = useTranslation('clienti');
  const giorni = giorniDallUltima(c);
  if (c.registrazioniFerme)
    return (
      <IndicatoreStato stato="critico">
        {giorni === null ? t('ferme.mai') : t('ferme.da', { count: giorni })}
      </IndicatoreStato>
    );
  if (giorni === null) return <CellaVuota />;
  return <span>{t('ultima.giorni', { count: giorni })}</span>;
}

/**
 * F-403 (B-08): tutti i problemi con i conteggi, dal più grave (NC aperte) al meno grave; «da
 * configurare» si aggiunge e non li nasconde.
 */
function Semaforo({ c }: { c: Cliente }) {
  const { t } = useTranslation('clienti');
  const daConfigurare = c.punti === 0 || c.puntiDaConfigurare > 0;
  if (!haProblemi(c)) return <IndicatoreStato stato="ok">{t('inOrdine')}</IndicatoreStato>;
  return (
    <span className="flex flex-wrap gap-2">
      {c.registrazioniFerme ? <UltimaRegistrazione c={c} /> : null}
      {c.ncAperte > 0 ? (
        <IndicatoreStato stato="critico">
          {t('ncAperte', { count: c.ncAperte })}
          {c.ncGravi > 0 ? ` (${t('ncGravi', { count: c.ncGravi })})` : ''}
        </IndicatoreStato>
      ) : null}
      {c.mancati > 0 ? (
        <IndicatoreStato stato="attenzione">{t('mancati', { count: c.mancati })}</IndicatoreStato>
      ) : null}
      {c.scadenze > 0 ? (
        <IndicatoreStato stato="attenzione">{t('scadenze', { count: c.scadenze })}</IndicatoreStato>
      ) : null}
      {c.riesami > 0 ? (
        <IndicatoreStato stato="attenzione">{t('riesami', { count: c.riesami })}</IndicatoreStato>
      ) : null}
      {c.daApprovare > 0 ? (
        <IndicatoreStato stato="attenzione">
          {t('daApprovare', { count: c.daApprovare })}
        </IndicatoreStato>
      ) : null}
      {c.valoriEsempio > 0 ? (
        <IndicatoreStato stato="attenzione">
          {t('valoriEsempio', { count: c.valoriEsempio })}
        </IndicatoreStato>
      ) : null}
      {daConfigurare ? (
        <IndicatoreStato stato="attenzione">{t('daConfigurare')}</IndicatoreStato>
      ) : null}
    </span>
  );
}

/** F-430: il numero di una colonna; zero in grigio, altrimenti evidenziato. */
function Conteggio({
  n,
  stato = 'attenzione',
  dettaglio,
}: {
  n: number;
  stato?: 'attenzione' | 'critico';
  dettaglio?: string | undefined;
}) {
  if (n === 0 && !dettaglio) return <span className="text-neutro-600 tabular-nums">0</span>;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {n > 0 ? (
        <IndicatoreStato stato={stato}>
          <span className="tabular-nums">{n}</span>
        </IndicatoreStato>
      ) : (
        <span className="text-neutro-600 tabular-nums">0</span>
      )}
      {dettaglio ? <span className="text-sm text-neutro-600">{dettaglio}</span> : null}
    </span>
  );
}

/**
 * F-023 (docs/07 W-04): le aziende in cui si è Consulente, con il semaforo di sintesi; un tocco
 * apre l'azienda (stesso login, contesto dell'azienda scelta). F-270: elenco a tutta larghezza con
 * la barra strumenti, di solito dentro una finestra sopra il programma (`FinestraProgramma`).
 */
export function PaginaClienti() {
  const { t } = useTranslation('clienti');
  const navigate = useNavigate();
  const [giorniFermo, setGiorniFermo] = useGiorniFerme();
  const clienti = useQuery(queryClienti(giorniFermo));
  const [q, setQ] = useState('');
  // F-434: si apre su «Da fare»; la tabella di F-430 resta come «Riepilogo».
  const [vista, setVista] = useState<'dafare' | 'riepilogo' | 'scadenziario'>('dafare');
  /** F-434: lo scadenziario aperto da un motivo parte filtrato su quell'azienda. */
  const [scadenzeDi, setScadenzeDi] = useState('');
  const [soloProblemi, setSoloProblemi] = useState(false);
  const [ordine, setOrdine] = useState<Ordine>({ chiave: 'problemi', direzione: 'desc' });
  const tutti = clienti.data?.clienti;
  const elenco = ordinaClienti(
    tutti?.filter((c) => contiene(q, [c.ragioneSociale]) && (!soloProblemi || haProblemi(c))) ?? [],
    ordine,
  );
  const scegli = (chiave: ChiaveOrdine) => {
    setOrdine((o) =>
      o.chiave === chiave
        ? { chiave, direzione: o.direzione === 'asc' ? 'desc' : 'asc' }
        : { chiave, direzione: direzioneIniziale(chiave) },
    );
  };
  /** Colonna ordinabile per `chiave`. */
  const ordinabile = (
    chiave: ChiaveOrdine,
    colonna: Omit<Colonna<Cliente>, 'ordinamento'>,
  ): Colonna<Cliente> => ({
    ...colonna,
    ordinamento: {
      direzione: ordine.chiave === chiave ? ordine.direzione : null,
      onOrdina: () => {
        scegli(chiave);
      },
    },
  });
  const azienda = (c: Cliente) => ({
    to: '/t/$tenantId' as const,
    params: { tenantId: c.tenantId },
  });
  /** F-433: nella riga del telefono l'ultima registrazione, se il cliente non è già «fermo». */
  const ultimaInParole = (c: Cliente) => {
    const giorni = giorniDallUltima(c);
    return giorni === null || c.registrazioniFerme
      ? undefined
      : t('ultima.riga', { quando: t('ultima.giorni', { count: giorni }) });
  };
  const daConfigurare = (c: Cliente) =>
    c.puntiDaConfigurare > 0 ? t('puntiDaConfigurare', { count: c.puntiDaConfigurare }) : undefined;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo', { count: tutti?.length ?? 0 })} />
      {tutti && tutti.length > 0 ? (
        <Segmenti
          etichetta={t('viste.etichetta')}
          opzioni={(['dafare', 'riepilogo', 'scadenziario'] as const).map((v) => ({
            valore: v,
            etichetta: t(`viste.${v}`),
          }))}
          valore={vista}
          onCambia={(v) => {
            setScadenzeDi('');
            setVista(v);
          }}
          className="w-full md:w-[28rem]"
        />
      ) : null}
      {vista === 'scadenziario' && tutti && tutti.length > 0 ? (
        <ScadenziarioClienti key={scadenzeDi} clienti={tutti} tenantIniziale={scadenzeDi} />
      ) : vista === 'dafare' && tutti && tutti.length > 0 ? (
        <DaFare
          clienti={tutti}
          giorniFermo={giorniFermo}
          onGiorniFermo={setGiorniFermo}
          onScadenze={(tenantId) => {
            setScadenzeDi(tenantId);
            setVista('scadenziario');
          }}
        />
      ) : (
        <>
          <BarraStrumenti
            ricerca={{
              etichetta: t('cerca'),
              valore: q,
              onCambia: setQ,
            }}
            filtri={
              <>
                <FiltroBarra etichetta={t('ordinaPer')}>
                  <Selezione
                    className="md:w-56"
                    value={ordine.chiave}
                    onChange={(e) => {
                      const chiave = CHIAVI_ORDINE.find((k) => k === e.target.value) ?? 'problemi';
                      setOrdine({ chiave, direzione: direzioneIniziale(chiave) });
                    }}
                  >
                    {CHIAVI_ORDINE.map((k) => (
                      <option key={k} value={k}>
                        {t(`ordine.${k}`)}
                      </option>
                    ))}
                  </Selezione>
                </FiltroBarra>
                <SogliaFerme giorni={giorniFermo} onCambia={setGiorniFermo} />
                <FiltroCasella
                  etichetta={t('soloProblemi')}
                  attivo={soloProblemi}
                  onCambia={setSoloProblemi}
                />
              </>
            }
            filtriAttivi={soloProblemi ? 1 : 0}
            onTogliFiltri={() => {
              setSoloProblemi(false);
            }}
          />
          {clienti.error ? <AvvisoErrore errore={clienti.error} /> : null}
          {clienti.isPending ? <AttesaElenco /> : null}
          {tutti?.length === 0 ? (
            <Scheda>
              <p className="text-neutro-600">{t('nessuno')}</p>
            </Scheda>
          ) : null}
          {tutti && tutti.length > 0 && elenco.length === 0 ? (
            soloProblemi && q === '' ? (
              <ElencoVuoto titolo={t('nessunProblema')} testo={t('togliFiltro')} />
            ) : (
              <ElencoVuoto titolo={t('nessunRisultato')} testo={t('cambiaRicerca')} />
            )
          ) : null}
          {elenco.length > 0 ? (
            <TabellaElenco
              etichetta={t('elenco')}
              voci={elenco}
              chiave={(c) => c.tenantId}
              colonne={[
                ordinabile('azienda', {
                  id: 'azienda',
                  titolo: t('colonne.azienda'),
                  cella: (c) => (
                    <Link
                      {...azienda(c)}
                      aria-label={t('apri', { nome: c.ragioneSociale })}
                      className={classeApriInTabella}
                    >
                      {c.ragioneSociale}
                    </Link>
                  ),
                }),
                {
                  id: 'sedi',
                  titolo: t('colonne.sedi'),
                  className: 'w-24',
                  cella: (c) => t('sedi', { count: c.sedi }),
                },
                ordinabile('nc', {
                  id: 'nc',
                  titolo: t('colonne.nc'),
                  className: 'w-36',
                  cella: (c) => (
                    <Conteggio
                      n={c.ncAperte}
                      stato="critico"
                      dettaglio={c.ncGravi > 0 ? t('ncGravi', { count: c.ncGravi }) : undefined}
                    />
                  ),
                }),
                ordinabile('ultima', {
                  id: 'ultima',
                  titolo: t('colonne.ultima'),
                  className: 'w-44',
                  cella: (c) => <UltimaRegistrazione c={c} />,
                }),
                ordinabile('mancati', {
                  id: 'mancati',
                  titolo: t('colonne.mancati'),
                  className: 'w-32',
                  cella: (c) => (
                    <Conteggio
                      n={c.mancati}
                      dettaglio={c.attesi > 0 ? t('suAttesi', { count: c.attesi }) : undefined}
                    />
                  ),
                }),
                ordinabile('scadute', {
                  id: 'scadute',
                  titolo: t('colonne.scadute'),
                  className: 'w-40',
                  cella: (c) => (
                    <Conteggio
                      n={c.scadute}
                      stato="critico"
                      dettaglio={
                        c.scadenze > c.scadute
                          ? t('inPreavviso', { count: c.scadenze - c.scadute })
                          : undefined
                      }
                    />
                  ),
                }),
                ordinabile('esempio', {
                  id: 'esempio',
                  titolo: t('colonne.esempio'),
                  className: 'w-28',
                  cella: (c) => <Conteggio n={c.valoriEsempio} />,
                }),
                ordinabile('riesami', {
                  id: 'riesami',
                  titolo: t('colonne.riesami'),
                  className: 'w-28',
                  cella: (c) => <Conteggio n={c.riesami} />,
                }),
                ordinabile('approvazioni', {
                  id: 'approvazioni',
                  titolo: t('colonne.approvazioni'),
                  className: 'w-32',
                  cella: (c) => <Conteggio n={c.daApprovare} />,
                }),
                {
                  id: 'configurazione',
                  titolo: t('colonne.configurazione'),
                  className: 'w-52',
                  cella: (c) =>
                    daConfigurare(c) ?? (c.punti === 0 ? t('daConfigurare') : <CellaVuota />),
                },
              ]}
              riga={(c) => (
                <span id={`sintesi-${c.tenantId}`} className="flex min-w-0 flex-col gap-1">
                  <ContenutoRiga
                    nome={c.ragioneSociale}
                    stato={<Semaforo c={c} />}
                    dati={[t('sedi', { count: c.sedi }), ultimaInParole(c), daConfigurare(c)]}
                  />
                </span>
              )}
              apri={(c, proprieta) => (
                <Link
                  {...azienda(c)}
                  aria-label={t('apri', { nome: c.ragioneSociale })}
                  aria-describedby={`sintesi-${c.tenantId}`}
                  {...proprieta}
                />
              )}
              onApri={(c) => {
                void navigate(azienda(c));
              }}
            />
          ) : null}
          <p className="text-sm text-neutro-600">{t('nota')}</p>
        </>
      )}
    </ContenitorePagina>
  );
}
