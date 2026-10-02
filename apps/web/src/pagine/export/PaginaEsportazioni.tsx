import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryExport, useRichiediExport } from '../../api/export.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/esportazioni');

const data = (iso: string) => iso.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

/**
 * F-076: le proprie esportazioni in PDF, con lo stato della preparazione e il collegamento per
 * scaricarle finché non scadono. I PDF dei registri e del piano si richiedono dalle loro pagine.
 */
export function PaginaEsportazioni() {
  const { t } = useTranslation('esportazioni');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery(queryExport(tenantId));
  const richiedi = useRichiediExport(tenantId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {scrive ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            richiedi.mutate({ tipo: 'prova' });
          }}
          className="flex flex-col gap-2"
        >
          {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
          <InviaModulo
            inCorso={richiedi.isPending}
            testo={t('prova')}
            testoInCorso={t('richiesta')}
          />
        </form>
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.export.length === 0 ? <p>{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.export.map((e) => (
          <li key={e.id} className="flex flex-col gap-1 rounded-lg bg-white p-4">
            <span className="font-medium">
              {t(`tipi.${e.tipo}`)}
              {e.dal && e.al ? ` · ${t('periodo', { dal: data(e.dal), al: data(e.al) })}` : ''}
            </span>
            <span className="text-sm text-neutro-700">
              {t('richiestaIl', { data: dataOra(e.creatoIl) })}
            </span>
            <span role="status" className="text-sm">
              {t(`stati.${e.stato}`)}
              {e.stato === 'completato' && e.scadeIl
                ? ` · ${t('scade', { data: dataOra(e.scadeIl) })}`
                : ''}
            </span>
            {e.url ? (
              <a href={e.url} className="min-h-tocco content-center underline">
                {t('scarica')}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
