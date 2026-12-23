import type { Cliente } from '@haccp/shared';
import { ElencoRighe, IndicatoreStato, Scheda, Selezione } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import { ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { contiene } from '../lotti/ricerca.js';
import { dividiPerGruppo, GRUPPI, type Motivo } from './motivi.js';
import { giorniDallUltima } from './ordina.js';
import { SCELTE_GIORNI_FERME } from './soglia-ferme.js';

/** Motivi mostrati per cliente; gli altri si contano. */
const MOTIVI_MAX = 2;

const STATO_GRUPPO = { chiama: 'critico', settimana: 'attenzione', configura: 'neutro' } as const;

const classeCollegamento =
  'inline-flex min-h-tocco items-center rounded-md text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-accento md:min-h-0';

/** F-433: la scelta «Registrazioni ferme dopo N giorni», comune alle viste di «I miei clienti». */
export function SogliaFerme({
  giorni,
  onCambia,
}: {
  giorni: number;
  onCambia: (giorni: number) => void;
}) {
  const { t } = useTranslation('clienti');
  return (
    <FiltroBarra etichetta={t('ferme.soglia')}>
      <Selezione
        className="md:w-44"
        value={giorni}
        onChange={(e) => {
          const n = Number(e.target.value);
          onCambia(SCELTE_GIORNI_FERME.find((s) => s === n) ?? giorni);
        }}
      >
        {SCELTE_GIORNI_FERME.map((n) => (
          <option key={n} value={n}>
            {t('ferme.giorni', { count: n })}
          </option>
        ))}
      </Selezione>
    </FiltroBarra>
  );
}

/** Il motivo in parole, con da quanto tempo quando si sa. */
function useTestoMotivo(): (m: Motivo) => string {
  const { t } = useTranslation('clienti');
  const eta = (g: number | null) => (g === null ? '' : t('dafare.eta', { count: g }));
  return (m) => {
    switch (m.tipo) {
      case 'ncGravi':
      case 'scadute':
      case 'ncAperte':
        return t(`dafare.motivi.${m.tipo}`, { count: m.count, eta: eta(m.giorni) }).trim();
      case 'ferme':
        return m.giorni === null ? t('ferme.mai') : t('ferme.da', { count: m.giorni });
      case 'inArrivo':
        return t('dafare.motivi.inArrivo', { count: m.count });
      case 'daConfigurare':
        return m.count > 0
          ? t('puntiDaConfigurare', { count: m.count })
          : t('dafare.motivi.nessunPunto');
      case 'mancati':
      case 'riesami':
      case 'daApprovare':
      case 'valoriEsempio':
        return t(m.tipo, { count: m.count });
    }
  };
}

/** Il motivo come collegamento alla pagina dell'azienda che lo mostra. */
function CollegamentoMotivo({
  m,
  cliente,
  onScadenze,
}: {
  m: Motivo;
  cliente: Cliente;
  onScadenze: (tenantId: string) => void;
}) {
  const { t } = useTranslation('clienti');
  const testo = useTestoMotivo()(m);
  const etichetta = t('dafare.apriMotivo', { motivo: testo, azienda: cliente.ragioneSociale });
  const contenuto = <IndicatoreStato stato={STATO_GRUPPO[m.gruppo]}>{testo}</IndicatoreStato>;
  const comune = {
    params: { tenantId: cliente.tenantId },
    className: classeCollegamento,
    'aria-label': etichetta,
  };
  switch (m.destinazione) {
    case 'scadenze':
      return (
        <button
          type="button"
          className={classeCollegamento}
          aria-label={etichetta}
          onClick={() => {
            onScadenze(cliente.tenantId);
          }}
        >
          {contenuto}
        </button>
      );
    case 'nc':
      return (
        <Link to="/t/$tenantId/nc" {...comune}>
          {contenuto}
        </Link>
      );
    case 'registri':
      return (
        <Link to="/t/$tenantId/registri" {...comune}>
          {contenuto}
        </Link>
      );
    case 'piano':
      return (
        <Link to="/t/$tenantId/piano" {...comune}>
          {contenuto}
        </Link>
      );
    case 'punti':
      return (
        <Link to="/t/$tenantId/impostazioni/punti-controllo" {...comune}>
          {contenuto}
        </Link>
      );
  }
}

/**
 * F-434: prima pagina di «I miei clienti»: «Chiama ora», «Questa settimana», «Da configurare» e
 * «In ordine» (chiuso, con il conteggio). Al massimo due motivi per cliente, in parole e con da
 * quanto tempo; ogni motivo apre la pagina giusta dell'azienda, le scadenze lo scadenziario di
 * quell'azienda. Nessun punteggio e nessun nome di dipendente. «Tocca a me» lascia solo il lavoro
 * del consulente (approvare, riesaminare, configurare).
 */
export function DaFare({
  clienti,
  giorniFermo,
  onGiorniFermo,
  onScadenze,
}: {
  clienti: readonly Cliente[];
  giorniFermo: number;
  onGiorniFermo: (giorni: number) => void;
  onScadenze: (tenantId: string) => void;
}) {
  const { t } = useTranslation('clienti');
  const [q, setQ] = useState('');
  const [toccaAMe, setToccaAMe] = useState(false);
  const { gruppi, inOrdine } = dividiPerGruppo(
    clienti.filter((c) => contiene(q, [c.ragioneSociale])),
    { toccaAMe },
  );
  const vuoto = GRUPPI.every((g) => gruppi[g].length === 0);
  const ultima = (c: Cliente) => {
    const g = giorniDallUltima(c);
    return g === null || c.registrazioniFerme
      ? null
      : t('ultima.riga', { quando: t('ultima.giorni', { count: g }) });
  };
  return (
    <>
      <BarraStrumenti
        ricerca={{ etichetta: t('cerca'), valore: q, onCambia: setQ }}
        filtri={
          <>
            <FiltroCasella
              etichetta={t('dafare.toccaAMe')}
              attivo={toccaAMe}
              onCambia={setToccaAMe}
            />
            <SogliaFerme giorni={giorniFermo} onCambia={onGiorniFermo} />
          </>
        }
        filtriAttivi={toccaAMe ? 1 : 0}
        onTogliFiltri={() => {
          setToccaAMe(false);
        }}
      />
      {vuoto ? (
        <ElencoVuoto
          titolo={toccaAMe ? t('dafare.nienteAMe') : t('dafare.niente')}
          testo={q ? t('cambiaRicerca') : t('dafare.spiegaInOrdine')}
        />
      ) : null}
      {GRUPPI.map((g) =>
        gruppi[g].length > 0 ? (
          <section key={g} aria-labelledby={`gruppo-${g}`} className="flex flex-col gap-2">
            <h2 id={`gruppo-${g}`} className="text-lg font-semibold">
              {t(`dafare.gruppi.${g}`, { count: gruppi[g].length })}
            </h2>
            <Scheda spaziatura="nessuno">
              <ElencoRighe aria-labelledby={`gruppo-${g}`}>
                {gruppi[g].map(({ cliente: c, motivi }) => (
                  <li key={c.tenantId} className="flex flex-col gap-1.5 px-4 py-3">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <Link
                        to="/t/$tenantId"
                        params={{ tenantId: c.tenantId }}
                        aria-label={t('apri', { nome: c.ragioneSociale })}
                        className={`${classeCollegamento} font-semibold text-accento`}
                      >
                        {c.ragioneSociale}
                      </Link>
                      {ultima(c) ? (
                        <span className="text-sm text-neutro-600">{ultima(c)}</span>
                      ) : null}
                    </span>
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {motivi.slice(0, MOTIVI_MAX).map((m) => (
                        <CollegamentoMotivo
                          key={m.tipo}
                          m={m}
                          cliente={c}
                          onScadenze={onScadenze}
                        />
                      ))}
                      {motivi.length > MOTIVI_MAX ? (
                        <span className="text-sm text-neutro-600">
                          {t('dafare.altri', { count: motivi.length - MOTIVI_MAX })}
                        </span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ElencoRighe>
            </Scheda>
          </section>
        ) : null,
      )}
      {inOrdine.length > 0 && !toccaAMe ? (
        <Scheda>
          <details>
            <summary className="min-h-tocco cursor-pointer py-2 font-semibold md:min-h-0">
              {t('dafare.inOrdine', { count: inOrdine.length })}
            </summary>
            <ul className="flex flex-col gap-1 pt-2">
              {inOrdine.map((c) => (
                <li key={c.tenantId}>
                  <Link
                    to="/t/$tenantId"
                    params={{ tenantId: c.tenantId }}
                    aria-label={t('apri', { nome: c.ragioneSociale })}
                    className={`${classeCollegamento} text-accento`}
                  >
                    {c.ragioneSociale}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </Scheda>
      ) : null}
      <p className="text-sm text-neutro-600">{t('dafare.nota')}</p>
    </>
  );
}
