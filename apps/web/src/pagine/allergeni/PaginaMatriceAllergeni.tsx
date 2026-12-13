import { ALLERGENI_UE, TIPI_RICETTA, type TipoRicetta } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMatriceAllergeni } from '../../api/allergeni.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';
import { MenuAllergeni } from './MenuAllergeni.js';

const rotta = getRouteApi('/t/$tenantId/allergeni');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';

/** F-303: matrice ricette × 14 allergeni per banco e ristorazione, con PDF. */
export function PaginaMatriceAllergeni() {
  const { t } = useTranslation('allergeni');
  const { tenantId } = rotta.useParams();
  const [tipo, setTipo] = useState<TipoRicetta | null>(null);
  const matrice = useQuery(queryMatriceAllergeni(tenantId, tipo));
  const contesto = useQuery(queryContesto(tenantId));
  const esporta = (contesto.data?.permessi.export.livello ?? 'nessuno') !== 'nessuno';
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const righe = matrice.data?.righe ?? [];
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('filtro')}</span>
          <select
            className={classeSelect}
            value={tipo ?? ''}
            onChange={(e) => {
              setTipo(e.target.value === '' ? null : (e.target.value as TipoRicetta));
            }}
          >
            <option value="">{t('filtri.tutte')}</option>
            {TIPI_RICETTA.map((x) => (
              <option key={x} value={x}>
                {t(`filtri.${x}`)}
              </option>
            ))}
          </select>
        </label>
        {esporta ? (
          <ScaricaPdf
            tenantId={tenantId}
            richiesta={{ tipo: 'matrice_allergeni' }}
            etichetta={t('scaricaPdf')}
          />
        ) : null}
        <Link
          to="/t/$tenantId/impostazioni/schede-materie"
          params={{ tenantId }}
          className="flex min-h-tocco items-center underline"
        >
          {t('schede')}
        </Link>
      </div>
      <p className="text-sm text-neutro-700">{t('legenda')}</p>
      {matrice.error ? <AvvisoErrore errore={matrice.error} /> : null}
      {matrice.data && righe.length === 0 ? <p>{t('nessuna')}</p> : null}
      {righe.length > 0 ? (
        <div className="overflow-x-auto rounded-lg bg-superficie">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 bg-superficie p-2 text-left">
                  {t('ricetta')}
                </th>
                {ALLERGENI_UE.map((a) => (
                  <th
                    key={a.codice}
                    scope="col"
                    className="p-1 align-bottom text-xs font-medium [writing-mode:vertical-rl]"
                  >
                    {a.nome}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {righe.map((r) => (
                <tr key={r.ricettaId} className="border-t border-neutro-200">
                  <th scope="row" className="sticky left-0 bg-superficie p-2 text-left font-medium">
                    {r.completo ? r.nome : t('incompleta', { nome: r.nome })}
                  </th>
                  {ALLERGENI_UE.map((a) => {
                    const stato = r.contiene.includes(a.codice)
                      ? 'contiene'
                      : r.tracce.includes(a.codice)
                        ? 'tracce'
                        : 'assente';
                    return (
                      <td
                        key={a.codice}
                        className="p-1 text-center font-bold"
                        aria-label={t('cella', {
                          ricetta: r.nome,
                          allergene: a.nome,
                          stato: t(stato),
                        })}
                      >
                        {stato === 'contiene' ? 'X' : stato === 'tracce' ? 'T' : ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <MenuAllergeni tenantId={tenantId} scrive={scrive} esporta={esporta} />
    </div>
  );
}
