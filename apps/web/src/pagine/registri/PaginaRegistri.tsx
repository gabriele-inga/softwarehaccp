import {
  ESITI,
  type CampoModello,
  type Esito,
  type FiltriStorico,
  type VoceStorico,
} from '@haccp/shared';
import {
  Badge,
  classiControllo,
  classiRigaElenco,
  classiTabella,
  ContenitorePagina,
  ElencoRighe,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryPunti } from '../../api/query.js';
import { queryStorico } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { EsportaRegistri } from './EsportaRegistri.js';
import { StrumentoUsato } from '../strumenti/StrumentoUsato.js';
import { Valori } from './Valori.js';

const rotta = getRouteApi('/t/$tenantId/registri');
const classeCampo = classiControllo();

export const dataOra = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

export function StatoEsito({ esito }: { esito: Esito }) {
  const { t } = useTranslation('registri');
  if (esito === 'non_conforme')
    return <IndicatoreStato stato="critico">{t('fuoriLimite')}</IndicatoreStato>;
  if (esito === 'conforme') return <IndicatoreStato stato="ok">{t('nelLimiti')}</IndicatoreStato>;
  return <IndicatoreStato stato="attenzione">{t('nonApplicabile')}</IndicatoreStato>;
}

/** Indicatori secondari: corretta, tardiva, offline. */
function Segni({ v }: { v: VoceStorico }) {
  const { t } = useTranslation('registri');
  const segni = [
    v.versione > 1 ? t('corretta') : null,
    v.tardiva ? t('tardiva') : null,
    v.offline ? t('offline') : null,
  ].filter((s) => s !== null);
  return segni.length > 0 ? (
    <span className="flex flex-wrap gap-1">
      {segni.map((s) => (
        <Badge key={s} tono="info">
          {s}
        </Badge>
      ))}
    </span>
  ) : null;
}

function Filtro({
  etichetta,
  children,
}: {
  etichetta: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {etichetta}
      </label>
      {children(id)}
    </div>
  );
}

type Filtri = Omit<FiltriStorico, 'cursore' | 'limite'>;

