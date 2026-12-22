import {
  durataLeggibile,
  TIPI_RICHIAMO,
  type DettaglioRichiamo,
  type VoceRichiamo,
} from '@haccp/shared';
import {
  Badge,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, FileText, Plus, Printer, Timer } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryRichiami, queryRichiamo, useRichiami } from '../../api/richiami.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { stampaSola } from '../../componenti/stampa.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { SottotitoloElenco } from './comune-elenco.js';
import { Report } from './ReportTracciabilita.js';
import { contiene, ricercaRichiami, type RicercaRichiami } from './ricerca.js';

const rottaElenco = getRouteApi('/t/$tenantId/richiami');
const rottaDettaglio = getRouteApi('/t/$tenantId/richiami/$richiamoId');
const quando = (iso: string) => new Date(iso).toLocaleString('it-IT', { timeZone: 'Europe/Rome' });
const quandoBreve = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

function StatoRichiamo({ r }: { r: VoceRichiamo }) {
  const { t } = useTranslation('richiami');
  return r.chiusoIl ? (
    <Badge tono="neutro">{t('chiuso')}</Badge>
  ) : (
    <Badge tono={r.tipo === 'simulazione' ? 'info' : 'critico'}>{t('aperto')}</Badge>
  );
}

/**
 * F-244: registro di simulazioni, ritiri e richiami della sede. F-270: tabella con la barra
 * strumenti; una voce si apre dalla tracciabilità fino ai clienti, non da qui.
 */
