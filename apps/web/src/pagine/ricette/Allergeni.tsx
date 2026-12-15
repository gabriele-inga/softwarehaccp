import { ALLERGENI_UE } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAllergeniRicetta } from '../../api/allergeni.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const nome = new Map(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * F-303: allergeni della ricetta propagati dai semilavorati e ingredienti con l'allergene
 * evidenziato in grassetto (art. 21 Reg. UE 1169/2011).
 */
export function PannelloAllergeni({ tenantId, id }: { tenantId: string; id: string }) {
  const { t } = useTranslation('allergeni');
  const q = useQuery(queryAllergeniRicetta(tenantId, id));
  if (q.error) return <AvvisoErrore errore={q.error} />;
  const a = q.data;
  if (!a) return null;
  const nomi = (c: readonly string[]) => c.map((x) => nome.get(x as never) ?? x);
  return (
    <section className="flex flex-col gap-3" aria-labelledby={`allergeni-${id}`}>
      <h3 id={`allergeni-${id}`} className="text-titolo-scheda">
        {t('pannello.titolo')}
      </h3>
      {a.contiene.length > 0 ? (
        <p>
          {t('pannello.contiene')}
          {nomi(a.contiene).map((n, i) => (
            <Fragment key={n}>
              {i > 0 ? ', ' : null}
              <strong>{n}</strong>
            </Fragment>
          ))}
        </p>
      ) : a.completo ? (
        <p>{t('pannello.nessuno')}</p>
      ) : null}
      {a.tracce.length > 0 ? (
        <p>{t('pannello.tracce', { elenco: nomi(a.tracce).join(', ') })}</p>
      ) : null}
      {a.nonIndicati.length > 0 ? (
        <p className="text-tono-attenzione">
          {t('pannello.incompleto', { elenco: a.nonIndicati.join(', ') })}
        </p>
      ) : null}
      {a.ingredienti.length > 0 ? (
        <>
          <p className="border-t border-primario/10 pt-3 text-sm font-medium">
            {t('pannello.ingredienti')}
          </p>
          <ul className="list-disc pl-5 text-sm md:columns-2">
            {a.ingredienti.map((i, k) => (
              <li key={k}>
                {i.allergeni && i.allergeni.length > 0 ? <strong>{i.nome}</strong> : i.nome}
                {i.allergeni && i.allergeni.length > 0
                  ? ` (${nomi(i.allergeni).join(', ').toLowerCase()})`
                  : null}
                {i.via.length > 0 ? ` – ${t('pannello.via', { nome: i.via.join(' › ') })}` : null}
              </li>
            ))}
          </ul>
          <p className="text-xs text-neutro-600">{t('pannello.nota')}</p>
        </>
      ) : null}
    </section>
  );
}