function Filtri({
  tenantId,
  sedeId,
  filtri,
  onFiltri,
}: {
  tenantId: string;
  sedeId: string;
  filtri: Filtri;
  onFiltri: (f: Filtri) => void;
}) {
  const { t } = useTranslation('registri');
  const contesto = useQuery(queryContesto(tenantId));
  // L'elenco dei punti richiede la lettura della configurazione (il Dipendente non ce l'ha).
  const vedePunti = (contesto.data?.permessi.config_registri.livello ?? 'nessuno') !== 'nessuno';
  const punti = useQuery({ ...queryPunti(tenantId, sedeId), enabled: vedePunti });
  const imposta = (k: keyof Filtri, v: string | boolean | undefined) => {
    onFiltri({ ...filtri, [k]: v === '' || v === false ? undefined : v });
  };
  return (
    <fieldset className="grid grid-cols-2 gap-3 rounded-lg bg-superficie p-4 shadow-scheda md:grid-cols-4">
      <legend className="sr-only">{t('filtri')}</legend>
      {vedePunti ? (
        <Filtro etichetta={t('punto')}>
          {(id) => (
            <select
              id={id}
              className={classeCampo}
              value={filtri.punto ?? ''}
              onChange={(e) => {
                imposta('punto', e.target.value);
              }}
            >
              <option value="">{t('tutti')}</option>
              {(punti.data?.punti ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          )}
        </Filtro>
      ) : null}
      <Filtro etichetta={t('esito')}>
        {(id) => (
          <select
            id={id}
            className={classeCampo}
            value={filtri.esito ?? ''}
            onChange={(e) => {
              imposta('esito', e.target.value);
            }}
          >
            <option value="">{t('tutti')}</option>
            {ESITI.map((e) => (
              <option key={e} value={e}>
                {t(`esiti.${e}`)}
              </option>
            ))}
          </select>
        )}
      </Filtro>
      <Filtro etichetta={t('dal')}>
        {(id) => (
          <input
            id={id}
            type="date"
            className={classeCampo}
            value={filtri.dal ?? ''}
            onChange={(e) => {
              imposta('dal', e.target.value);
            }}
          />
        )}
      </Filtro>
      <Filtro etichetta={t('al')}>
        {(id) => (
          <input
            id={id}
            type="date"
            className={classeCampo}
            value={filtri.al ?? ''}
            onChange={(e) => {
              imposta('al', e.target.value);
            }}
          />
        )}
      </Filtro>
      {(['tardive', 'offline'] as const).map((k) => (
        <label key={k} className="flex min-h-tocco items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={filtri[k] === 'true'}
            onChange={(e) => {
              imposta(k, e.target.checked ? 'true' : undefined);
            }}
          />
          <span>{t(k === 'tardive' ? 'soloTardive' : 'soloOffline')}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * F-049: storico delle registrazioni della sede corrente (versioni correnti) con filtri; tabella
 * su desktop, schede su mobile; "Carica altre" con la paginazione a cursore.
 */
export function PaginaRegistri() {
  const { t } = useTranslation('registri');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const { esito } = rotta.useSearch();
  const [filtri, setFiltri] = useState<Filtri>(esito ? { esito } : {});
  const storico = useInfiniteQuery({
    ...queryStorico(tenantId, sede?.id ?? '', filtri),
    enabled: sede !== undefined,
  });
  const pagine = storico.data?.pages ?? [];
  const voci = pagine.flatMap((p) => p.voci);
  const campi: Record<string, CampoModello[]> = Object.assign({}, ...pagine.map((p) => p.campi));
  const dettaglio = (v: VoceStorico, children: ReactNode, className: string) => (
    <Link
      to="/t/$tenantId/registri/$registrazioneId"
      params={{ tenantId, registrazioneId: v.id }}
      aria-label={t('apri', { nome: v.puntoNome, quando: dataOra(v.eseguitaIl) })}
      className={className}
    >
      {children}
    </Link>
  );

  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      {sede ? (
        <Filtri tenantId={tenantId} sedeId={sede.id} filtri={filtri} onFiltri={setFiltri} />
      ) : null}
      {sede && ['scrittura', 'gestione'].includes(contesto.data?.permessi.export.livello ?? '') ? (
        <EsportaRegistri
          key={`${filtri.dal ?? ''}|${filtri.al ?? ''}`}
          tenantId={tenantId}
          sedeId={sede.id}
          dal={filtri.dal}
          al={filtri.al}
        />
      ) : null}
      {storico.error ? <AvvisoErrore errore={storico.error} /> : null}
      {storico.isSuccess && voci.length === 0 ? (
        <Scheda>
          <p className="text-neutro-600">{t('nessuna')}</p>
        </Scheda>
      ) : null}

      {voci.length > 0 ? (
        <>
          {/* Mobile: schede */}
          <Scheda spaziatura="nessuno" className="overflow-hidden md:hidden">
            <ElencoRighe>
              {voci.map((v) => (
                <li key={v.id}>
                  {dettaglio(
                    v,
                    <>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-medium">{v.puntoNome}</span>
                        <span className="text-sm text-neutro-600">
                          {dataOra(v.eseguitaIl)} · {v.eseguitaDa}
                        </span>
                        <Valori
                          compatti
                          campi={campi[v.modello] ?? []}
                          valori={v.valori}
                          fuoriLimite={v.fuoriLimite}
                        />
                        {v.strumento ? <StrumentoUsato nome={v.strumento} /> : null}
                        <span className="flex flex-wrap items-center gap-2">
                          <StatoEsito esito={v.esito} />
                          <Segni v={v} />
                        </span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 shrink-0 text-neutro-600"
                      />
                    </>,
                    classiRigaElenco,
                  )}
                </li>
              ))}
            </ElencoRighe>
          </Scheda>
          {/* Desktop: tabella */}
          <Scheda spaziatura="nessuno" className="hidden overflow-hidden md:flex">
            <table className={classiTabella.tabella}>
              <thead className={classiTabella.intestazione}>
                <tr>
                  <th className={classiTabella.cellaIntestazione}>{t('quando')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('punto')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('valori')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('esito')}</th>
                  <th className={classiTabella.cellaIntestazione}>{t('autore')}</th>
                </tr>
              </thead>
              <tbody>
                {voci.map((v) => (
                  <tr key={v.id} className={classiTabella.riga}>
                    <td className={`${classiTabella.cella} whitespace-nowrap`}>
                      {dettaglio(v, dataOra(v.eseguitaIl), 'font-medium text-accento underline')}
                    </td>
                    <td className={classiTabella.cella}>
                      <span className="font-medium">{v.puntoNome}</span>
                      {v.locale ? <span className="block text-neutro-600">{v.locale}</span> : null}
                    </td>
                    <td className={classiTabella.cella}>
                      <Valori
                        compatti
                        campi={campi[v.modello] ?? []}
                        valori={v.valori}
                        fuoriLimite={v.fuoriLimite}
                      />
                      {v.strumento ? <StrumentoUsato nome={v.strumento} /> : null}
                    </td>
                    <td className={classiTabella.cella}>
                      <span className="flex flex-col items-start gap-1">
                        <StatoEsito esito={v.esito} />
                        <Segni v={v} />
                      </span>
                    </td>
                    <td className={classiTabella.cella}>{v.eseguitaDa}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scheda>
        </>
      ) : null}
      {storico.hasNextPage ? (
        <Pulsante
          variante="secondario"
          disabled={storico.isFetchingNextPage}
          onClick={() => {
            void storico.fetchNextPage();
          }}
        >
          {t('caricaAltre')}
        </Pulsante>
      ) : null}
    </ContenitorePagina>
  );
}
