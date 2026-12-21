import { classi, classiTabella, IntestazioneScheda, Scheda, Scheletro, Segmenti } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PERIODI_UTILIZZO, type PeriodoUtilizzo } from '../../api/chiamate.js';
import { queryUtilizzo } from '../../api/query.js';
import type { Utilizzo as Dati } from '../../api/schemi.js';
import { BarraQuota, BarreNelTempo } from '../../componenti/Barre.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { numero } from '../../componenti/numeri.js';
import { it } from '../../i18n/it.js';
import { giorniPrima, giorno } from '../clienti/testi-riga.js';
import { nomeModulo } from './moduli.js';

const t = it.scheda.utilizzo;
const operazioni = (n: number) => t.operazioni(n, numero(n));
const breve = (data: string) => giorno(data).slice(0, 5);
const domenica = (lunedi: string) => giorniPrima(lunedi, -6);

function Settimane({ settimane }: { settimane: Dati['settimane'] }) {
  const massimo = Math.max(0, ...settimane.map((s) => s.operazioni));
  const ultima = settimane.at(-1)?.dal;
  const nome = (dal: string) => t.settimana(breve(dal), breve(domenica(dal)));
  return (
    <section aria-label={t.settimane} className="flex flex-col gap-3">
      <h3 className="text-titolo-scheda">{t.settimane}</h3>
      {massimo === 0 ? (
        <p className="text-sm text-neutro-600">{t.nessunaSettimana}</p>
      ) : (
        <BarreNelTempo
          massimo={massimo}
          testoMassimo={t.massimo(numero(massimo))}
          inizio={breve(settimane[0]?.dal ?? '')}
          fine={t.inCorso}
          voci={settimane.map((s) => ({
            chiave: s.dal,
            valore: s.operazioni,
            lettura: (
              <>
                <strong className="text-neutro-900">{operazioni(s.operazioni)}</strong>,{' '}
                {nome(s.dal)}
                {s.dal === ultima ? ` (${t.inCorso})` : ''}
              </>
            ),
          }))}
        />
      )}
      <details className="text-sm">
        <summary className="min-h-tocco cursor-pointer content-center rounded-sm font-semibold md:min-h-8">
          {t.tabella}
        </summary>
        <table className={classi(classiTabella.tabella, 'mt-2 tabular-nums')}>
          <thead className={classiTabella.intestazione}>
            <tr>
              <th scope="col" className="px-2 py-2">
                {t.colonne.settimana}
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                {t.colonne.operazioni}
              </th>
              <th scope="col" className="px-2 py-2 text-right">
                {t.colonne.utenti}
              </th>
            </tr>
          </thead>
          <tbody>
            {settimane.map((s) => (
              <tr key={s.dal} className={classiTabella.riga}>
                <th scope="row" className="px-2 py-2 text-left font-normal">
                  {`${breve(s.dal)} – ${breve(domenica(s.dal))}`}
                  {s.dal === ultima ? ` (${t.inCorso})` : ''}
                </th>
                <td className="px-2 py-2 text-right">{numero(s.operazioni)}</td>
                <td className="px-2 py-2 text-right">{numero(s.utentiAttivi)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

/** Quanto usano il programma: le ultime 12 settimane e, per il periodo scelto, ogni modulo. */
export function Utilizzo({ id }: { id: string }) {
  const [periodo, setPeriodo] = useState<PeriodoUtilizzo>('30');
  const utilizzo = useQuery(queryUtilizzo(id, periodo));
  const dati = utilizzo.data;
  const massimo = Math.max(0, ...(dati?.perModulo.map((m) => m.operazioni) ?? []));
  return (
    <Scheda className="gap-6">
      <IntestazioneScheda titolo={t.titolo} descrizione={t.descrizione} />
      {utilizzo.error ? (
        <ErroreConRiprova
          errore={utilizzo.error}
          inCorso={utilizzo.isFetching}
          onRiprova={() => {
            void utilizzo.refetch();
          }}
        />
      ) : null}
      {dati ? (
        <Settimane settimane={dati.settimane} />
      ) : utilizzo.error ? null : (
        <div aria-busy="true">
          <span className="sr-only">{it.comune.caricamento}</span>
          <Scheletro className="h-44 w-full" />
        </div>
      )}
      {/* Il periodo resta anche dopo un errore: se ne può scegliere un altro. */}
      <section aria-label={t.moduli} className="flex flex-col gap-3">
        <div className="flex flex-col justify-between gap-2 md:flex-row md:flex-wrap md:items-center">
          <h3 className="text-titolo-scheda">{t.moduli}</h3>
          <Segmenti<PeriodoUtilizzo>
            etichetta={t.periodo}
            // In riga, a 390 px uscirebbero dal riquadro.
            className="max-sm:grid max-sm:grid-cols-2"
            opzioni={PERIODI_UTILIZZO.map((valore) => ({ valore, etichetta: t.periodi[valore] }))}
            valore={periodo}
            onCambia={setPeriodo}
          />
        </div>
        {dati ? (
          <div
            aria-busy={utilizzo.isPlaceholderData}
            className={classi(
              'flex flex-col gap-3 transition-opacity duration-150 motion-reduce:transition-none',
              utilizzo.isPlaceholderData ? 'opacity-60' : '',
            )}
          >
            <p role="status" className="text-sm text-neutro-600 tabular-nums">
              {utilizzo.isPlaceholderData
                ? it.comune.caricamento
                : dati.totale === 0
                  ? t.nessunModulo
                  : t.totale(dati.totale, numero(dati.totale))}
            </p>
            <ul aria-label={t.moduli} className="flex flex-col gap-3 empty:hidden">
              {dati.perModulo.map((m) => (
                <li key={m.modulo} className="flex flex-col gap-1 text-sm">
                  <span className="flex justify-between gap-3">
                    <span>{nomeModulo(m.modulo)}</span>
                    <span className="font-semibold tabular-nums">{numero(m.operazioni)}</span>
                  </span>
                  <BarraQuota valore={m.operazioni} massimo={massimo} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </Scheda>
  );
}
