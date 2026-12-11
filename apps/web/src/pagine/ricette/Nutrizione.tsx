import { arrotondaNutriente, NUTRIENTI_UE, type NutrizioneRicetta } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { queryNutrizione } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

const nomeNutriente = new Map(NUTRIENTI_UE.map((n) => [n.codice, n]));
type Valori = NonNullable<NutrizioneRicetta['per100g']>;

/** Valore arrotondato (stesse regole per 100 g e per porzione); `*` se incompleto. */
function cella(valori: Valori | null, codice: keyof Valori) {
  const v = valori?.[codice];
  if (!v) return '';
  const testo = arrotondaNutriente(codice, v.valore).testo;
  return v.completo ? testo : `${testo}*`;
}

/** F-302: valori nutrizionali della ricetta calcolati dagli ingredienti (sola lettura). */
export function PannelloNutrizione({ tenantId, id }: { tenantId: string; id: string }) {
  const { t } = useTranslation('ricette');
  const q = useQuery(queryNutrizione(tenantId, id));
  if (q.error) return <AvvisoErrore errore={q.error} />;
  const n = q.data;
  if (!n) return null;
  const incompleto = [n.per100g, n.perPorzione].some(
    (x) => x && Object.values(x).some((v) => !v.completo),
  );
  return (
    <section
      className="flex flex-col gap-2 rounded-md bg-neutro-50 p-3"
      aria-labelledby={`nutrizione-${id}`}
    >
      <h3 id={`nutrizione-${id}`} className="font-medium">
        {t('nutrizione.titolo')}
      </h3>
      <p className="text-sm text-neutro-700">{t('nutrizione.nota')}</p>
      {n.pesoFinaleG !== null ? (
        <p className="text-sm">{t('nutrizione.pesoFinale', { peso: Math.round(n.pesoFinaleG) })}</p>
      ) : null}
      {n.per100g ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th scope="col" className="py-1 pr-2">
                  {t('nutrizione.nutriente')}
                </th>
                <th scope="col" className="py-1 pr-2 text-right">
                  {t('nutrizione.per100g')}
                </th>
                {n.perPorzione && n.pesoPorzioneG !== null ? (
                  <th scope="col" className="py-1 text-right">
                    {t('nutrizione.perPorzione', { peso: Math.round(n.pesoPorzioneG) })}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {NUTRIENTI_UE.map((x) => {
                const info = nomeNutriente.get(x.codice);
                return (
                  <tr key={x.codice} className="border-t border-neutro-200">
                    <th scope="row" className={`py-1 pr-2 font-normal ${x.diCui ? 'pl-4' : ''}`}>
                      {`${info?.nome ?? x.codice} (${x.unita})`}
                    </th>
                    <td className="py-1 pr-2 text-right">{cella(n.per100g, x.codice)}</td>
                    {n.perPorzione ? (
                      <td className="py-1 text-right">{cella(n.perPorzione, x.codice)}</td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-stato-attenzione">{t('nutrizione.nonCalcolabile')}</p>
      )}
      {incompleto ? <p className="text-sm">{t('nutrizione.incompleto')}</p> : null}
      {n.energiaIngredienti ? (
        <p className="text-sm text-neutro-700">
          {t('nutrizione.energiaIngredienti', {
            kj: Math.round(n.energiaIngredienti.kj),
            kcal: Math.round(n.energiaIngredienti.kcal),
          })}
        </p>
      ) : null}
      {n.avvisi.length > 0 ? (
        <ul className="list-disc pl-5 text-sm text-stato-attenzione">
          {n.avvisi.map((a, i) => (
            <li key={i}>
              {t(`nutrizione.avvisi.${a.tipo}`, {
                nome: a.nome,
                unita: a.unita ?? '',
                elenco: (a.nutrienti ?? [])
                  .map((c) => nomeNutriente.get(c)?.nome.toLowerCase() ?? c)
                  .join(', '),
              })}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-neutro-700">{t('nutrizione.arrotondamenti')}</p>
    </section>
  );
}
