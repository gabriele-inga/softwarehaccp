import { STATI_NC, type StatoNc } from '@haccp/shared';
import {
  CampoTesto,
  ContenitorePagina,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  Segmenti,
  Selezione,
  type Stato,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryElencoNc, queryGravita } from '../../api/nc.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { ElencoNc } from './ElencoNc.js';
import { conFiltri, filtriElenco, ricercaPulita, type RicercaNc } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/nc');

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
      <BarraStrumenti
        inizio={
          <Segmenti
            etichetta={t('filtro')}
            className="flex-1 md:min-w-52"
            opzioni={[
              { valore: 'attive', etichetta: t('attive') },
              { valore: 'tutte', etichetta: t('tutte') },
            ]}
            valore={tutte ? 'tutte' : 'attive'}
            onCambia={(vista) => {
              cambia({ vista });
            }}
          />
        }
        filtri={
          conGravita ? (
            <FiltroBarra etichetta={t('campi.gravita')}>
              <Selezione
                className="md:w-44"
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
              </Selezione>
            </FiltroBarra>
          ) : undefined
        }
        altriFiltri={
          <>
            <FiltroBarra etichetta={t('dal')}>
              <CampoTesto
                type="date"
                value={filtri.dal ?? ''}
                max={filtri.al}
                onChange={(e) => {
                  cambia({ dal: e.target.value });
                }}
              />
            </FiltroBarra>
            <FiltroBarra etichetta={t('al')}>
              <CampoTesto
                type="date"
                value={filtri.al ?? ''}
                min={filtri.dal}
                onChange={(e) => {
                  cambia({ al: e.target.value });
                }}
              />
            </FiltroBarra>
          </>
        }
        filtriAttivi={[filtri.gravita, filtri.dal, filtri.al].filter(Boolean).length}
        onTogliFiltri={() => {
          cambia({ gravita: '', dal: '', al: '' });
        }}
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {nc?.length === 0 ? (
        filtrato ? (
          <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('senzaRisultati')} />
        ) : (
          <ElencoVuoto
            illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
            titolo={tutte ? t('nessuna') : t('nessunaAttiva')}
            testo={`${tutte ? t('vuoto.tutte') : t('vuoto.attive')}${puoAprire ? ` ${t('vuoto.invito')}` : ''}`}
          />
        )
      ) : null}
      {nc && nc.length > 0 ? <ElencoNc tenantId={tenantId} nc={nc} /> : null}
    </ContenitorePagina>
  );
}
