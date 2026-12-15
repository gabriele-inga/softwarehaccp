import { STATI_NC, type StatoNc } from '@haccp/shared';
import {
  classi,
  classiControllo,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Scheletro,
  Segmenti,
  type Stato,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryElencoNc, queryGravita } from '../../api/nc.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { ElencoNc } from './ElencoNc.js';
import { conFiltri, filtriElenco, ricercaPulita, type RicercaNc } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/nc');
const classeCampo = classiControllo();

/** Stessi colori e simboli dello stato sulle righe; l'annullata è neutra. */
const ASPETTO_STATO: Record<StatoNc, Stato | null> = {
  aperta: 'critico',
  in_trattamento: 'attenzione',
  in_verifica: 'attenzione',
  chiusa: 'ok',
  annullata: null,
};

/**
 * F-051: non conformità della sede corrente (da gestire o tutte) e apertura di una nuova.
 * F-266: a tutta larghezza, con quante sono (in tutto e per stato) nell'intestazione, vista e
 * filtri su una riga da 1024 px, la tabella da 1280 px e le righe sotto; vista e filtri stanno
 * anche nell'URL.
 */
export function PaginaNc() {
  const { t } = useTranslation('nc');
  const { t: tComune } = useTranslation('comune');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const ricerca = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  // Vista e filtri partono dall'URL e lo riscrivono a ogni cambio, senza aggiungere passi alla
  // cronologia: lo stato locale tiene i campi reattivi mentre il router aggiorna l'indirizzo.
  const [filtri, setFiltri] = useState<RicercaNc>(ricerca);
  const cambia = (nuovi: Parameters<typeof ricercaPulita>[0]) => {
    const puliti = ricercaPulita({ ...filtri, ...nuovi });
    setFiltri(puliti);
    void navigate({ search: puliti, replace: true });
  };
  const campoGravita = useRef<HTMLSelectElement>(null);
  const campoDal = useRef<HTMLInputElement>(null);
  const elencoGravita = useQuery(queryGravita(tenantId));
  const elenco = useQuery({
    ...queryElencoNc(tenantId, sede?.id ?? '', filtriElenco(filtri)),
    enabled: sede !== undefined,
  });
  const puoAprire = ['scrittura', 'gestione'].includes(contesto.data?.permessi.nc.livello ?? '');
  const tutte = filtri.vista === 'tutte';
  const filtrato = conFiltri(filtri);
  const conGravita = Boolean(elencoGravita.data && elencoGravita.data.gravita.length > 0);
  const nc = elenco.data?.nc;
  const perStato = STATI_NC.map((stato) => ({
    stato,
    quante: (nc ?? []).filter((n) => n.stato === stato).length,
  })).filter((s) => s.quante > 0);

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        accessori={
          perStato.length > 0 ? (
            <ul aria-label={t('perStato.titolo')} className="flex flex-wrap gap-1.5">
              {perStato.map(({ stato, quante }) => {
                const aspetto = ASPETTO_STATO[stato];
                const testo = t(`perStato.${stato}`, { count: quante });
                return (
                  <li key={stato} className="flex">
                    {aspetto ? (
                      <IndicatoreStato stato={aspetto} className="px-2 text-xs">
                        {testo}
                      </IndicatoreStato>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-tono-neutro-sfondo px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-tono-neutro">
                        <span aria-hidden="true">–</span>
                        <span>{testo}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null
        }
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {nc ? <span aria-hidden="true"> · </span> : null}
              {/* Sempre presente: i lettori di schermo annunciano il numero quando cambia. */}
              <span role="status" className="tabular-nums">
                {nc ? t('conteggio', { count: nc.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          puoAprire ? (
            <Pulsante asChild>
              <Link to="/t/$tenantId/nc/nuova" params={{ tenantId }}>
                <Plus aria-hidden="true" className="size-4" />
                {t('nuova')}
              </Link>
            </Pulsante>
          ) : null
        }
      />
      <Scheda>
        <div
          className={classi(
            'grid grid-cols-2 gap-3 lg:items-end lg:justify-start',
            conGravita
              ? 'lg:grid-cols-[auto_minmax(0,1fr)_9.5rem_9.5rem] xl:grid-cols-[auto_minmax(0,16rem)_9.5rem_9.5rem_1fr]'
              : 'lg:grid-cols-[auto_9.5rem_9.5rem_1fr]',
          )}
        >
          <Segmenti
            etichetta={t('filtro')}
            className="col-span-2 lg:col-span-1 lg:min-w-52"
            opzioni={[
              { valore: 'attive', etichetta: t('attive') },
              { valore: 'tutte', etichetta: t('tutte') },
            ]}
            valore={tutte ? 'tutte' : 'attive'}
            onCambia={(vista) => {
              cambia({ vista });
            }}
          />
          {conGravita ? (
            <label className="col-span-2 flex min-w-0 flex-col gap-1 lg:col-span-1">
              <span className="text-sm font-medium">{t('campi.gravita')}</span>
              <select
                ref={campoGravita}
                className={classeCampo}
                value={filtri.gravita ?? ''}
                onChange={(e) => {
                  cambia({ gravita: e.target.value });
                }}
              >
                <option value="">{t('tutteGravita')}</option>
                {elencoGravita.data?.gravita.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-sm font-medium">{t('dal')}</span>
            <input
              ref={campoDal}
              type="date"
              className={classeCampo}
              value={filtri.dal ?? ''}
              onChange={(e) => {
                cambia({ dal: e.target.value });
              }}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-sm font-medium">{t('al')}</span>
            <input
              type="date"
              className={classeCampo}
              value={filtri.al ?? ''}
              onChange={(e) => {
                cambia({ al: e.target.value });
              }}
            />
          </label>
          {filtrato ? (
            <Pulsante
              variante="fantasma"
              dimensione="compatto"
              className={classi(
                'col-span-2 justify-self-end',
                conGravita ? 'lg:col-span-full xl:col-span-1' : 'lg:col-span-1',
              )}
              onClick={() => {
                cambia({ gravita: '', dal: '', al: '' });
                // Il pulsante sparisce con i filtri: il focus torna al primo filtro.
                (campoGravita.current ?? campoDal.current)?.focus();
              }}
            >
              {t('togliFiltri')}
            </Pulsante>
          ) : null}
        </div>
      </Scheda>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? (
        <Scheda aria-busy="true" className="gap-4">
          <span className="sr-only">{tComune('caricamento')}</span>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="flex items-center gap-4">
              <Scheletro className="h-4 w-28 shrink-0 max-xl:hidden" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Scheletro className="h-4 w-1/2" />
                <Scheletro className="h-3.5 w-1/3" />
              </span>
              <Scheletro className="h-6 w-24 shrink-0 rounded-lg" />
            </span>
          ))}
        </Scheda>
      ) : null}
      {nc?.length === 0 ? (
        filtrato ? (
          <Scheda className="gap-1">
            <p className="font-medium text-neutro-900">{t('nessunaConFiltri')}</p>
            <p className="text-sm text-neutro-600">{t('senzaRisultati')}</p>
          </Scheda>
        ) : (
          <Scheda className="flex-row items-center gap-4">
            <IllustrazioneControlli className="w-20 shrink-0 md:w-24" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-medium text-neutro-900">
                {tutte ? t('nessuna') : t('nessunaAttiva')}
              </p>
              <p className="text-sm text-neutro-600">
                {tutte ? t('vuoto.tutte') : t('vuoto.attive')}
                {puoAprire ? ` ${t('vuoto.invito')}` : null}
              </p>
            </div>
          </Scheda>
        )
      ) : null}
      {nc && nc.length > 0 ? <ElencoNc tenantId={tenantId} nc={nc} /> : null}
    </ContenitorePagina>
  );
}
