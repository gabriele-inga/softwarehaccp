import type { Documento } from '@haccp/shared';
import {
  classi,
  classiControllo,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Scheletro,
} from '@haccp/ui';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft, ChevronRight, Search, Upload } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { IllustrazioneDocumenti } from '../../componenti/illustrazioni/index.js';
import { ElencoDocumenti } from './ElencoDocumenti.js';
import {
  conFiltri,
  FILTRI_SCADENZA,
  TIPO_TUTTI,
  type FiltroScadenza,
  type RicercaDocumenti,
} from './ricerca.js';
import { contaPerTipo, filtraDocumenti, type SchedaTipo } from './tipi.js';

const rotta = getRouteApi('/t/$tenantId/documenti');
const classeCampo = classiControllo();

/**
 * F-263: l'elenco di un tipo di documenti (o di tutti), aperto da una card. Percorso «Documenti ›
 * tipo», ritorno a tutti i tipi, ricerca per titolo, filtro per scadenza e per i soli documenti
 * aziendali. Tipo e filtri stanno nell'URL: i campi partono da lì e a ogni cambio lo riscrivono
 * (senza aggiungere passi alla cronologia), l'elenco segue l'URL. I filtri si applicano
 * all'elenco che l'API ha già dato, quindi il risultato è immediato.
 */
