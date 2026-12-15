import type { CampoModello, VoceStorico } from '@haccp/shared';
import { classi, classiRigaElenco, classiTabella, ElencoRighe, Scheda } from '@haccp/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StrumentoUsato } from '../strumenti/StrumentoUsato.js';
import { dataOra, Segni, StatoEsito } from './comune.js';
import { Valori } from './Valori.js';

const classeIntestazione = classi(
  classiTabella.cellaIntestazione,
  'tracking-wide whitespace-nowrap uppercase',
);

/**
 * F-266: le registrazioni dello storico. Da 1280 px una tabella vera con le colonne allineate
 * (data e ora, punto, valori, esito, chi ha registrato): tutta la riga porta al dettaglio, ma il
 * collegamento resta quello sulla data, per la tastiera e i lettori di schermo. Sotto (accanto
 * alla barra laterale restano meno di 700 px), le righe del telefono. Le due forme sono nel
 * documento insieme: il CSS ne mostra una.
 */
export function ElencoRegistri({
  tenantId,
  voci,
  campi,
}: {
  tenantId: string;
  voci: readonly VoceStorico[];
  /** Campi di ogni versione di modello presente (etichette e unità dei valori). */
  campi: Record<string, CampoModello[]>;
}) {
  const { t } = useTranslation('registri');
  const navigate = useNavigate();

  const collegamento = (v: VoceStorico, children: ReactNode, className: string) => (
    <Link
      to="/t/$tenantId/registri/$registrazioneId"
      params={{ tenantId, registrazioneId: v.id }}
      aria-label={t('apri', { nome: v.puntoNome, quando: dataOra(v.eseguitaIl) })}
      className={className}
    >
      {children}
    </Link>
  );
  const valori = (v: VoceStorico) => (
    <>
      <Valori
        compatti
        campi={campi[v.modello] ?? []}
        valori={v.valori}
        fuoriLimite={v.fuoriLimite}
      />
      {v.strumento ? <StrumentoUsato nome={v.strumento} /> : null}
    </>
  );
  // Il clic su un punto qualsiasi della riga apre il dettaglio, tranne mentre si seleziona testo.
  const apriRiga = (e: MouseEvent<HTMLTableRowElement>, v: VoceStorico) => {
    if (e.target instanceof Element && e.target.closest('a, button')) return;
    if (window.getSelection()?.toString()) return;
    void navigate({
      to: '/t/$tenantId/registri/$registrazioneId',
      params: { tenantId, registrazioneId: v.id },
    });
  };

  return (
    <>
      {/* Telefono e schermi stretti: righe */}
      <Scheda spaziatura="nessuno" className="overflow-hidden xl:hidden">
        <ElencoRighe className="divide-primario/10">
          {voci.map((v) => (
            <li key={v.id}>
              {collegamento(
                v,
                <>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold text-neutro-900">{v.puntoNome}</span>
                    <span className="text-sm text-neutro-600 tabular-nums">
                      {dataOra(v.eseguitaIl)} · {v.eseguitaDa}
                    </span>
                    {valori(v)}
                    <span className="flex flex-wrap items-center gap-2">
                      <StatoEsito esito={v.esito} />
                      <Segni corretta={v.versione > 1} tardiva={v.tardiva} offline={v.offline} />
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
                </>,
                classiRigaElenco,
              )}
            </li>
          ))}
        </ElencoRighe>
      </Scheda>
      {/* Da 1280 px: tabella */}
      <Scheda spaziatura="nessuno" className="hidden overflow-hidden xl:block">
        <div className="overflow-x-auto">
          <table className={classiTabella.tabella}>
            <thead className={classiTabella.intestazione}>
              <tr>
                <th scope="col" className={classi(classeIntestazione, 'w-40')}>
                  {t('quando')}
                </th>
                <th scope="col" className={classi(classeIntestazione, 'w-[17%]')}>
                  {t('punto')}
                </th>
                <th scope="col" className={classeIntestazione}>
                  {t('valori')}
                </th>
                <th scope="col" className={classi(classeIntestazione, 'w-32')}>
                  {t('esito')}
                </th>
                <th scope="col" className={classi(classeIntestazione, 'w-32')}>
                  {t('autore')}
                </th>
                <td className="border-b border-bordo" />
              </tr>
            </thead>
            <tbody>
              {voci.map((v) => (
                <tr
                  key={v.id}
                  className={classi(
                    classiTabella.riga,
                    'cursor-pointer border-primario/10 transition-colors duration-150 ease-uscita focus-within:bg-superficie-tenue/70 motion-reduce:transition-none',
                  )}
                  onClick={(e) => {
                    apriRiga(e, v);
                  }}
                >
                  <th
                    scope="row"
                    className={classi(
                      classiTabella.cella,
                      'text-left font-normal whitespace-nowrap tabular-nums',
                    )}
                  >
                    {collegamento(
                      v,
                      dataOra(v.eseguitaIl),
                      'rounded-sm font-semibold text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento',
                    )}
                  </th>
                  <td className={classiTabella.cella}>
                    <span className="font-semibold text-neutro-900">{v.puntoNome}</span>
                    {v.locale ? <span className="block text-neutro-600">{v.locale}</span> : null}
                  </td>
                  <td className={classiTabella.cella}>{valori(v)}</td>
                  <td className={classiTabella.cella}>
                    <span className="flex flex-col items-start gap-1">
                      <StatoEsito esito={v.esito} />
                      <Segni corretta={v.versione > 1} tardiva={v.tardiva} offline={v.offline} />
                    </span>
                  </td>
                  <td className={classi(classiTabella.cella, 'text-neutro-700')}>{v.eseguitaDa}</td>
                  <td className="w-10 py-3 pr-4 text-right">
                    <ChevronRight aria-hidden="true" className="inline size-4.5 text-neutro-600" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Scheda>
    </>
  );
}
