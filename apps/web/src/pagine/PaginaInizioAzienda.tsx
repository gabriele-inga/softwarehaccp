import { formattaData } from '@haccp/shared';
import { Avviso, ContenitorePagina, Scheda, Scheletro } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, Navigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryContesto, querySedi, querySessione } from '../api/query.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { PaginaDashboard } from './PaginaDashboard.js';
import { PaginaOggi } from './PaginaOggi.js';

const rotta = getRouteApi('/t/$tenantId/');

/**
 * F-262 (difetto M-01): mentre contesto e sedi arrivano non si sa ancora quale pagina iniziale
 * spetta a chi guarda. Al posto del vecchio segnaposto, le sagome di banner e schede.
 */
function InizioInCaricamento() {
  const { t } = useTranslation('comune');
  return (
    <ContenitorePagina
      className="max-w-[82.5rem] md:gap-5"
      aria-busy="true"
      data-testid="inizio-in-caricamento"
    >
      <p role="status" className="sr-only">
        {t('caricamento')}
      </p>
      <div className="flex flex-col gap-2">
        <Scheletro className="h-8 w-44" />
        <Scheletro className="h-4 w-64 max-w-full" />
      </div>
      <Scheletro className="h-24 w-full rounded-xl md:h-40" />
      <div className="grid grid-cols-2 gap-2 md:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Scheletro key={i} className="h-28 rounded-lg md:h-32" />
        ))}
      </div>
      <Scheletro className="h-64 w-full rounded-lg" />
    </ContenitorePagina>
  );
}

/**
 * Pagina iniziale dell'azienda: il cruscotto per chi ce l'ha (F-072), i controlli di oggi per chi
 * registra (F-032), altrimenti un segnaposto con il collegamento al menu.
 */
export function PaginaInizioAzienda() {
  const { t } = useTranslation('inizio');
  const { t: tAvvio } = useTranslation('avvio');
  const { tenantId } = rotta.useParams();
  const { data } = useQuery(querySessione);
  const azienda = data?.membership.find((m) => m.tenantId === tenantId);
  const { sede, sedi, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elencoSedi = useQuery(querySedi(tenantId));
  // In attesa della prima risposta. Dopo un errore (rete assente, tentativi in corso) si passa
  // subito al segnaposto: è l'unica cosa che si può mostrare senza quei dati.
  const inCaricamento =
    (contesto.isPending && contesto.failureCount === 0) ||
    (elencoSedi.isPending && elencoSedi.failureCount === 0);
  const puoCreareSedi =
    contesto.data?.sedi === '*' &&
    ['scrittura', 'gestione'].includes(contesto.data.permessi.anagrafica.livello);

  // F-032: chi registra i controlli entra direttamente nei controlli di oggi della sua sede.
  const registra = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? '',
  );
  // F-072: chi ha il cruscotto (Responsabile, Amministratore, Consulente…) entra lì.
  const cruscotto = (contesto.data?.permessi.dashboard.livello ?? 'nessuno') !== 'nessuno';
  // F-025: azienda appena creata (nessuna sede) ⇒ si continua con l'avvio guidato.
  if (caricate && sedi.length === 0 && puoCreareSedi)
    return <Navigate to="/t/$tenantId/avvio" params={{ tenantId }} replace />;
  if (cruscotto && sede)
    return (
      <PaginaDashboard
        tenantId={tenantId}
        sedeId={sede.id}
        sedeNome={sede.nome}
        registra={registra}
      />
    );
  if (registra && sede) return <PaginaOggi tenantId={tenantId} sedeId={sede.id} inizio />;
  // Il segnaposto solo quando davvero non ci sono né cruscotto né controlli.
  if (inCaricamento) return <InizioInCaricamento />;

  return (
    <ContenitorePagina>
      {/* Senza <header>: nei test l'unico "banner" è la barra superiore della shell. */}
      <div className="flex flex-col gap-1">
        <h1 className="text-titolo-pagina">{azienda?.ragioneSociale ?? t('titolo')}</h1>
        <p className="text-sm text-neutro-600">
          {t('saluto', { nome: data?.utente.nome ?? '' })} · {formattaData(new Date())}
        </p>
      </div>
      {caricate && sedi.length === 0 && puoCreareSedi ? (
        <Avviso tono="attenzione">
          <div className="flex flex-col gap-1">
            <p>{t('primaSede')}</p>
            <Link
              to="/t/$tenantId/avvio"
              params={{ tenantId }}
              className="min-h-tocco content-center font-semibold underline"
            >
              {tAvvio('completa')}
            </Link>
            <Link
              to="/t/$tenantId/impostazioni/sedi"
              params={{ tenantId }}
              className="min-h-tocco content-center font-semibold underline"
            >
              {t('aggiungiPrima')}
            </Link>
          </div>
        </Avviso>
      ) : null}
      <Scheda>
        <p className="text-neutro-600">{t('introduzione')}</p>
        <Link
          to="/t/$tenantId/altro"
          params={{ tenantId }}
          className="min-h-tocco content-center self-start font-medium text-accento underline"
        >
          {t('vaiAltro')}
        </Link>
        <p className="text-sm text-neutro-600">{t('nota')}</p>
      </Scheda>
    </ContenitorePagina>
  );
}
