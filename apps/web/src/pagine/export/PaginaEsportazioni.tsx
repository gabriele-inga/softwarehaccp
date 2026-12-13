import { dataLocale } from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryExport, urlEsportazione, useRichiediExport } from '../../api/export.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/esportazioni');
const TIPI = ['registri', 'nc', 'pacchetto_ispezione'] as const;
type TipoConPeriodo = (typeof TIPI)[number];

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

/**
 * F-076: le proprie esportazioni, con lo stato della preparazione e il collegamento per
 * scaricarle finché non scadono. F-079: nuova esportazione della sede corrente (registri, non
 * conformità, pacchetto per l'ispezione); il piano si esporta dalla sua pagina.
 */
export function PaginaEsportazioni() {
  const { t } = useTranslation('esportazioni');
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryExport(tenantId));
  const richiedi = useRichiediExport(tenantId);
  const completo = useRichiediExport(tenantId);
  const { sede } = useSedeCorrente(tenantId);
  const oggi = dataLocale(new Date());
  const [nuovo, setNuovo] = useState<{ tipo: TipoConPeriodo; dal: string; al: string }>({
    tipo: 'registri',
    dal: `${oggi.slice(0, 8)}01`,
    al: oggi,
  });
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('spiegazione')} />
      {scrive && sede ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            richiedi.mutate({ tipo: nuovo.tipo, sedeId: sede.id, dal: nuovo.dal, al: nuovo.al });
          }}
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-labelledby="titolo-nuova-esportazione"
        >
          <h2 id="titolo-nuova-esportazione" className="text-titolo-sezione">
            {t('nuova', { sede: sede.nome })}
          </h2>
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('cosa')}</span>
            <select
              className={classiControllo()}
              value={nuovo.tipo}
              onChange={(e) => {
                setNuovo((n) => ({ ...n, tipo: e.target.value as TipoConPeriodo }));
              }}
            >
              {TIPI.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </select>
          </label>
          {nuovo.tipo === 'pacchetto_ispezione' ? (
            <p className="text-sm text-neutro-600">{t('spiegazionePacchetto')}</p>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              etichetta={t('dal')}
              type="date"
              value={nuovo.dal}
              onChange={(e) => {
                setNuovo((n) => ({ ...n, dal: e.target.value }));
              }}
            />
            <Campo
              etichetta={t('al')}
              type="date"
              value={nuovo.al}
              onChange={(e) => {
                setNuovo((n) => ({ ...n, al: e.target.value }));
              }}
            />
          </div>
          {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
          <InviaModulo
            inCorso={richiedi.isPending}
            testo={t('prepara')}
            testoInCorso={t('richiesta')}
          />
        </form>
      ) : null}
      {scrive && contesto.data?.capacita.includes('export_completo') ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            completo.mutate({ tipo: 'completo' });
          }}
          className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-labelledby="titolo-export-completo"
        >
          <h2 id="titolo-export-completo" className="text-titolo-sezione">
            {t('completo.titolo')}
          </h2>
          <p className="text-sm text-neutro-600">{t('completo.spiegazione')}</p>
          {completo.error ? <AvvisoErrore errore={completo.error} /> : null}
          <InviaModulo
            inCorso={completo.isPending}
            testo={t('completo.prepara')}
            testoInCorso={t('richiesta')}
          />
        </form>
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.export.length === 0 ? <p className="text-neutro-600">{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.export.map((e) => (
          <li key={e.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
            <span className="font-medium">
              {t(`tipi.${e.tipo}`)}
              {e.dal && e.al ? ` · ${t('periodo', { dal: data(e.dal), al: data(e.al) })}` : ''}
            </span>
            <span className="text-sm text-neutro-600">
              {t('richiestaIl', { data: dataOra(e.creatoIl) })}
            </span>
            <span role="status" className="text-sm">
              {t(`stati.${e.stato}`)}
              {e.stato === 'completato' && e.scadeIl
                ? ` · ${t('scade', { data: dataOra(e.scadeIl) })}`
                : ''}
            </span>
            {e.url ? (
              <ApriFile
                sorgente={sorgenteUrl(t(`tipi.${e.tipo}`), () => urlEsportazione(tenantId, e.id))}
                className="min-h-tocco self-start content-center text-left font-medium text-accento underline"
              >
                {tAnteprima('apriFile')}
              </ApriFile>
            ) : null}
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
