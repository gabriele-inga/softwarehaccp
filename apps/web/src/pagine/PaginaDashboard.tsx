import { PERIODI_DASHBOARD, type PeriodoDashboard } from '@haccp/shared';
import { classi, ContenitorePagina, Segmenti } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDashboard } from '../api/dashboard.js';
import { queryScadenze } from '../api/documenti.js';
import { queryElencoNc } from '../api/nc.js';
import { queryContesto, queryPunti } from '../api/query.js';
import { queryOggi } from '../api/registrazioni.js';
import { useSedeCorrente } from '../api/sede-corrente.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { useDesktop } from '../componenti/useDesktop.js';
import { puoLeggere } from '../menu.js';
import { SezioneAndamento } from './Andamento.js';
import { Benvenuto } from './cruscotto/Benvenuto.js';
import { FIRMA_GUIDA, GuidaInizio } from './cruscotto/GuidaInizio.js';
import { senzaControlli } from './cruscotto/SenzaControlli.js';
import { Indicatori } from './cruscotto/Indicatori.js';
import { dataEstesa } from './cruscotto/saluto.js';
import { DaFareOggi, InScadenza, NcDaGestire, PreparazioneControllo } from './cruscotto/Schede.js';
import { Suggerimenti } from './cruscotto/CardSuggerimenti.js';
import { suggerimentiDaiDati, useSuggerimentiChiusi } from './cruscotto/regole-suggerimenti.js';
import { TutteLeSedi } from './TutteLeSedi.js';

/** Stesso filtro (e stessa copia in memoria) dell'elenco «Da gestire» delle non conformità. */
const NC_ATTIVE = { stato: 'attive', gravita: '', dal: '', al: '' } as const;

/**
 * F-072, ridisegnato in F-262: cruscotto del responsabile/amministratore sulla sede corrente.
 * Banner di benvenuto con le azioni rapide, quattro indicatori del periodo, suggerimenti e guida
 * per l'azienda nuova, card di analisi con l'andamento, «In scadenza», «Da fare oggi» e «Non
 * conformità da gestire». Usa solo dati che l'API già fornisce; ogni blocco compare a chi può
 * leggerlo (stesse condizioni del menu) e i permessi li verifica il server.
 */
export function PaginaDashboard({
  tenantId,
  sedeId,
  sedeNome,
  registra,
}: {
  tenantId: string;
  sedeId: string;
  sedeNome: string;
  /** Chi registra i controlli vede anche quelli di oggi (banner, «Da fare oggi», mancati). */
  registra: boolean;
}) {
  const { t } = useTranslation('dashboard');
  const desktop = useDesktop();
  const [periodo, setPeriodo] = useState<PeriodoDashboard>('oggi');
  const contesto = useQuery(queryContesto(tenantId));
  const { sedi } = useSedeCorrente(tenantId);
  const c = contesto.data;
  // Come le rotte dell'API: le scadenze unificate si leggono con documenti, attrezzature o
  // formazione; le non conformità con `nc`; i punti di controllo con `config_registri`.
  const conScadenze =
    puoLeggere('documenti', c) ||
    puoLeggere('manutenzioni', c) ||
    puoLeggere('config_registri', c) ||
    puoLeggere('formazione', c);
  const conNc = puoLeggere('nc', c);
  const conPunti = puoLeggere('config_registri', c);

  const dati = useQuery(queryDashboard(tenantId, sedeId, periodo));
  const scadenze = useQuery({ ...queryScadenze(tenantId, sedeId), enabled: conScadenze });
  const oggi = useQuery({ ...queryOggi(tenantId, sedeId), enabled: registra });
  const nc = useQuery({ ...queryElencoNc(tenantId, sedeId, NC_ATTIVE), enabled: conNc });
  const punti = useQuery({ ...queryPunti(tenantId, sedeId), enabled: conPunti });
  const { chiuso, chiudi } = useSuggerimentiChiusi(tenantId);

  const d = dati.data;
  const guida = punti.data?.punti.length === 0 && !chiuso('guida', FIRMA_GUIDA);
  const suggerimenti = suggerimentiDaiDati({
    dashboard: d,
    scadenze: scadenze.data?.scadenze,
    oggi: oggi.data,
  }).filter((s) => !chiuso(s.id, s.firma));

  const andamento = <SezioneAndamento tenantId={tenantId} sedeId={sedeId} />;
  const inScadenza = conScadenze ? (
    <InScadenza tenantId={tenantId} scadenze={scadenze} className="flex-1" />
  ) : null;
  const daFare = registra ? <DaFareOggi tenantId={tenantId} sedeId={sedeId} oggi={oggi} /> : null;
  const ncDaGestire = conNc ? <NcDaGestire tenantId={tenantId} nc={nc} /> : null;
  const preparazione = <PreparazioneControllo tenantId={tenantId} />;

  return (
    <ContenitorePagina className="max-w-[82.5rem] md:gap-5">
      {/* Senza <header>: l'unico "banner" della pagina è la barra superiore del guscio. */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-titolo-pagina">{t('titolo')}</h1>
          <p className="text-sm text-neutro-600">
            {t('sedeEData', { sede: sedeNome, data: dataEstesa(new Date()) })}
          </p>
        </div>
        <Segmenti
          etichetta={t('periodo')}
          className="max-md:w-full"
          valore={periodo}
          onCambia={setPeriodo}
          opzioni={PERIODI_DASHBOARD.map((p) => ({ valore: p, etichetta: t(`periodi.${p}`) }))}
        />
      </div>

      <Benvenuto
        tenantId={tenantId}
        inAttesa={dati.isPending || (registra && oggi.isPending)}
        numeri={{
          daFare: oggi.data?.daFare.length,
          mancati: oggi.data?.mancati.length,
          nc: d?.ncAperte.reduce((n, g) => n + g.n, 0),
          // F-404 (collaudo B-11): senza punti «non restano controlli» sembrava «tutto a posto».
          senzaControlli: senzaControlli(oggi.data) || punti.data?.punti.length === 0,
        }}
      />

      {guida ? (
        <GuidaInizio
          tenantId={tenantId}
          sedeId={sedeId}
          onChiudi={() => {
            chiudi('guida', FIRMA_GUIDA);
            document.getElementById('contenuto')?.focus();
          }}
        />
      ) : null}

      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {d || dati.isPending ? (
        <Indicatori
          tenantId={tenantId}
          periodo={periodo}
          dati={d}
          scadenze={scadenze.data?.scadenze}
          inAttesa={dati.isPending}
          inAggiornamento={dati.isPlaceholderData}
        />
      ) : null}

      <Suggerimenti
        tenantId={tenantId}
        suggerimenti={suggerimenti}
        onChiudi={(s) => {
          chiudi(s.id, s.firma);
        }}
      />

      {desktop ? (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
            {andamento}
            <div className="flex min-w-0 flex-col gap-4">
              {inScadenza}
              {preparazione}
            </div>
          </div>
          {daFare || ncDaGestire ? (
            <div className={classi('grid gap-4', daFare && ncDaGestire && 'xl:grid-cols-2')}>
              {daFare}
              {ncDaGestire}
            </div>
          ) : null}
        </>
      ) : (
        <>
          {daFare}
          {ncDaGestire}
          {inScadenza}
          {andamento}
          {preparazione}
        </>
      )}

      {sedi.length > 1 ? (
        <TutteLeSedi tenantId={tenantId} periodo={periodo} sedeCorrente={sedeId} />
      ) : null}
      <p className="text-xs text-neutro-600">{t('nota')}</p>
    </ContenitorePagina>
  );
}
