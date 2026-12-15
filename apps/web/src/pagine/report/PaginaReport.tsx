import { dataLocale, type ValoriPeriodo } from '@haccp/shared';
import { CampoTesto, classiTabella, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileDown, FileText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { parametriConfronto, queryConfronto } from '../../api/report.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import type { Azione } from '../../componenti/elenco/azioni.js';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { useEsportaPdf } from '../../componenti/elenco/useEsportaPdf.js';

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

/** Un giorno del periodo nella barra strumenti. */
function Giorno({
  etichetta,
  valore,
  onCambia,
}: {
  etichetta: string;
  valore: string;
  onCambia: (giorno: string) => void;
}) {
  return (
    <FiltroBarra etichetta={etichetta}>
      <CampoTesto
        type="date"
        className="md:w-36"
        value={valore}
        onChange={(e) => {
          onCambia(e.target.value);
        }}
      />
    </FiltroBarra>
  );
}

/**
 * F-099: confronto tra sedi e periodi (funzione Pro), con CSV e PDF. F-270: periodi ed
 * esportazioni nella barra strumenti, tabella a tutta larghezza.
 */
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
  const pdf = useEsportaPdf(tenantId);
  const azioni: Azione[] = r
    ? [
        {
          id: 'csv',
          Icona: FileDown,
          etichetta: t('scaricaCsv'),
          spiegazione: t('spiegazioneCsv'),
          file: sorgenteUrl(
            tAnteprima('nomi.confrontoSedi'),
            `/api/v1/t/${encodeURIComponent(tenantId)}/report/confronto.csv?${parametriConfronto(filtri)}`,
          ),
        },
        ...(esporta
          ? [
              {
                id: 'pdf',
                Icona: FileText,
                etichetta: t('scaricaPdf'),
                spiegazione: t('spiegazionePdf'),
                disattivata: pdf.inCorso,
                onScegli: () => {
                  pdf.chiedi({ tipo: 'report_confronto', ...filtri }, t('titolo'));
                },
              },
            ]
          : []),
      ]
    : [];
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          incluso ? (
            <span role="status" className="tabular-nums">
              {r
                ? t('periodi', {
                    dal: data(r.dal),
                    al: data(r.al),
                    confrontoDal: data(r.confrontoDal),
                    confrontoAl: data(r.confrontoAl),
                  })
                : null}
            </span>
          ) : undefined
        }
      />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {incluso ? (
        <>
          <BarraStrumenti
            filtri={
              <>
                <Giorno etichetta={t('dal')} valore={dal} onCambia={setDal} />
                <Giorno etichetta={t('al')} valore={al} onCambia={setAl} />
              </>
            }
            altriFiltri={
              <>
                <FiltroCasella
                  etichetta={t('confrontoPersonalizzato')}
                  attivo={personalizzato}
                  onCambia={setPersonalizzato}
                />
                {personalizzato ? (
                  <>
                    <Giorno
                      etichetta={t('confrontoDal')}
                      valore={confrontoDal}
                      onCambia={setConfrontoDal}
                    />
                    <Giorno
                      etichetta={t('confrontoAl')}
                      valore={confrontoAl}
                      onCambia={setConfrontoAl}
                    />
                  </>
                ) : null}
              </>
            }
            filtriAttivi={personalizzato ? 1 : 0}
            azioni={[azioni]}
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
          />
          {pdf.esito}
          {report.isLoading ? <AttesaElenco /> : null}
          {!valido ? <p className="text-tono-critico">{t('periodoNonValido')}</p> : null}
          {report.error ? <AvvisoErrore errore={report.error} /> : null}
          {r ? (
            <>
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
            </>
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
