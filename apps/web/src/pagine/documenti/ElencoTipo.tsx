import type { Documento } from '@haccp/shared';
import {
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Scheletro,
  Selezione,
} from '@haccp/ui';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight, Upload } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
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
  // Il testo cercato resta com'è scritto: nell'URL va senza gli spazi ai lati.
  const [testo, setTesto] = useState(ricerca.q ?? '');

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

  const riepilogo = [
    conteggio.totale === 0 ? t('nessunDocumento') : t('conteggio', { count: conteggio.totale }),
    conteggio.scaduti > 0 ? t('perTipo.scaduti', { count: conteggio.scaduti }) : null,
    conteggio.inScadenza > 0 ? t('perTipo.inScadenza', { count: conteggio.inScadenza }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const cambia = (nuovi: Parameters<typeof conFiltri>[1]) => {
    void navigate({ search: (prima) => conFiltri(prima, nuovi), replace: true });
  };

  return (
    <ContenitorePagina larghezza="piena">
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
          // Sempre presente, così i lettori di schermo annunciano il numero quando cambia.
          <span role="status" className="tabular-nums">
            {documenti === undefined
              ? null
              : filtriAttivi
                ? t('trovati', { trovati: trovati.length, count: delTipo.length })
                : riepilogo}
          </span>
        }
        indietro={
          <Indietro
            nome={t('tornaTipi')}
            collegamento={<Link to="/t/$tenantId/documenti" params={{ tenantId }} />}
          />
        }
        azioni={
          scrive ? (
            <Pulsante asChild>
              <Link
                to="/t/$tenantId/documenti"
                params={{ tenantId }}
                search={{ ...ricerca, nuovo: true }}
              >
                <Upload aria-hidden="true" className="size-4" />
                {t('nuovo')}
              </Link>
            </Pulsante>
          ) : undefined
        }
      />

      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: testo,
          onCambia: (q) => {
            setTesto(q);
            cambia({ q });
          },
        }}
        filtri={
          <FiltroBarra etichetta={t('scadenza')}>
            <Selezione
              className="md:w-36"
              value={ricerca.scadenza ?? ''}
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
            </Selezione>
          </FiltroBarra>
        }
        altriFiltri={
          <>
            <FiltroBarra etichetta={t('categoria')}>
              <Selezione
                value={tipo}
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
              </Selezione>
            </FiltroBarra>
            <FiltroCasella
              etichetta={t('soloAziendali')}
              attivo={ricerca.aziendali === true}
              onCambia={(aziendali) => {
                cambia({ aziendali });
              }}
            />
          </>
        }
        // Il tipo non conta: è la pagina in cui si è, già scritta nel titolo.
        filtriAttivi={(ricerca.scadenza ? 1 : 0) + (ricerca.aziendali ? 1 : 0)}
        onTogliFiltri={() => {
          cambia({ scadenza: '', aziendali: false });
        }}
      />

      {errore ? <AvvisoErrore errore={errore} /> : null}
      {inAttesa ? <AttesaElenco /> : null}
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
        <ElencoVuoto titolo={t('nessuno')} testo={t('cambiaFiltri')} />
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
