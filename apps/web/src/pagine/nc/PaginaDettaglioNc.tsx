import { ContenitorePagina, IntestazionePagina, Scheda, Scheletro } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryNc } from '../../api/nc.js';
import { queryContesto, querySessione } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ModuloNc, SolaLetturaNc } from './DettagliNc.js';
import { RiepilogoNc, Transizioni } from './RiepilogoNc.js';
import { CommentiAllegati, StoricoNc } from './StoricoNc.js';
import { VerificaNc } from './VerificaNc.js';
import { AiutoSigla } from '../../componenti/AiutoSigla.js';

const rotta = getRouteApi('/t/$tenantId/nc/$ncId');

/** Due colonne da 1024 px: il contenuto e, a destra, il riepilogo (più stretto fino a 1280 px). */
const classeDueColonne =
  'grid gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]';

/**
 * F-051: dettaglio della NC (docs/07 W-05): dati, modifica, cambio di stato e storico. F-266: da
 * 1024 px due colonne. A sinistra il contenuto nell'ordine del lavoro (dettagli con causa e
 * azione correttiva, verifica di efficacia, commenti e allegati, storico); a destra il riepilogo
 * che resta fermo mentre si scorre, con stato, passi, date, responsabile e le azioni disponibili.
 * Su telefono una colonna: il riepilogo e le azioni vengono prima nel documento, quindi in testa.
 */
export function PaginaDettaglioNc() {
  const { t } = useTranslation('nc');
  const { t: tComune } = useTranslation('comune');
  const { tenantId, ncId } = rotta.useParams();
  const dettaglio = useQuery(queryNc(tenantId, ncId));
  const sessione = useQuery(querySessione);
  const contesto = useQuery(queryContesto(tenantId));
  const nc = dettaglio.data?.nc;
  const io = sessione.data?.utente.id ?? '';
  const gestione = contesto.data?.permessi.nc.livello === 'gestione';
  const scrive = ['scrittura', 'gestione'].includes(contesto.data?.permessi.nc.livello ?? '');

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={nc?.codice ?? t('titoloDettaglio')}
        accessori={<AiutoSigla sigla="NC" />}
        sottotitolo={
          nc ? <span className="font-medium text-neutro-900">{nc.titolo}</span> : undefined
        }
        indietro={
          <Link
            to="/t/$tenantId/nc"
            params={{ tenantId }}
            aria-label={t('tornaElenco')}
            className="flex size-12 shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
      />
      {dettaglio.error ? <AvvisoErrore errore={dettaglio.error} /> : null}
      {dettaglio.isPending ? (
        <div aria-busy="true" className={classeDueColonne}>
          <span className="sr-only">{tComune('caricamento')}</span>
          <Scheda className="gap-4 lg:col-start-2 lg:row-start-1">
            <Scheletro className="h-6 w-32 rounded-lg" />
            <Scheletro className="h-6 w-full" />
            <Scheletro className="h-4 w-4/5" />
            <Scheletro className="h-4 w-1/2" />
          </Scheda>
          <Scheda className="gap-4 lg:col-start-1 lg:row-start-1">
            <Scheletro className="h-6 w-32" />
            <Scheletro className="h-9 w-full" />
            <Scheletro className="h-20 w-full" />
            <Scheletro className="h-20 w-full" />
          </Scheda>
        </div>
      ) : null}
      {nc && dettaglio.data ? (
        <div className={classeDueColonne}>
          {/*
           * Riepilogo e azioni: resta fermo sotto la barra mentre il contenuto scorre; se è più
           * alto della finestra scorre al suo interno, e quando si apre la firma (un modulo
           * lungo) torna a scorrere con la pagina.
           */}
          <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-22 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:pb-3 lg:has-[form]:static lg:has-[form]:max-h-none lg:has-[form]:overflow-visible">
            <section aria-label={t('riepilogo')} className="flex flex-col">
              <RiepilogoNc tenantId={tenantId} nc={nc} gestione={gestione} io={io} />
            </section>
            <Transizioni tenantId={tenantId} nc={nc} />
          </div>
          <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">
            {nc.permessi.modifica ? (
              <ModuloNc
                key={nc.id}
                tenantId={tenantId}
                nc={nc}
                completo={gestione || nc.responsabile?.id === io}
              />
            ) : (
              <SolaLetturaNc nc={nc} />
            )}
            <VerificaNc tenantId={tenantId} nc={nc} />
            {scrive && nc.stato !== 'chiusa' && nc.stato !== 'annullata' ? (
              <CommentiAllegati tenantId={tenantId} nc={nc} />
            ) : null}
            <StoricoNc tenantId={tenantId} eventi={dettaglio.data.eventi} />
          </div>
        </div>
      ) : null}
    </ContenitorePagina>
  );
}
