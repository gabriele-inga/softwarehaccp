import type { PeriodoDashboard } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { queryDashboardSedi } from '../api/dashboard.js';
import { scegliSede } from '../api/sede-corrente.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';

/**
 * F-075: vista multi-sede del cruscotto (una riga per sede accessibile) per chi lavora su più
 * sedi; il nome della sede la rende quella corrente.
 */
export function TutteLeSedi({
  tenantId,
  periodo,
  sedeCorrente,
}: {
  tenantId: string;
  periodo: PeriodoDashboard;
  sedeCorrente: string;
}) {
  const { t } = useTranslation('dashboard');
  const q = useQuery(queryDashboardSedi(tenantId, periodo));
  const colonne = ['indice', 'mancati', 'fuoriLimite', 'ncAperte'] as const;
  return (
    <section className="flex flex-col gap-2" aria-labelledby="titolo-tutte-le-sedi">
      <h2 id="titolo-tutte-le-sedi" className="text-xl font-bold">
        {t('tutteLeSedi.titolo')}
      </h2>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {q.data ? (
        <div
          className="overflow-x-auto rounded-lg bg-white focus-visible:outline-2 focus-visible:outline-primario"
          role="region"
          aria-label={t('tutteLeSedi.titolo')}
          tabIndex={0}
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('tutteLeSedi.titolo')}</caption>
            <thead>
              <tr>
                <th scope="col" className="p-3">
                  {t('tutteLeSedi.sede')}
                </th>
                {colonne.map((c) => (
                  <th key={c} scope="col" className="p-3 text-right">
                    {t(`tutteLeSedi.colonne.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {q.data.sedi.map((s) => (
                <tr
                  key={s.sedeId}
                  className="border-t border-neutro-200"
                  aria-current={s.sedeId === sedeCorrente ? 'true' : undefined}
                >
                  <th scope="row" className="p-1 font-normal">
                    <button
                      type="button"
                      className="min-h-tocco px-2 text-left underline"
                      aria-label={t('tutteLeSedi.apri', { nome: s.nome })}
                      onClick={() => {
                        scegliSede(tenantId, s.sedeId);
                      }}
                    >
                      {s.sedeId === sedeCorrente ? <strong>{s.nome}</strong> : s.nome}
                    </button>
                  </th>
                  <td className="p-3 text-right tabular-nums">
                    {s.indice === null ? '—' : t('percentuale', { valore: s.indice })}
                  </td>
                  <td className="p-3 text-right tabular-nums">{s.mancati}</td>
                  <td className="p-3 text-right tabular-nums">{s.fuoriLimite}</td>
                  <td className="p-3 text-right tabular-nums">{s.ncAperte}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
