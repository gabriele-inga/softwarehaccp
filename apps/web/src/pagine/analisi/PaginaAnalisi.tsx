import {
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryVociAnalisi, useNuovaVoceAnalisi } from '../../api/analisi.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { dataIt } from '../documenti/comune.js';
import { BadgeStatoVoce } from './comune.js';
import { ModuloVoceAnalisi } from './ModuloVoceAnalisi.js';

const rotta = getRouteApi('/t/$tenantId/analisi');

function NuovaVoce({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('analisi');
  const crea = useNuovaVoceAnalisi(tenantId, sedeId);
  return (
    <ModuloVoceAnalisi
      tenantId={tenantId}
      sedeId={sedeId}
      inCorso={crea.isPending}
      errore={crea.error}
      testo={t('aggiungi')}
      etichetta={t('nuova')}
      onSalva={(dati, azzera) => {
        crea.mutate(dati, { onSuccess: azzera });
      }}
    />
  );
}

/** F-222: piano di campionamento della sede corrente, con lo stato di ogni voce. */
export function PaginaAnalisi() {
  const { t } = useTranslation('analisi');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryVociAnalisi(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const configura = ['scrittura', 'gestione'].includes(contesto.data?.permessi.piano.livello ?? '');
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : t('sottotitolo')} />
      <p className="text-sm text-neutro-600">{t('nota')}</p>
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && elenco.data.voci.length === 0 ? (
        <p className="text-neutro-600">{t('nessuna')}</p>
      ) : null}
      {elenco.data && elenco.data.voci.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.data.voci.map((v) => (
              <li key={v.id}>
                <Link
                  to="/t/$tenantId/analisi/$sedeId/$voceId"
                  params={{ tenantId, sedeId: v.sedeId, voceId: v.id }}
                  className={classiRigaElenco}
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium break-words">{v.nome}</span>
                    <span className="text-sm break-words text-neutro-600">
                      {[
                        t(`matrici.${v.matrice}`),
                        v.oggetto,
                        v.prossimoIl ? t('prossimoIl', { data: dataIt(v.prossimoIl) }) : null,
                        v.attiva ? null : t('disattivata'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {v.attiva ? <BadgeStatoVoce stato={v.stato} /> : null}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
      {configura && sede ? (
        <section
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-label={t('nuova')}
        >
          <h2 className="text-titolo-sezione">{t('nuova')}</h2>
          <NuovaVoce tenantId={tenantId} sedeId={sede.id} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
