import {
  ALLERGENI_UE,
  MERCATI_EXPORT,
  type EtichettaExport,
  type MercatoExport,
  type SpecificaAllergene,
} from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryEtichettaExport } from '../../api/etichette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta-export');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
const nomeAllergene = new Map(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * F-310: bozza di etichetta per Stati Uniti, Canada e Australia-NZ: «Contains» con i nomi del
 * paese, tabella nutrizionale con i suoi arrotondamenti e ciò che resta da completare. Sola
 * lettura, nulla si salva (docs/ricerche/F-310-etichette-export.md).
 */
export function PaginaEtichettaExport() {
  const { t } = useTranslation('etichette');
  const { tenantId, ricettaId } = rotta.useParams();
  const id = useId();
  const [mercato, setMercato] = useState<MercatoExport>('usa');
  const bozza = useQuery(queryEtichettaExport(tenantId, ricettaId, mercato));
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">
        {t('esportazione.titolo', { nome: bozza.data?.denominazione ?? '' })}
      </h1>
      <Link
        to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta"
        params={{ tenantId, ricettaId }}
        className="min-h-tocco self-start underline"
      >
        {t('esportazione.torna')}
      </Link>
      <p role="note" className="rounded-md border border-stato-attenzione bg-superficie p-3">
        {t('esportazione.avvertenza')}
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-m`} className="font-medium">
          {t('esportazione.mercato')}
        </label>
        <select
          id={`${id}-m`}
          className={classeSelect}
          value={mercato}
          onChange={(e) => {
            setMercato(e.target.value as MercatoExport);
          }}
        >
          {MERCATI_EXPORT.map((m) => (
            <option key={m} value={m}>
              {t(`esportazione.mercati.${m}`)}
            </option>
          ))}
        </select>
      </div>
      {bozza.error ? <AvvisoErrore errore={bozza.error} /> : null}
      {bozza.data ? <Bozza e={bozza.data} /> : null}
    </div>
  );
}

function Bozza({ e }: { e: EtichettaExport }) {
  const { t } = useTranslation('etichette');
  const id = useId();
  const specifica = (s: SpecificaAllergene) => t(`esportazione.specifiche.${s}`);
  const p = e.pannello;
  return (
    <>
      <section aria-labelledby={`${id}-a`} className="flex flex-col gap-2">
        <h2 id={`${id}-a`} className="text-lg font-semibold">
          {t('esportazione.allergeni')}
        </h2>
        {e.contiene ? (
          <p lang="en">
            <strong>{e.contiene.titolo}:</strong>{' '}
            {e.contiene.voci.map((v, i) => (
              <span key={v.nome}>
                {i > 0 ? ', ' : ''}
                <strong>{v.nome}</strong>
                {v.specifica ? (
                  <span lang="it" className="text-stato-critico">
                    {' '}
                    [{specifica(v.specifica)}]
                  </span>
                ) : null}
              </span>
            ))}
          </p>
        ) : (
          <p>{t('esportazione.nessunAllergene')}</p>
        )}
        {e.nonPrevisti.length > 0 ? (
          <p className="text-neutro-700">
            {t('esportazione.nonPrevisti', {
              nomi: e.nonPrevisti.map((c) => nomeAllergene.get(c) ?? c).join(', '),
            })}
          </p>
        ) : null}
      </section>
      <section aria-labelledby={`${id}-n`} className="flex flex-col gap-2">
        <h2 id={`${id}-n`} className="text-lg font-semibold">
          {t('esportazione.tabella')}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full max-w-md border-collapse border-2 border-neutro-900 bg-superficie text-sm tema-chiaro">
            <caption lang="en" className="text-left text-lg font-bold">
              {p.titolo}
            </caption>
            <thead>
              <tr className="border-b border-neutro-900">
                <th scope="col" className="p-1 text-left">
                  {t('esportazione.nutriente')}
                </th>
                {p.colonne.map((c) => (
                  <th key={c} scope="col" className="p-1 text-right">
                    {c === '100g'
                      ? t('esportazione.per100g')
                      : p.porzioneG === null
                        ? t('esportazione.porzioneAssente')
                        : t('esportazione.porzione', { g: p.porzioneG })}
                  </th>
                ))}
                {p.vd ? (
                  <th scope="col" lang="en" className="p-1 text-right">
                    {t('esportazione.vd')}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {p.righe.map((r) => (
                <tr key={r.nome} className="border-b border-neutro-300">
                  <th
                    scope="row"
                    lang="en"
                    className={`p-1 text-left ${r.rientro ? 'pl-5 font-normal' : ''}`}
                  >
                    {r.nome}
                  </th>
                  {r.valori.map((v, i) => (
                    <td key={p.colonne[i]} className="p-1 text-right">
                      {v ?? (
                        <span className="text-stato-critico">{t('esportazione.daCompletare')}</span>
                      )}
                    </td>
                  ))}
                  {p.vd ? (
                    <td className="p-1 text-right">
                      {!r.conVd
                        ? t('esportazione.senzaVd')
                        : (r.percentuale ?? (
                            <span className="text-stato-critico">
                              {t('esportazione.daCompletare')}
                            </span>
                          ))}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-neutro-700">{t('esportazione.sodio')}</p>
      </section>
      <section aria-labelledby={`${id}-m`} className="flex flex-col gap-2">
        <h2 id={`${id}-m`} className="text-lg font-semibold">
          {t('esportazione.mancanze')}
        </h2>
        <ul className="list-disc pl-5">
          {e.mancanze.map((m) => (
            <li key={m.codice}>
              {t(`esportazione.codiciMancanze.${m.codice}`, {
                dettagli: (m.codice === 'specificare'
                  ? m.dettagli.map((d) => specifica(d as SpecificaAllergene))
                  : m.dettagli
                ).join(', '),
              })}
            </li>
          ))}
          <li>{t('esportazione.verifiche')}</li>
        </ul>
        <h3 className="font-semibold">{t('esportazione.fonti')}</h3>
        <ul className="list-disc pl-5 text-sm text-neutro-700">
          {e.fonti.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
