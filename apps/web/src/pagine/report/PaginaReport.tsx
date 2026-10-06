import { dataLocale, type ValoriPeriodo } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { parametriConfronto, queryConfronto } from '../../api/report.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';

const rotta = getRouteApi('/t/$tenantId/report');
const data = (g: string) => g.split('-').reverse().join('/');
const spostaGiorno = (g: string, n: number) => {
  const d = new Date(`${g}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Differenza leggibile tra periodo e confronto (punti percentuali per l'indice). */
function differenza(a: number | null, b: number | null, unita = ''): string {
  if (a === null || b === null) return '—';
  const d = a - b;
  return `${d > 0 ? '+' : ''}${String(d)}${unita}`;
}

function Celle({ p, c }: { p: ValoriPeriodo; c: ValoriPeriodo }) {
  const indice = (v: ValoriPeriodo) => (v.indice === null ? '—' : `${String(v.indice)}%`);
  return (
    <>
      <td className="px-2 py-2">{indice(p)}</td>
      <td className="px-2 py-2">{indice(c)}</td>
      <td className="px-2 py-2">{differenza(p.indice, c.indice, ' pp')}</td>
      <td className="px-2 py-2">{p.fuoriLimite}</td>
      <td className="px-2 py-2">{c.fuoriLimite}</td>
      <td className="px-2 py-2">{p.ncAperte}</td>
      <td className="px-2 py-2">{c.ncAperte}</td>
      <td className="px-2 py-2">{p.ncChiuse}</td>
      <td className="px-2 py-2">{c.ncChiuse}</td>
    </>
  );
}

/** F-099: confronto tra sedi e periodi (funzione Pro), con CSV e PDF. */
export function PaginaReport() {
  const { t } = useTranslation('report');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const oggi = dataLocale(new Date());
  const [dal, setDal] = useState(spostaGiorno(oggi, -29));
  const [al, setAl] = useState(oggi);
  const [personalizzato, setPersonalizzato] = useState(false);
  const [confrontoDal, setConfrontoDal] = useState(spostaGiorno(oggi, -59));
  const [confrontoAl, setConfrontoAl] = useState(spostaGiorno(oggi, -30));
  const incluso = contesto.data?.funzioni.includes('report_avanzati') ?? false;
  const filtri = personalizzato ? { dal, al, confrontoDal, confrontoAl } : { dal, al };
  const valido =
    dal <= al &&
    (!personalizzato || (confrontoDal !== '' && confrontoAl !== '' && confrontoDal <= confrontoAl));
  const report = useQuery({ ...queryConfronto(tenantId, filtri), enabled: incluso && valido });
  const esporta = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  const r = report.data;
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      {contesto.data && !incluso ? <p>{t('nonIncluso')}</p> : null}
      {incluso ? (
        <>
          <p className="text-neutro-700">{t('spiegazione')}</p>
          <fieldset className="grid gap-3 rounded-lg bg-white p-4 sm:grid-cols-2">
            <legend className="sr-only">{t('periodo')}</legend>
            <Campo
              etichetta={t('dal')}
              type="date"
              value={dal}
              onChange={(e) => {
                setDal(e.target.value);
              }}
            />
            <Campo
              etichetta={t('al')}
              type="date"
              value={al}
              onChange={(e) => {
                setAl(e.target.value);
              }}
            />
            <label className="flex min-h-tocco items-center gap-3 sm:col-span-2">
              <input
                type="checkbox"
                className="size-5"
                checked={personalizzato}
                onChange={(e) => {
                  setPersonalizzato(e.target.checked);
                }}
              />
              <span>{t('confrontoPersonalizzato')}</span>
            </label>
            {personalizzato ? (
              <>
                <Campo
                  etichetta={t('confrontoDal')}
                  type="date"
                  value={confrontoDal}
                  onChange={(e) => {
                    setConfrontoDal(e.target.value);
                  }}
                />
                <Campo
                  etichetta={t('confrontoAl')}
                  type="date"
                  value={confrontoAl}
                  onChange={(e) => {
                    setConfrontoAl(e.target.value);
                  }}
                />
              </>
            ) : null}
          </fieldset>
          {!valido ? <p className="text-stato-critico">{t('periodoNonValido')}</p> : null}
          {report.error ? <AvvisoErrore errore={report.error} /> : null}
          {r ? (
            <>
              <p className="text-sm text-neutro-700">
                {t('periodi', {
                  dal: data(r.dal),
                  al: data(r.al),
                  confrontoDal: data(r.confrontoDal),
                  confrontoAl: data(r.confrontoAl),
                })}
              </p>
              {/* F-088: la tabella scorre in orizzontale anche da tastiera (focus sul contenitore). */}
              <div
                className="overflow-x-auto rounded-lg bg-white focus-visible:outline-2 focus-visible:outline-primario"
                role="region"
                aria-label={t('didascalia')}
                tabIndex={0}
              >
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <caption className="sr-only">{t('didascalia')}</caption>
                  <thead className="bg-neutro-100">
                    <tr>
                      <th scope="col" rowSpan={2} className="px-2 py-2">
                        {t('sede')}
                      </th>
                      <th scope="colgroup" colSpan={3} className="px-2 py-2">
                        {t('indice')}
                      </th>
                      <th scope="colgroup" colSpan={2} className="px-2 py-2">
                        {t('fuoriLimite')}
                      </th>
                      <th scope="colgroup" colSpan={2} className="px-2 py-2">
                        {t('ncAperte')}
                      </th>
                      <th scope="colgroup" colSpan={2} className="px-2 py-2">
                        {t('ncChiuse')}
                      </th>
                    </tr>
                    <tr>
                      {(['periodoBreve', 'confrontoBreve', 'differenza'] as const).map((k) => (
                        <th key={k} scope="col" className="px-2 py-2 font-normal">
                          {t(k)}
                        </th>
                      ))}
                      {[0, 1, 2].flatMap((n) =>
                        (['periodoBreve', 'confrontoBreve'] as const).map((k) => (
                          <th
                            key={`${String(n)}-${k}`}
                            scope="col"
                            className="px-2 py-2 font-normal"
                          >
                            {t(k)}
                          </th>
                        )),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {r.sedi.map((s) => (
                      <tr key={s.sedeId} className="border-t border-neutro-200">
                        <th scope="row" className="px-2 py-2">
                          {s.nome}
                        </th>
                        <Celle p={s.periodo} c={s.confronto} />
                      </tr>
                    ))}
                    <tr className="border-t-2 border-neutro-300 font-semibold">
                      <th scope="row" className="px-2 py-2">
                        {t('totale')}
                      </th>
                      <Celle p={r.totale.periodo} c={r.totale.confronto} />
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-4">
                <a
                  href={`/api/v1/t/${encodeURIComponent(tenantId)}/report/confronto.csv?${parametriConfronto(filtri)}`}
                  className="flex min-h-tocco items-center underline"
                  download
                >
                  {t('scaricaCsv')}
                </a>
                {esporta ? (
                  <ScaricaPdf
                    tenantId={tenantId}
                    richiesta={{ tipo: 'report_confronto', ...filtri }}
                    etichetta={t('scaricaPdf')}
                  />
                ) : null}
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
