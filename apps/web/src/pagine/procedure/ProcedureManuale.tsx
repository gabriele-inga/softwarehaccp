/**
 * F-231: procedure operative in vigore della sede (e aziendali) richiamate dalla pagina del
 * manuale HACCP (F-174). Solo con `piano` in lettura; il testo si apre dalla procedura.
 */
import { classiRigaElenco, ElencoRighe, IntestazioneScheda, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryProcedure } from '../../api/procedure.js';
import { queryContesto } from '../../api/query.js';
import { dataDi } from './comune.js';

export function ProcedureManuale({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('procedure');
  const contesto = useQuery(queryContesto(tenantId));
  const vede = (contesto.data?.permessi.piano.livello ?? 'nessuno') !== 'nessuno';
  const elenco = useQuery({
    ...queryProcedure(tenantId, { sede: sedeId, inVigore: true }),
    enabled: vede,
  });
  if (!vede || !elenco.data) return null;
  return (
    <section aria-label={t('nelManuale')} className="flex flex-col gap-3">
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <div className="p-4">
          <IntestazioneScheda titolo={t('nelManuale')} descrizione={t('nelManualeNota')} />
        </div>
        {elenco.data.procedure.length === 0 ? (
          <p className="px-4 pb-4 text-neutro-600">{t('nessunaInVigore')}</p>
        ) : (
          <ElencoRighe>
            {elenco.data.procedure.map((p) => (
              <li key={p.id}>
                <Link
                  to="/t/$tenantId/procedure/$proceduraId"
                  params={{ tenantId, proceduraId: p.id }}
                  className={classiRigaElenco}
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium">{p.inVigore?.titolo ?? p.titolo}</span>
                    {p.inVigore ? (
                      <span className="text-sm text-neutro-600">
                        {[
                          p.sedeId === null ? t('aziendale') : null,
                          t('voceManuale', {
                            numero: p.inVigore.numero,
                            data: dataDi(p.inVigore.approvataIl),
                          }),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        )}
        <div className="p-4">
          <Link
            to="/t/$tenantId/procedure"
            params={{ tenantId }}
            className="text-accento underline"
          >
            {t('apriProcedure')}
          </Link>
        </div>
      </Scheda>
    </section>
  );
}
