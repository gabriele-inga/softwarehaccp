import { ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDdt } from '../../api/lotti.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Miniatura } from '../compila/CampoFoto.js';

const rotta = getRouteApi('/t/$tenantId/ddt');
const data = (iso: string) => iso.split('-').reverse().join('/');

/** F-140: archivio dei DDT della sede corrente, con ricerca per numero, fornitore e data. */
export function PaginaDdt() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const [filtri, setFiltri] = useState<Record<string, string | undefined>>({});
  const elenco = useQuery({
    ...queryDdt(tenantId, sede?.id ?? '', filtri),
    enabled: sede !== undefined,
  });
  const imposta = (k: string, v: string) => {
    setFiltri((f) => ({ ...f, [k]: v.trim() || undefined }));
  };
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('ddt.titolo')} sottotitolo={sede?.nome} />
      <fieldset className="grid gap-3 rounded-lg bg-superficie shadow-scheda p-4 sm:grid-cols-3">
        <legend className="sr-only">{t('ddt.filtri')}</legend>
        <Campo
          etichetta={t('ddt.cercaNumero')}
          type="search"
          onBlur={(e) => {
            imposta('numero', e.target.value);
          }}
        />
        <Campo
          etichetta={t('ddt.dal')}
          type="date"
          onChange={(e) => {
            imposta('dal', e.target.value);
          }}
        />
        <Campo
          etichetta={t('ddt.al')}
          type="date"
          onChange={(e) => {
            imposta('al', e.target.value);
          }}
        />
      </fieldset>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.ddt.length === 0 ? <p className="text-neutro-600">{t('ddt.nessuno')}</p> : null}
      <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden">
        {elenco.data?.ddt.map((d) => (
          <li key={d.id} className="flex flex-col gap-2 px-4 py-3">
            <span className="font-medium">
              {t('ddt.voce', { numero: d.numero, data: data(d.data) })}
            </span>
            {d.fornitore ? <span className="text-sm text-neutro-600">{d.fornitore}</span> : null}
            <ul className="flex flex-wrap gap-2">
              {d.pagine.map((p, i) => (
                <li key={p}>
                  <Miniatura
                    tenantId={tenantId}
                    fileId={p}
                    etichetta={t('ddt.pagina', { n: i + 1, numero: d.numero })}
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
