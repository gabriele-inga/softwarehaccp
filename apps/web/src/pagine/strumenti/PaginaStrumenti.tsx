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
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryStrumenti, useNuovoStrumento } from '../../api/strumenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { dataIt } from '../documenti/comune.js';
import { BadgeStatoStrumento } from './comune.js';
import { ModuloStrumento } from './ModuloStrumento.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/strumenti');

function NuovoStrumento({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('strumenti');
  const crea = useNuovoStrumento(tenantId, sedeId);
  return (
    <ModuloStrumento
      tenantId={tenantId}
      sedeId={sedeId}
      inCorso={crea.isPending}
      errore={crea.error}
      testo={t('aggiungi')}
      etichetta={t('nuovo')}
      onSalva={(dati, azzera) => {
        crea.mutate(dati, { onSuccess: azzera });
      }}
    />
  );
}

/** F-221: strumenti di misura della sede corrente, con stato della verifica. */
export function PaginaStrumenti() {
  const { t } = useTranslation('strumenti');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryStrumenti(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const permessi = contesto.data?.permessi;
  const gestione =
    permessi?.config_registri.livello === 'gestione' ||
    permessi?.manutenzioni.livello === 'gestione';
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : t('sottotitolo')} />
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && elenco.data.strumenti.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      {elenco.data && elenco.data.strumenti.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.data.strumenti.map((s) => (
              <li key={s.id}>
                <Link
                  to="/t/$tenantId/strumenti/$sedeId/$strumentoId"
                  params={{ tenantId, sedeId: s.sedeId, strumentoId: s.id }}
                  className={classiRigaElenco}
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium">{s.nome}</span>
                    <span className="text-sm text-neutro-600">
                      {[
                        t(`tipi.${s.tipo}`),
                        s.attrezzatura,
                        s.prossimaVerificaIl
                          ? t('prossimaIl', { data: dataIt(s.prossimaVerificaIl) })
                          : null,
                        s.attivo ? null : t('disattivato'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {s.attivo ? <BadgeStatoStrumento stato={s.stato} /> : null}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
      {gestione && sede ? (
        <section
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-label={t('nuovo')}
        >
          <h2 className="text-titolo-sezione">{t('nuovo')}</h2>
          <NuovoStrumento tenantId={tenantId} sedeId={sede.id} />
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
