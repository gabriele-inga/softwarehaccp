import {
  STATI_VOCE_AUTOVALUTAZIONE,
  type Funzionalita,
  type StatoVoceAutovalutazione,
  type VoceAutovalutazione,
  type VoceAutovalutazioneId,
} from '@haccp/shared';
import {
  Avviso,
  Badge,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  IntestazioneScheda,
  Scheda,
  type Tono,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, Eye, EyeOff, FileText, Hand, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryPreparazioneControllo } from '../../api/preparazione-controllo.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { data } from '../ispezione/sezioni.js';

const rotta = getRouteApi('/t/$tenantId/preparazione-controllo');

/** Stati neutri (F-229): mai "conforme"; il significato è nel testo, non nel colore. */
const ASPETTO: Record<StatoVoceAutovalutazione, { tono: Tono; Icona: LucideIcon }> = {
  dati_presenti: { tono: 'info', Icona: FileText },
  da_guardare: { tono: 'attenzione', Icona: Eye },
  a_mano: { tono: 'neutro', Icona: Hand },
  non_visibile: { tono: 'neutro', Icona: EyeOff },
};

type Destinazione =
  | '/t/$tenantId/piano'
  | '/t/$tenantId/impostazioni/dati-legali'
  | '/t/$tenantId/impostazioni/punti-controllo'
  | '/t/$tenantId/registri'
  | '/t/$tenantId/pulizie'
  | '/t/$tenantId/impostazioni/piano-pulizie'
  | '/t/$tenantId/impostazioni/infestanti'
  | '/t/$tenantId/impostazioni/attrezzature'
  | '/t/$tenantId/impostazioni/strumenti'
  | '/t/$tenantId/analisi'
  | '/t/$tenantId/impostazioni/fornitori'
  | '/t/$tenantId/ddt'
  | '/t/$tenantId/formazione'
  | '/t/$tenantId/nc'
  | '/t/$tenantId/documenti'
  | '/t/$tenantId/documenti/manuale'
  | '/t/$tenantId/verifiche';

/**
 * Pagina su cui agire per ogni voce, con le funzionalità (almeno una in lettura) che servono per
 * aprirla. Le voci senza pagina (planimetria F-226, allergeni, procedure) si verificano a mano.
 * `riesame_piano` ha un collegamento suo (pagina del riesame del piano, vedi `RigaVoce`).
 */
const COLLEGAMENTI: Partial<
  Record<
    VoceAutovalutazioneId,
    { to: Destinazione; funzionalita: Funzionalita | readonly Funzionalita[] }
  >
> = {
  piano_aggiornato: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  attivita_descritta: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  dati_impresa: { to: '/t/$tenantId/impostazioni/dati-legali', funzionalita: 'anagrafica' },
  diagrammi_flusso: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  analisi_pericoli: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  punti_critici: { to: '/t/$tenantId/piano', funzionalita: 'piano' },
  limiti_monitoraggi: {
    to: '/t/$tenantId/impostazioni/punti-controllo',
    funzionalita: 'config_registri',
  },
  controlli_registrati: { to: '/t/$tenantId/registri', funzionalita: 'registri' },
  registro_temperature: { to: '/t/$tenantId/registri', funzionalita: 'registri' },
  // Il piano (leggibile con `registri` in lettura), non «Pulizie da fare» che vuole la
  // scrittura: Consulente e Auditor finivano su un 403 (issue #186).
  piano_pulizia: { to: '/t/$tenantId/impostazioni/piano-pulizie', funzionalita: 'registri' },
  detergenti: { to: '/t/$tenantId/impostazioni/piano-pulizie', funzionalita: 'config_registri' },
  piano_infestanti: {
    to: '/t/$tenantId/impostazioni/infestanti',
    funzionalita: 'config_registri',
  },
  manutenzioni: { to: '/t/$tenantId/impostazioni/attrezzature', funzionalita: 'manutenzioni' },
  // Lettura come le attrezzature: manutenzioni o configurazione dei registri.
  strumenti_misura: {
    to: '/t/$tenantId/impostazioni/strumenti',
    funzionalita: ['manutenzioni', 'config_registri'],
  },
  // F-222: piano di campionamento ed esiti (piano o registri in lettura).
  analisi_microbiologiche: { to: '/t/$tenantId/analisi', funzionalita: ['piano', 'registri'] },
  fornitori: { to: '/t/$tenantId/impostazioni/fornitori', funzionalita: 'anagrafica' },
  rintracciabilita: { to: '/t/$tenantId/ddt', funzionalita: 'registri' },
  personale_formato: { to: '/t/$tenantId/formazione', funzionalita: 'formazione' },
  nc_registrate: { to: '/t/$tenantId/nc', funzionalita: 'nc' },
  azioni_correttive: { to: '/t/$tenantId/nc', funzionalita: 'nc' },
  manuale_coerente: { to: '/t/$tenantId/documenti/manuale', funzionalita: 'documenti' },
  verifica_periodica: { to: '/t/$tenantId/verifiche', funzionalita: 'piano' },
  documentazione_aggiornata: { to: '/t/$tenantId/documenti', funzionalita: 'documenti' },
};

