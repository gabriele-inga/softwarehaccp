import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { querySchedaLotto } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { scegliSede } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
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
const classeLink = 'flex min-h-tocco items-center font-medium text-accento underline';

/**
 * F-242: scheda del lotto di materia prima, destinazione del QR dell'etichetta. Senza sessione
 * il 401 porta all'accesso con il ritorno qui (come ogni pagina dell'azienda); i dati li mostra
 * solo l'api, a chi è nella stessa azienda e ha la sede del lotto in ambito ("non trovato").
 */
export function PaginaLotto() {
  const { t } = useTranslation('lotti');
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={s ? t('scheda.titolo', { codice: codiceLotto(s) }) : t('scheda.caricamento')}
        sottotitolo={s?.materia}
      />
      {nonTrovato ? <Avviso tono="attenzione">{t('scheda.nonTrovato')}</Avviso> : null}
      {scheda.error && !nonTrovato ? <AvvisoErrore errore={scheda.error} /> : null}
      {s ? (
        <>
          <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
            <div className="flex flex-wrap items-start gap-4">
              <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-neutro-600">{t('scheda.materia')}:</dt>
                <dd>{s.materia}</dd>
                {s.codiceInterno ? (
                  <>
                    <dt className="text-neutro-600">{t('scheda.codiceInterno')}:</dt>
                    <dd className="font-semibold">{s.codiceInterno}</dd>
                    <dt className="text-neutro-600">{t('scheda.codiceFornitore')}:</dt>
                    <dd>{s.codice}</dd>
                  </>
                ) : (
                  <>
                    <dt className="text-neutro-600">{t('scheda.codice')}:</dt>
                    <dd className="font-semibold">{s.codice}</dd>
                  </>
                )}
                <dt className="text-neutro-600">{t('scheda.fornitore')}:</dt>
                <dd>{s.fornitore ?? t('scheda.senzaFornitore')}</dd>
                <dt className="text-neutro-600">
                  {s.tipoScadenza === 'tmc' ? t('scheda.tmc') : t('scheda.scadenza')}:
                </dt>
                <dd>{s.scadenza ? data(s.scadenza) : t('scheda.senzaScadenza')}</dd>
                {s.quantita !== null ? (
                  <>
                    <dt className="text-neutro-600">{t('scheda.quantita')}:</dt>
                    <dd>{`${String(s.quantita).replace('.', ',')} ${s.unita ?? ''}`.trim()}</dd>
                  </>
                ) : null}
                <dt className="text-neutro-600">{t('scheda.ricevuto')}:</dt>
                <dd>{giorno(s.ricevutoIl)}</dd>
                <dt className="text-neutro-600">{t('scheda.stato')}:</dt>
                <dd>{s.esaurito ? t('scheda.esaurito') : t('scheda.inGiacenza')}</dd>
              </dl>
              <img src={s.qr} alt={t('scheda.qr')} className="size-32 shrink-0" />
            </div>
            <p className="text-sm text-neutro-600">
              {s.stampe === 0
                ? t('scheda.maiStampata')
                : t('scheda.stampe', {
                    count: s.stampe,
                    quando: s.ultimaStampa ? dataOra(s.ultimaStampa) : '',
                  })}
            </p>
            <nav className="flex flex-wrap gap-x-4">
              {s.registrazioneId ? (
                <Link
                  to="/t/$tenantId/registri/$registrazioneId"
                  params={{ tenantId, registrazioneId: s.registrazioneId }}
                  className={classeLink}
                >
                  {t('scheda.ricevimento')}
                </Link>
              ) : null}
              <Link
                to="/t/$tenantId/tracciabilita"
                params={{ tenantId }}
                search={{ lotto: s.id }}
                className={classeLink}
              >
                {t('scheda.tracciabilita')}
              </Link>
              <Link to="/t/$tenantId/lotti" params={{ tenantId }} className={classeLink}>
                {t('scheda.tuttiILotti')}
              </Link>
            </nav>
          </section>
          {puoStampare ? (
            <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              <h2 className="text-titolo-sezione">{t('etichetta.titolo')}</h2>
              {stampa ? (
                <ModuloEtichettaLotto
                  tenantId={tenantId}
                  sedeId={s.sedeId}
                  s={s}
                  onStampata={(x) => {
                    setStampa(false);
                    setFoglio(x);
                  }}
                  onAnnulla={() => {
                    setStampa(false);
                  }}
                />
              ) : (
                <Pulsante
                  type="button"
                  className="self-start"
                  onClick={() => {
                    setFoglio(null);
                    setStampa(true);
                  }}
                >
                  {t('etichetta.stampa')}
                </Pulsante>
              )}
            </section>
          ) : null}
          {foglio ? (
            <FoglioEtichettaLotto
              key={`${foglio.e.scheda.id}-${String(foglio.e.scheda.stampe)}`}
              tenantId={tenantId}
              {...foglio}
              puoStampare={puoStampare}
              onStampata={setFoglio}
            />
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