export function PaginaRegistroRichiami() {
  const { t } = useTranslation('richiami');
  const { tenantId } = rottaElenco.useParams();
  const navigate = rottaElenco.useNavigate();
  const [filtri, setFiltri] = useState<RicercaRichiami>(rottaElenco.useSearch());
  const cambia = (nuovi: { cerca?: string; tipo?: string }) => {
    const puliti = ricercaRichiami({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const approva = contesto.data?.permessi.richiami.approvazione ?? false;
  const elenco = useQuery({
    ...queryRichiami(tenantId, sede?.id ?? ''),
    enabled: Boolean(sede),
  });
  const tutti = elenco.data?.richiami;
  const voci = tutti?.filter(
    (r) =>
      (!filtri.tipo || r.tipo === filtri.tipo) &&
      contiene(filtri.cerca ?? '', [r.origineCodice, r.motivo, r.apertoDa, r.esito]),
  );
  const dettaglio = (r: VoceRichiamo) => ({
    to: '/t/$tenantId/richiami/$richiamoId' as const,
    params: { tenantId, richiamoId: r.id },
  });
  const nomeDi = (r: VoceRichiamo) =>
    t('apriDi', {
      tipo: t(`tipi.${r.tipo}`),
      codice: r.origineCodice,
      data: quando(r.apertoIl),
    });

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <SottotitoloElenco
              sede={sede.nome}
              conteggio={voci ? t('conteggio', { count: voci.length }) : null}
            />
          ) : undefined
        }
        azioni={
          // F-405 (GASTRO-U4): un richiamo nasce dal lotto, quindi «Nuovo» porta alla sua ricerca.
          approva ? (
            <AzioniPagina
              azioni={[
                {
                  id: 'nuovo',
                  Icona: Plus,
                  etichetta: t('nuovo'),
                  spiegazione: t('spiegazioneNuovo'),
                  collegamento: (
                    <Link to="/t/$tenantId/tracciabilita/clienti" params={{ tenantId }} />
                  ),
                },
              ]}
            />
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
          <FiltroBarra etichetta={t('filtroTipo')}>
            <Selezione
              className="md:w-60"
              value={filtri.tipo ?? ''}
              onChange={(e) => {
                cambia({ tipo: e.target.value });
              }}
            >
              <option value="">{t('tuttiTipi')}</option>
              {TIPI_RICHIAMO.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        }
        filtriAttivi={filtri.tipo ? 1 : 0}
        onTogliFiltri={() => {
          cambia({ tipo: '' });
        }}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
            <p>{t('comeAprire')}</p>
          </Aiuto>
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={t('comeAprire')}
          azione={
            <Pulsante asChild variante="secondario">
              <Link to="/t/$tenantId/tracciabilita/clienti" params={{ tenantId }}>
                {t('vaiTracciabilita')}
              </Link>
            </Pulsante>
          }
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoConFiltri')} testo={t('senzaRisultati')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          idProva="voce-richiamo"
          voci={voci}
          chiave={(r) => r.id}
          colonne={[
            {
              id: 'tipo',
              titolo: t('colonne.tipo'),
              className: 'w-[24%]',
              cella: (r) => (
                <>
                  <Link {...dettaglio(r)} aria-label={nomeDi(r)} className={classeApriInTabella}>
                    {t(`tipi.${r.tipo}`)}
                  </Link>
                  <span className="block text-neutro-600 tabular-nums">
                    {t('lottoRiga', { codice: r.origineCodice })}
                  </span>
                </>
              ),
            },
            { id: 'motivo', titolo: t('colonne.motivo'), cella: (r) => r.motivo },
            {
              id: 'apertoIl',
              titolo: t('colonne.apertoIl'),
              className: 'w-40 tabular-nums',
              cella: (r) => (
                <>
                  <span className="whitespace-nowrap">{quandoBreve(r.apertoIl)}</span>
                  <span className="block text-neutro-600">{r.apertoDa}</span>
                </>
              ),
            },
            {
              id: 'durata',
              titolo: t('colonne.durata'),
              className: 'w-24 tabular-nums',
              cella: (r) =>
                r.durataSecondi === null ? <CellaVuota /> : durataLeggibile(r.durataSecondi),
            },
            {
              id: 'bloccati',
              titolo: t('colonne.bloccati'),
              className: 'w-32 text-right tabular-nums',
              cella: (r) => r.lottiBloccati,
            },
            {
              id: 'stato',
              titolo: t('colonne.stato'),
              className: 'w-24',
              cella: (r) => <StatoRichiamo r={r} />,
            },
          ]}
          riga={(r) => (
            <ContenutoRiga
              nome={t('voce', { tipo: t(`tipi.${r.tipo}`), codice: r.origineCodice })}
              stato={<StatoRichiamo r={r} />}
              dati={[
                t('dettaglioVoce', { data: quandoBreve(r.apertoIl), nome: r.apertoDa }),
                r.durataSecondi !== null &&
                  t('durata', { durata: durataLeggibile(r.durataSecondi) }),
                r.lottiBloccati > 0 && t('lottiBloccati', { count: r.lottiBloccati }),
              ]}
            >
              <span className="text-sm [overflow-wrap:anywhere]">{r.motivo}</span>
            </ContenutoRiga>
          )}
          apri={(r, proprieta) => <Link {...dettaglio(r)} aria-label={nomeDi(r)} {...proprieta} />}
          onApri={(r) => {
            void navigate(dettaglio(r));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}

/** Cronometro di una simulazione aperta: secondi dall'apertura, aggiornati ogni secondo. */
function Cronometro({ apertoIl }: { apertoIl: string }) {
  const { t } = useTranslation('richiami');
  const calcola = () => Math.max(0, Math.floor((Date.now() - Date.parse(apertoIl)) / 1000));
  const [secondi, setSecondi] = useState(calcola);
  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondi(calcola());
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `calcola` dipende solo da apertoIl
  }, [apertoIl]);
  return (
    <div className="flex items-center gap-2.5 rounded-lg bg-superficie px-4 py-3 shadow-scheda">
      <Timer aria-hidden="true" className="size-5 shrink-0 text-accento" />
      <p className="font-semibold tabular-nums" role="timer">
        {t('cronometro', { durata: durataLeggibile(secondi) })}
      </p>
    </div>
  );
}

function Testata({ r }: { r: DettaglioRichiamo }) {
  const { t } = useTranslation('richiami');
  return (
    <section className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
      {/* A schermo tipo e stato sono già il titolo della pagina; sulla carta servono qui. */}
      <h2 className="hidden flex-wrap items-center gap-2 text-titolo-sezione print:flex">
        {t(`tipi.${r.tipo}`)}
        <StatoRichiamo r={r} />
      </h2>
      <p>{t('motivoValore', { motivo: r.motivo })}</p>
      <p className="text-sm text-neutro-600">
        {t('apertoIl', { data: quando(r.apertoIl), nome: r.apertoDa })}
      </p>
      {r.chiusoIl ? (
        <p className="text-sm text-neutro-600">
          {t('chiusoIl', { data: quando(r.chiusoIl), nome: r.chiusoDa ?? '' })}
        </p>
      ) : null}
      {r.durataSecondi !== null ? (
        <p className="font-medium">{t('durata', { durata: durataLeggibile(r.durataSecondi) })}</p>
      ) : null}
      {r.lottiBloccati > 0 ? <p>{t('lottiBloccati', { count: r.lottiBloccati })}</p> : null}
      {r.esito ? <p>{t('esitoValore', { esito: r.esito })}</p> : null}
      <p className="text-sm text-neutro-600">{t('alberoSalvato')}</p>
    </section>
  );
}

function Chiusura({
  tenantId,
  sedeId,
  richiamoId,
  onChiuso,
}: {
  tenantId: string;
  sedeId: string;
  richiamoId: string;
  onChiuso: () => void;
}) {
  const { t } = useTranslation('richiami');
  const { chiudi } = useRichiami(tenantId, sedeId);
  const [esito, setEsito] = useState('');
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!esito.trim()) return;
    chiudi.mutate({ id: richiamoId, esito: esito.trim() }, { onSuccess: onChiuso });
  }
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby="chiusura-richiamo"
    >
      <h2 id="chiusura-richiamo" className="text-titolo-sezione">
        {t('chiudi')}
      </h2>
      <p className="text-sm text-neutro-600">{t('aiutoChiudi')}</p>
      {chiudi.error ? <AvvisoErrore errore={chiudi.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-3">
        <Campo
          etichetta={t('esito')}
          value={esito}
          maxLength={2000}
          required
          onChange={(e) => {
            setEsito(e.target.value);
          }}
        />
        <Pulsante type="submit" disabled={chiudi.isPending || !esito.trim()}>
          {t('bottoneChiudi')}
        </Pulsante>
      </form>
    </section>
  );
}

/**
 * F-244: un richiamo con l'albero salvato, cronometro, chiusura con esito e stampa. F-270: il
 * report a sinistra e, da 1024 px, cronometro, avvisi e chiusura a destra (prima sul telefono).
 */
export function PaginaDettaglioRichiamo() {
  const { t } = useTranslation('richiami');
  const { tenantId, richiamoId } = rottaDettaglio.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const dettaglio = useQuery({
    ...queryRichiamo(tenantId, sede?.id ?? '', richiamoId),
    enabled: Boolean(sede),
  });
  const [appenaChiuso, setAppenaChiuso] = useState(false);
  const r = dettaglio.data;
  const approva = contesto.data?.permessi.richiami.approvazione ?? false;
  const corre = r?.tipo === 'simulazione' && !r.chiusoIl;
  const daChiudere = approva && r && !r.chiusoIl;
  const diLato = corre || r?.tipo === 'richiamo' || daChiudere;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={r ? t(`tipi.${r.tipo}`) : t('titolo')}
        sottotitolo={
          r && sede ? `${sede.nome} · ${t('lottoRiga', { codice: r.origineCodice })}` : sede?.nome
        }
        accessori={r ? <StatoRichiamo r={r} /> : null}
        indietro={
          <Indietro
            nome={t('indietro')}
            collegamento={<Link to="/t/$tenantId/richiami" params={{ tenantId }} />}
          />
        }
        azioni={
          r ? (
            <AzioniPagina
              azioni={[
                {
                  id: 'stampa',
                  Icona: Printer,
                  etichetta: t('stampa'),
                  spiegazione: t('spiegazioneStampa'),
                  onScegli: stampaSola,
                },
              ]}
            />
          ) : null
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {sede && dettaglio.isPending ? <AttesaElenco /> : null}
      {appenaChiuso && r?.chiusoIl ? <AvvisoOk>{t('chiusoOk')}</AvvisoOk> : null}
      {r && sede ? (
        <div
          className={classi(
            'flex flex-col gap-4',
            diLato &&
              'lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]',
          )}
        >
          {diLato ? (
            <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-22 lg:col-start-2 lg:row-start-1 print:hidden">
              {corre ? <Cronometro apertoIl={r.apertoIl} /> : null}
              {r.tipo === 'richiamo' ? <LinkAvvisi tenantId={tenantId} richiamoId={r.id} /> : null}
              {daChiudere ? (
                <Chiusura
                  tenantId={tenantId}
                  sedeId={sede.id}
                  richiamoId={r.id}
                  onChiuso={() => {
                    setAppenaChiuso(true);
                  }}
                />
              ) : null}
            </div>
          ) : null}
          <div className={classi('min-w-0', diLato && 'lg:col-start-1 lg:row-start-1')}>
            <Report
              a={r.albero}
              simulazione={r.tipo === 'simulazione'}
              tenantId={tenantId}
              generatoIl={r.apertoIl}
              testa={<Testata r={r} />}
              affiancato={!diLato}
            />
          </div>
        </div>
      ) : null}
    </ContenitorePagina>
  );
}

/** F-249: avviso al consumatore e avviso di revoca, solo per i richiami al consumatore. */
function LinkAvvisi({ tenantId, richiamoId }: { tenantId: string; richiamoId: string }) {
  const { t } = useTranslation('avvisiRichiamo');
  return (
    <Scheda className="gap-1">
      <IntestazioneScheda titolo={t('titoloGruppo')} />
      {(['richiamo', 'revoca'] as const).map((tipo) => (
        <Link
          key={tipo}
          to="/t/$tenantId/richiami/$richiamoId/avviso/$tipo"
          params={{ tenantId, richiamoId, tipo }}
          className="-mx-2 flex min-h-tocco items-center gap-2.5 rounded-md px-2 font-medium text-neutro-900 hover:bg-primario/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento md:min-h-10 md:text-sm"
        >
          <FileText aria-hidden="true" className="size-4.5 shrink-0 text-accento" />
          <span className="min-w-0 flex-1">{t(`apri.${tipo}`)}</span>
          <ChevronRight aria-hidden="true" className="size-4.5 shrink-0 text-neutro-600" />
        </Link>
      ))}
    </Scheda>
  );
}