const CLASSE_LINK =
  'flex min-h-tocco min-w-tocco items-center justify-center gap-1 rounded-lg px-2 font-medium text-accento underline focus-visible:outline-2 focus-visible:outline-accento md:min-h-0';

/** Date `YYYY-MM-DD` nei valori del motivo mostrate come gg/mm/aaaa. */
const valoriLeggibili = (v: VoceAutovalutazione['valori']) =>
  Object.fromEntries(
    Object.entries(v).map(([k, x]) => [
      k,
      typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? data(x) : x,
    ]),
  );

function RigaVoce({
  tenantId,
  voce,
  puoAprire,
}: {
  tenantId: string;
  voce: VoceAutovalutazione;
  puoAprire: (f: Funzionalita | readonly Funzionalita[]) => boolean;
}) {
  const { t } = useTranslation('autovalutazione');
  const { tono, Icona } = ASPETTO[voce.stato];
  const titolo = t(`voci.${voce.id}`);
  const collegamento = COLLEGAMENTI[voce.id];
  return (
    <li
      data-voce={voce.id}
      data-stato={voce.stato}
      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-semibold">{titolo}</h3>
        <p className="text-sm text-neutro-600">
          {t(`motivi.${voce.motivo}`, valoriLeggibili(voce.valori))}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Badge tono={tono} icona={<Icona className="size-3.5" />}>
          {t(`stati.${voce.stato}`)}
        </Badge>
        {collegamento && voce.stato !== 'non_visibile' && puoAprire(collegamento.funzionalita) ? (
          <Link
            to={collegamento.to}
            params={{ tenantId }}
            aria-label={t('vaiA', { voce: titolo })}
            className={CLASSE_LINK}
          >
            {t('vai')}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        ) : voce.id === 'riesame_piano' && voce.stato !== 'non_visibile' && puoAprire('piano') ? (
          // Un solo piano: la sua pagina del riesame (F-228); più piani: l'elenco dei piani.
          typeof voce.valori['pianoId'] === 'string' ? (
            <Link
              to="/t/$tenantId/piano/$pianoId/riesame"
              params={{ tenantId, pianoId: voce.valori['pianoId'] }}
              aria-label={t('vaiA', { voce: titolo })}
              className={CLASSE_LINK}
            >
              {t('vai')}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : (
            <Link
              to="/t/$tenantId/piano"
              params={{ tenantId }}
              aria-label={t('vaiA', { voce: titolo })}
              className={CLASSE_LINK}
            >
              {t('vai')}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          )
        ) : null}
      </div>
    </li>
  );
}

function VistaPreparazione({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('autovalutazione');
  const contesto = useQuery(queryContesto(tenantId));
  const vista = useQuery(queryPreparazioneControllo(tenantId, sedeId));
  const v = vista.data;
  const permessi = contesto.data?.permessi;
  const puoAprire = (f: Funzionalita | readonly Funzionalita[]) =>
    (typeof f === 'string' ? [f] : f).some(
      (x) => (permessi?.[x].livello ?? 'nessuno') !== 'nessuno',
    );
  if (vista.error) return <AvvisoErrore errore={vista.error} />;
  if (!v) return null;
  return (
    <>
      <p className="text-sm text-neutro-600">
        {t('periodo', { dal: data(v.dal), al: data(v.al) })}
      </p>
      <ul className="flex flex-wrap gap-2" aria-label={t('riepilogoEtichetta')}>
        {STATI_VOCE_AUTOVALUTAZIONE.map((s) => {
          const n = v.voci.filter((x) => x.stato === s).length;
          return n > 0 ? (
            <li key={s}>
              <Badge tono={ASPETTO[s].tono}>{t(`riepilogo.${s}`, { count: n })}</Badge>
            </li>
          ) : null;
        })}
      </ul>
      <Scheda spaziatura="nessuno">
        <IntestazioneScheda titolo={t('elenco')} className="px-4 pt-4" />
        <ElencoRighe>
          {v.voci.map((x) => (
            <RigaVoce key={x.id} tenantId={tenantId} voce={x} puoAprire={puoAprire} />
          ))}
        </ElencoRighe>
      </Scheda>
      {puoAprire('registri') ? (
        <Link
          to="/t/$tenantId/ispezione"
          params={{ tenantId }}
          className="flex min-h-tocco items-center font-medium text-accento underline"
        >
          {t('ispezione')}
        </Link>
      ) : null}
    </>
  );
}

/** F-229: preparazione al controllo della sede corrente (autovalutazione dai dati). */
export function PaginaPreparazioneControllo() {
  const { t } = useTranslation('autovalutazione');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      <Avviso tono="info">{t('nota')}</Avviso>
      {sede ? (
        <VistaPreparazione key={sede.id} tenantId={tenantId} sedeId={sede.id} />
      ) : caricate ? (
        <p>{t('scegliSede')}</p>
      ) : null}
    </ContenitorePagina>
  );
}
