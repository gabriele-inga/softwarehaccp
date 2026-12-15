import {
  Avviso,
  Badge,
  ContenitorePagina,
  IntestazionePagina,
  PannelloLaterale,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClipboardList, Package, Printer, Route, Tag } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { querySchedaLotto } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { scegliSede } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  AttesaDettaglio,
  CollegamentoDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import {
  codiceLotto,
  FoglioEtichettaLotto,
  ModuloEtichettaLotto,
  type StampaLotto,
} from './EtichettaLotto.js';

const rotta = getRouteApi('/t/$tenantId/lotti/$sedeId/$lottoId');
const data = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
const giorno = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    // Anno a 4 cifre come nel resto della scheda (issue #186).
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

/**
 * F-242: scheda del lotto di materia prima, destinazione del QR dell'etichetta. Senza sessione
 * il 401 porta all'accesso con il ritorno qui (come ogni pagina dell'azienda); i dati li mostra
 * solo l'api, a chi è nella stessa azienda e ha la sede del lotto in ambito ("non trovato").
 * F-270: a destra (prima sul telefono) stato, scadenza e collegamenti; la stampa dell'etichetta
 * si prepara nel pannello laterale.
 */
export function PaginaLotto() {
  const { t } = useTranslation('lotti');
  const testi = useTestiPannello();
  const { tenantId, sedeId, lottoId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery({ ...querySchedaLotto(tenantId, sedeId, lottoId), retry: false });
  const [foglio, setFoglio] = useState<StampaLotto | null>(null);
  const [stampa, setStampa] = useState(false);
  const s = scheda.data;
  // Aperto dal QR: la sede del lotto diventa quella corrente.
  useEffect(() => {
    if (s) scegliSede(tenantId, s.sedeId);
  }, [s, tenantId]);
  const puoStampare = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );
  const nonTrovato = scheda.error instanceof ErroreApi && [403, 404].includes(scheda.error.stato);
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={s ? t('scheda.titolo', { codice: codiceLotto(s) }) : t('scheda.caricamento')}
        sottotitolo={s?.materia}
        indietro={
          <Indietro
            nome={t('scheda.torna')}
            collegamento={<Link to="/t/$tenantId/lotti" params={{ tenantId }} />}
          />
        }
        azioni={
          s && puoStampare ? (
            <Pulsante
              onClick={() => {
                setFoglio(null);
                setStampa(true);
              }}
            >
              <Printer aria-hidden="true" className="size-4" />
              {t('etichetta.stampa')}
            </Pulsante>
          ) : null
        }
      />
      {nonTrovato ? <Avviso tono="attenzione">{t('scheda.nonTrovato')}</Avviso> : null}
      {scheda.error && !nonTrovato ? <AvvisoErrore errore={scheda.error} /> : null}
      {scheda.isPending ? <AttesaDettaglio /> : null}
      {foglio ? (
        <FoglioEtichettaLotto
          key={`${foglio.e.scheda.id}-${String(foglio.e.scheda.stampe)}`}
          tenantId={tenantId}
          {...foglio}
          puoStampare={puoStampare}
          onStampata={setFoglio}
        />
      ) : null}
      {s ? (
        <DueColonne
          lato={
            <Riepilogo
              stato={
                <Badge tono={s.esaurito ? 'neutro' : 'successo'}>
                  {s.esaurito ? t('scheda.esaurito') : t('scheda.inGiacenza')}
                </Badge>
              }
              azioni={
                <div className="flex flex-col border-t border-primario/10 pt-2">
                  <CollegamentoDettaglio
                    Icona={Route}
                    collegamento={
                      <Link
                        to="/t/$tenantId/tracciabilita"
                        params={{ tenantId }}
                        search={{ lotto: s.id }}
                      />
                    }
                  >
                    {t('scheda.tracciabilita')}
                  </CollegamentoDettaglio>
                  {s.registrazioneId ? (
                    <CollegamentoDettaglio
                      Icona={ClipboardList}
                      collegamento={
                        <Link
                          to="/t/$tenantId/registri/$registrazioneId"
                          params={{ tenantId, registrazioneId: s.registrazioneId }}
                        />
                      }
                    >
                      {t('scheda.ricevimento')}
                    </CollegamentoDettaglio>
                  ) : null}
                </div>
              }
            >
              <Dato
                etichetta={s.tipoScadenza === 'tmc' ? t('scheda.tmc') : t('scheda.scadenza')}
                largo
              >
                <span className="text-titolo-sezione">
                  {s.scadenza ? data(s.scadenza) : t('scheda.senzaScadenza')}
                </span>
              </Dato>
              {s.quantita !== null ? (
                <Dato etichetta={t('scheda.quantita')}>
                  {`${String(s.quantita).replace('.', ',')} ${s.unita ?? ''}`.trim()}
                </Dato>
              ) : null}
              <Dato etichetta={t('scheda.ricevuto')}>{giorno(s.ricevutoIl)}</Dato>
            </Riepilogo>
          }
        >
          <SchedaElenco titolo={t('scheda.dati')} Icona={Package} inAttesa={false}>
            <dl className="grid gap-x-6 gap-y-3 p-4 text-sm sm:grid-cols-2">
              <Dato etichetta={t('scheda.materia')}>{s.materia}</Dato>
              <Dato etichetta={t('scheda.fornitore')}>
                {s.fornitore ?? t('scheda.senzaFornitore')}
              </Dato>
              {s.codiceInterno ? (
                <>
                  <Dato etichetta={t('scheda.codiceInterno')}>{s.codiceInterno}</Dato>
                  <Dato etichetta={t('scheda.codiceFornitore')}>{s.codice}</Dato>
                </>
              ) : (
                <Dato etichetta={t('scheda.codice')}>{s.codice}</Dato>
              )}
            </dl>
          </SchedaElenco>
          <SchedaElenco titolo={t('scheda.etichetta')} Icona={Tag} inAttesa={false}>
            <div className="flex flex-wrap items-center gap-4 p-4">
              {/* Fondo chiaro anche nel tema scuro: il QR lo legge una fotocamera. */}
              <img
                src={s.qr}
                alt={t('scheda.qr')}
                className="size-32 shrink-0 rounded-md bg-superficie p-1 tema-chiaro"
              />
              <p className="min-w-0 flex-1 basis-40 text-sm text-neutro-600">
                {s.stampe === 0
                  ? t('scheda.maiStampata')
                  : t('scheda.stampe', {
                      count: s.stampe,
                      quando: s.ultimaStampa ? dataOra(s.ultimaStampa) : '',
                    })}
              </p>
            </div>
          </SchedaElenco>
        </DueColonne>
      ) : null}
      {s && stampa ? (
        <PannelloLaterale
          aperto
          onChiudi={() => {
            setStampa(false);
          }}
          titolo={t('etichetta.titolo')}
          descrizione={t('voce', { materia: s.materia, codice: codiceLotto(s) })}
          testi={testi}
        >
          <ModuloEtichettaLotto
            tenantId={tenantId}
            sedeId={s.sedeId}
            s={s}
            onStampata={(x) => {
              setStampa(false);
              setFoglio(x);
            }}
          />
        </PannelloLaterale>
      ) : null}
    </ContenitorePagina>
  );
}
