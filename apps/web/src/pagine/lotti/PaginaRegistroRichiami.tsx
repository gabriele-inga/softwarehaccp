import { durataLeggibile, type DettaglioRichiamo, type VoceRichiamo } from '@haccp/shared';
import {
  Badge,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryRichiami, queryRichiamo, useRichiami } from '../../api/richiami.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk } from '../accesso/comune.js';
import { Report } from './PaginaRichiamo.js';

const rottaElenco = getRouteApi('/t/$tenantId/richiami');
const rottaDettaglio = getRouteApi('/t/$tenantId/richiami/$richiamoId');
const classeVoce = classi(classiRigaElenco, 'flex-col items-start justify-center gap-0.5');
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
/** Classe aggiunta al body durante la stampa: resta visibile solo il report. */
const CLASSE_BODY_STAMPA = 'print:invisible';
const quando = (iso: string) => new Date(iso).toLocaleString('it-IT', { timeZone: 'Europe/Rome' });

function StatoRichiamo({ r }: { r: VoceRichiamo }) {
  const { t } = useTranslation('richiami');
  return r.chiusoIl ? (
    <Badge tono="neutro">{t('chiuso')}</Badge>
  ) : (
    <Badge tono={r.tipo === 'simulazione' ? 'info' : 'critico'}>{t('aperto')}</Badge>
  );
}

/** F-244: registro di simulazioni, ritiri e richiami della sede. */
export function PaginaRegistroRichiami() {
  const { t } = useTranslation('richiami');
  const { tenantId } = rottaElenco.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const elenco = useQuery({
    ...queryRichiami(tenantId, sede?.id ?? ''),
    enabled: Boolean(sede),
  });
  const richiami = elenco.data?.richiami ?? [];
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      <p className="text-sm text-neutro-600">{t('comeAprire')}</p>
      <Link to="/t/$tenantId/tracciabilita/clienti" params={{ tenantId }} className={classeLink}>
        {t('vaiTracciabilita')}
      </Link>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && richiami.length === 0 ? <p>{t('nessuno')}</p> : null}
      {richiami.length > 0 ? (
        <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda">
          {richiami.map((r) => (
            <li key={r.id} data-testid="voce-richiamo">
              <Link
                to="/t/$tenantId/richiami/$richiamoId"
                params={{ tenantId, richiamoId: r.id }}
                className={classeVoce}
              >
                <span className="flex flex-wrap items-center gap-2 font-medium">
                  {t('voce', { tipo: t(`tipi.${r.tipo}`), codice: r.origineCodice })}
                  <StatoRichiamo r={r} />
                </span>
                <span className="text-sm text-neutro-600">
                  {t('dettaglioVoce', { data: quando(r.apertoIl), nome: r.apertoDa })}
                  {r.durataSecondi !== null
                    ? ` · ${t('durata', { durata: durataLeggibile(r.durataSecondi) })}`
                    : ''}
                  {r.lottiBloccati > 0
                    ? ` · ${t('lottiBloccati', { count: r.lottiBloccati })}`
                    : ''}
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
    <p className="font-medium tabular-nums" role="timer">
      {t('cronometro', { durata: durataLeggibile(secondi) })}
    </p>
  );
}

function Testata({ r }: { r: DettaglioRichiamo }) {
  const { t } = useTranslation('richiami');
  return (
    <section className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
      <h2 className="flex flex-wrap items-center gap-2 text-titolo-sezione">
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
}: {
  tenantId: string;
  sedeId: string;
  richiamoId: string;
}) {
  const { t } = useTranslation('richiami');
  const { chiudi } = useRichiami(tenantId, sedeId);
  const [esito, setEsito] = useState('');
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!esito.trim()) return;
    chiudi.mutate({ id: richiamoId, esito: esito.trim() });
  }
  return (
    <section
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda print:hidden"
      aria-labelledby="chiusura-richiamo"
    >
      <h2 id="chiusura-richiamo" className="text-titolo-sezione">
        {t('chiudi')}
      </h2>
      <p className="text-sm text-neutro-600">{t('aiutoChiudi')}</p>
      {chiudi.isSuccess ? <AvvisoOk>{t('chiusoOk')}</AvvisoOk> : null}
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
        <Pulsante type="submit" className="self-start" disabled={chiudi.isPending || !esito.trim()}>
          {t('bottoneChiudi')}
        </Pulsante>
      </form>
    </section>
  );
}

/** F-244: un richiamo con l'albero salvato, cronometro, chiusura con esito e stampa. */
export function PaginaDettaglioRichiamo() {
  const { t } = useTranslation('richiami');
  const { tenantId, richiamoId } = rottaDettaglio.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const dettaglio = useQuery({
    ...queryRichiamo(tenantId, sede?.id ?? '', richiamoId),
    enabled: Boolean(sede),
  });
  const r = dettaglio.data;
  const approva = contesto.data?.permessi.richiami.approvazione ?? false;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      <Link
        to="/t/$tenantId/richiami"
        params={{ tenantId }}
        className={classi(classeLink, 'print:hidden')}
      >
        {t('indietro')}
      </Link>
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {r && sede ? (
        <>
          <div className="flex flex-col gap-3 print:hidden">
            {r.tipo === 'simulazione' && !r.chiusoIl ? <Cronometro apertoIl={r.apertoIl} /> : null}
            <Pulsante
              variante="secondario"
              className="self-start"
              onClick={() => {
                document.body.classList.add(CLASSE_BODY_STAMPA);
                try {
                  window.print();
                } finally {
                  document.body.classList.remove(CLASSE_BODY_STAMPA);
                }
              }}
            >
              {t('stampa')}
            </Pulsante>
          </div>
          {r.tipo === 'richiamo' ? <LinkAvvisi tenantId={tenantId} richiamoId={r.id} /> : null}
          <Report
            a={r.albero}
            simulazione={r.tipo === 'simulazione'}
            tenantId={tenantId}
            generatoIl={r.apertoIl}
            testa={<Testata r={r} />}
          />
          {approva && !r.chiusoIl ? (
            <Chiusura tenantId={tenantId} sedeId={sede.id} richiamoId={r.id} />
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}

/** F-249: avviso al consumatore e avviso di revoca, solo per i richiami al consumatore. */
function LinkAvvisi({ tenantId, richiamoId }: { tenantId: string; richiamoId: string }) {
  const { t } = useTranslation('avvisiRichiamo');
  return (
    <div className="flex flex-wrap gap-x-4 print:hidden">
      {(['richiamo', 'revoca'] as const).map((tipo) => (
        <Link
          key={tipo}
          to="/t/$tenantId/richiami/$richiamoId/avviso/$tipo"
          params={{ tenantId, richiamoId, tipo }}
          className={classeLink}
        >
          {t(`apri.${tipo}`)}
        </Link>
      ))}
    </div>
  );
}
