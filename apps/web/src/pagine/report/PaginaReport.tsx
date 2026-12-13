import { dataLocale, type ValoriPeriodo } from '@haccp/shared';
import { classiTabella, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { parametriConfronto, queryConfronto } from '../../api/report.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Campo } from '../../componenti/Campo.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';

const rotta = getRouteApi('/t/$tenantId/report');
// Tabella larga (10 colonne): celle più strette di `classiTabella.cella`.
const cella = 'px-3 py-2.5';
const cellaIntestazione = 'border-b border-bordo px-3 py-2.5';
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
      <td className={cella}>{indice(p)}</td>
      <td className={cella}>{indice(c)}</td>
      <td className={cella}>{differenza(p.indice, c.indice, ' pp')}</td>
      <td className={cella}>{p.fuoriLimite}</td>
      <td className={cella}>{c.fuoriLimite}</td>
      <td className={cella}>{p.ncAperte}</td>
      <td className={cella}>{c.ncAperte}</td>
      <td className={cella}>{p.ncChiuse}</td>
      <td className={cella}>{c.ncChiuse}</td>
    </>
  );
}

/** F-099: confronto tra sedi e periodi (funzione Pro), con CSV e PDF. */
export function PaginaReport() {
  const { t } = useTranslation('report');
  const { t: tAnteprima } = useTranslation('anteprima');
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
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={incluso ? t('spiegazione') : undefined}
      />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {incluso ? (
        <>
          <fieldset className="grid gap-3 rounded-lg bg-superficie p-4 shadow-scheda sm:grid-cols-2">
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
          {!valido ? <p className="text-tono-critico">{t('periodoNonValido')}</p> : null}
          {report.error ? <AvvisoErrore errore={report.error} /> : null}
          {r ? (
            <>
              <p className="text-sm text-neutro-600">
                {t('periodi', {
                  dal: data(r.dal),
                  al: data(r.al),
                  confrontoDal: data(r.confrontoDal),
                  confrontoAl: data(r.confrontoAl),
                })}
              </p>
              {/* F-088: la tabella scorre in orizzontale anche da tastiera (focus sul contenitore). */}
              <div
                className="overflow-x-auto rounded-lg bg-superficie shadow-scheda focus-visible:outline-2 focus-visible:outline-accento"
                role="region"
                aria-label={t('didascalia')}
                tabIndex={0}
              >
                <table className={`${classiTabella.tabella} min-w-[44rem]`}>
                  <caption className="sr-only">{t('didascalia')}</caption>
                  <thead className={classiTabella.intestazione}>
                    <tr>
                      <th scope="col" rowSpan={2} className={cellaIntestazione}>
                        {t('sede')}
                      </th>
                      <th scope="colgroup" colSpan={3} className={cellaIntestazione}>
                        {t('indice')}
                      </th>
                      <th scope="colgroup" colSpan={2} className={cellaIntestazione}>
                        {t('fuoriLimite')}
                      </th>
                      <th scope="colgroup" colSpan={2} className={cellaIntestazione}>
                        {t('ncAperte')}
                      </th>
                      <th scope="colgroup" colSpan={2} className={cellaIntestazione}>
                        {t('ncChiuse')}
                      </th>
                    </tr>
                    <tr>
                      {(['periodoBreve', 'confrontoBreve', 'differenza'] as const).map((k) => (
                        <th key={k} scope="col" className={`${cellaIntestazione} font-normal`}>
                          {t(k)}
                        </th>
                      ))}
                      {[0, 1, 2].flatMap((n) =>
                        (['periodoBreve', 'confrontoBreve'] as const).map((k) => (
                          <th
                            key={`${String(n)}-${k}`}
                            scope="col"
                            className={`${cellaIntestazione} font-normal`}
                          >
                            {t(k)}
                          </th>
                        )),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {r.sedi.map((s) => (
                      <tr key={s.sedeId} className={classiTabella.riga}>
                        <th scope="row" className={`${cella} font-medium`}>
                          {s.nome}
                        </th>
                        <Celle p={s.periodo} c={s.confronto} />
                      </tr>
                    ))}
                    <tr className="border-t-2 border-bordo-controllo bg-superficie-tenue font-semibold">
                      <th scope="row" className={`${cella} font-medium`}>
                        {t('totale')}
                      </th>
                      <Celle p={r.totale.periodo} c={r.totale.confronto} />
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-4">
                <ApriFile
                  sorgente={sorgenteUrl(
                    tAnteprima('nomi.confrontoSedi'),
                    `/api/v1/t/${encodeURIComponent(tenantId)}/report/confronto.csv?${parametriConfronto(filtri)}`,
                  )}
                  className="flex min-h-tocco items-center text-left font-medium text-accento underline"
                >
                  {t('scaricaCsv')}
                </ApriFile>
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
    </ContenitorePagina>
  );
}
