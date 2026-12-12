import { formattaData } from '@haccp/shared';
import { Avviso, ContenitorePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, Navigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryContesto, querySessione } from '../api/query.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { PaginaDashboard } from './PaginaDashboard.js';
import { PaginaOggi } from './PaginaOggi.js';

const rotta = getRouteApi('/t/$tenantId/');

/** Pagina iniziale dell'azienda (provvisoria: diventerà la dashboard per ruolo, F-072). */
export function PaginaInizioAzienda() {
  const { t } = useTranslation('inizio');
  const { t: tAvvio } = useTranslation('avvio');
  const { tenantId } = rotta.useParams();
  const { data } = useQuery(querySessione);
  const azienda = data?.membership.find((m) => m.tenantId === tenantId);
  const { sede, sedi, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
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
  if (registra && sede) return <PaginaOggi tenantId={tenantId} sedeId={sede.id} />;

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