export function ElencoTipo({
  tenantId,
  ricerca,
  documenti,
  schede,
  inAttesa,
  errore,
  scrive,
  nomeSede,
}: {
  tenantId: string;
  ricerca: RicercaDocumenti;
  /** Tutti i documenti della sede e dell'azienda; `undefined` finché non arrivano. */
  documenti: readonly Documento[] | undefined;
  schede: readonly SchedaTipo[];
  inAttesa: boolean;
  errore: unknown;
  scrive: boolean;
  nomeSede: (sedeId: string) => string | undefined;
}) {
  const { t } = useTranslation('documenti');
  const { t: tComune } = useTranslation('comune');
  const navigate = rotta.useNavigate();
  // I campi non sono controllati (partono dall'URL e lo riscrivono): «Togli i filtri» li svuota.
  const campoCerca = useRef<HTMLInputElement>(null);
  const campoScadenza = useRef<HTMLSelectElement>(null);
  const campoAziendali = useRef<HTMLInputElement>(null);

  const tipo = ricerca.tipo ?? TIPO_TUTTI;
  const tutti = tipo === TIPO_TUTTI;
  const scheda = schede.find((s) => s.id === tipo);
  const nome = tutti
    ? t('perTipo.tutti')
    : (scheda?.nome ?? (inAttesa ? undefined : t('tipoNonTrovato')));
  const delTipo = filtraDocumenti(documenti ?? [], { tipo });
  const conteggio = contaPerTipo(delTipo).tutti;
  const trovati = filtraDocumenti(documenti ?? [], ricerca);
  const filtriAttivi =
    Boolean(ricerca.q) || Boolean(ricerca.scadenza) || ricerca.aziendali === true;

  const cambia = (nuovi: Parameters<typeof conFiltri>[1]) => {
    void navigate({ search: (prima) => conFiltri(prima, nuovi), replace: true });
  };

  return (
    <ContenitorePagina className="max-w-[82.5rem]">
      <nav aria-label={t('percorso')} className="-mb-2">
        <ol className="flex flex-wrap items-center gap-x-1.5 text-sm text-neutro-600">
          <li>
            <Link
              to="/t/$tenantId/documenti"
              params={{ tenantId }}
              className="inline-flex min-h-tocco items-center rounded-md font-semibold text-accento hover:text-accento-scuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8"
            >
              {t('titolo')}
            </Link>
          </li>
          <li aria-hidden="true" className="flex items-center">
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="min-w-0 truncate font-medium text-neutro-700">
            {nome}
          </li>
        </ol>
      </nav>
      <IntestazionePagina
        titolo={
          nome ?? (
            <>
              <span className="sr-only">{tComune('caricamento')}</span>
              <Scheletro className="h-8 w-48" />
            </>
          )
        }
        sottotitolo={
          documenti === undefined
            ? undefined
            : [
                conteggio.totale === 0
                  ? t('nessunDocumento')
                  : t('conteggio', { count: conteggio.totale }),
                conteggio.scaduti > 0 ? t('perTipo.scaduti', { count: conteggio.scaduti }) : null,
                conteggio.inScadenza > 0
                  ? t('perTipo.inScadenza', { count: conteggio.inScadenza })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
        }
        indietro={
          <Link
            to="/t/$tenantId/documenti"
            params={{ tenantId }}
            aria-label={t('tornaTipi')}
            className="flex size-12 shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:size-10"
          >
            <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
          </Link>
        }
        azioni={
          scrive ? (
            <Pulsante asChild>
              <Link to="/t/$tenantId/documenti/nuovo" params={{ tenantId }}>
                <Upload aria-hidden="true" className="size-4" />
                {t('nuovo')}
              </Link>
            </Pulsante>
          ) : undefined
        }
      />

      <Scheda className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_14rem_11rem_auto] xl:items-end">
        <label className="flex flex-col gap-1 sm:col-span-2 xl:col-span-1">
          <span className="text-sm font-medium">{t('cerca')}</span>
          <span className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutro-600"
            />
            <input
              ref={campoCerca}
              type="search"
              className={classi(classeCampo, 'pl-9')}
              defaultValue={ricerca.q ?? ''}
              maxLength={100}
              onChange={(e) => {
                cambia({ q: e.target.value });
              }}
            />
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">{t('categoria')}</span>
          <select
            // Le opzioni arrivano dopo: il campo si ricrea per scegliere quella dell'URL.
            key={schede.length}
            className={classeCampo}
            defaultValue={tipo}
            onChange={(e) => {
              cambia({ tipo: e.target.value });
            }}
          >
            <option value={TIPO_TUTTI}>{t('tutte')}</option>
            {schede.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">{t('scadenza')}</span>
          <select
            ref={campoScadenza}
            className={classeCampo}
            defaultValue={ricerca.scadenza ?? ''}
            onChange={(e) => {
              cambia({ scadenza: e.target.value as FiltroScadenza | '' });
            }}
          >
            <option value="">{t('tutte')}</option>
            {FILTRI_SCADENZA.map((s) => (
              <option key={s} value={s}>
                {t(`filtroScadenza.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-tocco items-center gap-3 sm:col-span-2 md:min-h-controllo xl:col-span-1">
          <input
            ref={campoAziendali}
            type="checkbox"
            className="size-5"
            defaultChecked={ricerca.aziendali === true}
            onChange={(e) => {
              cambia({ aziendali: e.target.checked });
            }}
          />
          <span>{t('soloAziendali')}</span>
        </label>
        {/* Sempre presente, così i lettori di schermo annunciano il numero quando cambia. */}
        <div
          className={classi(
            'col-span-full flex flex-wrap items-center justify-between gap-x-3 gap-y-1',
            !(filtriAttivi && documenti) && 'sr-only',
          )}
        >
          <p role="status" className="text-sm text-neutro-600 tabular-nums">
            {filtriAttivi && documenti
              ? t('trovati', { trovati: trovati.length, count: delTipo.length })
              : null}
          </p>
          {filtriAttivi && documenti ? (
            <Pulsante
              variante="fantasma"
              dimensione="compatto"
              onClick={() => {
                void navigate({ search: { tipo }, replace: true });
                if (campoCerca.current) campoCerca.current.value = '';
                if (campoScadenza.current) campoScadenza.current.value = '';
                if (campoAziendali.current) campoAziendali.current.checked = false;
                // Il pulsante sparisce con i filtri: il focus torna alla ricerca.
                campoCerca.current?.focus();
              }}
            >
              {t('togliFiltri')}
            </Pulsante>
          ) : null}
        </div>
      </Scheda>

      {errore ? <AvvisoErrore errore={errore} /> : null}
      {inAttesa ? (
        <Scheda aria-busy="true" className="gap-4">
          <span className="sr-only">{tComune('caricamento')}</span>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="flex items-center gap-4">
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Scheletro className="h-4 w-1/2" />
                <Scheletro className="h-3.5 w-1/3" />
              </span>
              <Scheletro className="h-6 w-28 shrink-0 rounded-lg" />
            </span>
          ))}
        </Scheda>
      ) : null}
      {documenti && delTipo.length === 0 ? (
        <Scheda className="flex-row items-center gap-4">
          <IllustrazioneDocumenti className="w-20 md:w-24" />
          <p className="text-sm text-neutro-600">
            {tutti ? t('vuoto.testoLettura') : t('tipoVuoto')}
            {scrive ? ` ${t('tipoVuotoInvito')}` : null}
          </p>
        </Scheda>
      ) : null}
      {documenti && delTipo.length > 0 && trovati.length === 0 ? (
        <Scheda>
          <p className="text-neutro-600">{t('nessuno')}</p>
        </Scheda>
      ) : null}
      {trovati.length > 0 ? (
        <ElencoDocumenti
          tenantId={tenantId}
          documenti={trovati}
          conTipo={tutti}
          quarta="versione"
          nomeSede={nomeSede}
        />
      ) : null}
    </ContenitorePagina>
  );
}
