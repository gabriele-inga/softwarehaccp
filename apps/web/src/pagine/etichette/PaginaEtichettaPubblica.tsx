import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { queryEtichettaPubblica } from '../../api/etichette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const rotta = getRouteApi('/e');

/**
 * F-309: pagina pubblica del prodotto (e-label), aperta dal QR senza accesso: solo le
 * informazioni già in etichetta, nessun cookie né statistica. Fonte: docs/ricerche/F-309-e-label.md
 */
export function PaginaEtichettaPubblica() {
  const { t } = useTranslation('etichette');
  const { t: token } = rotta.useSearch();
  const q = useQuery({ ...queryEtichettaPubblica(token ?? ''), enabled: !!token });
  const assente = !token || (q.error instanceof ErroreApi && [400, 404].includes(q.error.stato));
  if (assente)
    return (
      <div className="mx-auto flex max-w-prose flex-col gap-3">
        <h1 className="text-2xl font-semibold">{t('pubblica.nonDisponibileTitolo')}</h1>
        <p>{t('pubblica.nonDisponibile')}</p>
      </div>
    );
  if (q.error) return <AvvisoErrore errore={q.error} />;
  const e = q.data;
  if (!e) return null;
  const voci: [string | null, string | null][] = [
    [null, e.quantitaNetta],
    [null, e.conservazione],
    [null, e.istruzioniUso],
    [t('pubblica.origine'), e.origine],
    [t('pubblica.operatore'), e.operatore],
    [t('pubblica.stabilimento'), e.stabilimento],
  ];
  return (
    <article className="mx-auto flex max-w-prose flex-col gap-3">
      <h1 className="text-2xl font-semibold">{e.denominazione}</h1>
      {e.ingredienti.length > 0 ? (
        <p>
          <strong>{t('ingredienti')}</strong>{' '}
          {e.ingredienti.map((s, k) => (s.evidenza ? <strong key={k}>{s.testo}</strong> : s.testo))}
        </p>
      ) : null}
      {e.contiene ? (
        <p>
          <strong>{e.contiene}</strong>
        </p>
      ) : null}
      {e.tracce ? <p>{e.tracce}</p> : null}
      {e.nutrizione ? (
        <table className="border-collapse text-left">
          <caption className="text-left font-medium">
            {t('nutrizione', { riferimento: e.nutrizione.riferimento })}
          </caption>
          <tbody>
            {e.nutrizione.righe.map((r) => (
              <tr key={r.nome}>
                <th scope="row" className={`border px-2 py-1 font-normal ${r.diCui ? 'pl-6' : ''}`}>
                  {r.nome}
                </th>
                <td className="border px-2 py-1">{r.valore}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {voci
        .filter((v): v is [string | null, string] => !!v[1])
        .map(([etichetta, valore]) => (
          <p key={valore}>
            {etichetta ? <strong>{etichetta} </strong> : null}
            {valore}
          </p>
        ))}
      <p className="rounded-md bg-neutro-100 px-3 py-2 text-sm">{t('pubblica.avviso')}</p>
    </article>
  );
}
