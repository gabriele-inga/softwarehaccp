import type { NonConformita } from '@haccp/shared';
import { classi, classiRigaElenco, classiTabella, ElencoRighe, Scheda } from '@haccp/ui';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import type { MouseEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dataOraNc, StatoNcIndicatore } from './comune.js';
import { IndicatoreGravita } from './PaginaGravita.js';

const classeIntestazione = classi(
  classiTabella.cellaIntestazione,
  'tracking-wide whitespace-nowrap uppercase',
);

/** Cella senza valore: una lineetta per l'occhio, la parola per i lettori di schermo. */
function Assente({ testo }: { testo: string }) {
  return (
    <>
      <span aria-hidden="true" className="text-neutro-600">
        —
      </span>
      <span className="sr-only">{testo}</span>
    </>
  );
}

/**
 * F-266: le non conformità dell'elenco. Da 1280 px una tabella vera (codice e rilevazione, titolo
 * e punto, gravità, stato, responsabile): tutta la riga porta al dettaglio, ma il collegamento
 * resta quello sul codice, per la tastiera e i lettori di schermo. Sotto, le righe del telefono.
 * Le due forme sono nel documento insieme: il CSS ne mostra una.
 */
export function ElencoNc({ tenantId, nc }: { tenantId: string; nc: readonly NonConformita[] }) {
  const { t } = useTranslation('nc');
  const navigate = useNavigate();

  const collegamento = (n: NonConformita, children: ReactNode, className: string) => (
    <Link
      to="/t/$tenantId/nc/$ncId"
      params={{ tenantId, ncId: n.id }}
      aria-label={t('apri', { codice: n.codice, titolo: n.titolo })}
      className={className}
    >
      {children}
    </Link>
  );
  // Il clic su un punto qualsiasi della riga apre il dettaglio, tranne mentre si seleziona testo.
  const apriRiga = (e: MouseEvent<HTMLTableRowElement>, n: NonConformita) => {
    if (e.target instanceof Element && e.target.closest('a, button')) return;
    if (window.getSelection()?.toString()) return;
    void navigate({ to: '/t/$tenantId/nc/$ncId', params: { tenantId, ncId: n.id } });
  };

  return (
    <>
      {/* Telefono e schermi stretti: righe */}
      <Scheda spaziatura="nessuno" className="overflow-hidden xl:hidden">
        <ElencoRighe className="divide-primario/10">
          {nc.map((n) => (
            <li key={n.id}>
              {collegamento(
                n,
                <>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-sm text-neutro-600 tabular-nums">
                      {n.codice} · {dataOraNc(n.rilevataIl)}
                      {n.origine === 'automatica' ? ` · ${t('automatica')}` : ''}
                    </span>
                    <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900">
                      {n.titolo}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatoNcIndicatore stato={n.stato} />
                      {n.gravita ? <IndicatoreGravita gravita={n.gravita} /> : null}
                      {n.responsabile ? (
                        <span className="text-sm text-neutro-600">
                          {t('responsabileBreve', { nome: n.responsabile.nome })}
                        </span>
                      ) : null}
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
                  {t('colonne.codice')}
                </th>
                <th scope="col" className={classeIntestazione}>
                  {t('campi.titolo')}
                </th>
                <th scope="col" className={classi(classeIntestazione, 'w-32')}>
                  {t('campi.gravita')}
                </th>
                <th scope="col" className={classi(classeIntestazione, 'w-40')}>
                  {t('colonne.stato')}
                </th>
                <th scope="col" className={classi(classeIntestazione, 'w-36')}>
                  {t('campi.responsabile')}
                </th>
                <td className="border-b border-bordo" />
              </tr>
            </thead>
            <tbody>
              {nc.map((n) => (
                <tr
                  key={n.id}
                  className={classi(
                    classiTabella.riga,
                    'cursor-pointer border-primario/10 transition-colors duration-150 ease-uscita focus-within:bg-superficie-tenue/70 motion-reduce:transition-none',
                  )}
                  onClick={(e) => {
                    apriRiga(e, n);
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
                      n,
                      n.codice,
                      'rounded-sm font-semibold text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento',
                    )}
                    <span className="block text-neutro-600">{dataOraNc(n.rilevataIl)}</span>
                  </th>
                  <td className={classiTabella.cella}>
                    <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900">
                      {n.titolo}
                    </span>
                    {n.punto || n.origine === 'automatica' ? (
                      <span className="block text-neutro-600">
                        {[n.punto?.nome, n.origine === 'automatica' ? t('automatica') : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    ) : null}
                  </td>
                  <td className={classiTabella.cella}>
                    {n.gravita ? (
                      <IndicatoreGravita gravita={n.gravita} />
                    ) : (
                      <Assente testo={t('gravitaNessuna')} />
                    )}
                  </td>
                  <td className={classiTabella.cella}>
                    <StatoNcIndicatore stato={n.stato} />
                  </td>
                  <td className={classi(classiTabella.cella, 'text-neutro-700')}>
                    {n.responsabile ? (
                      n.responsabile.nome
                    ) : (
                      <Assente testo={t('nessunResponsabile')} />
                    )}
                  </td>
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
