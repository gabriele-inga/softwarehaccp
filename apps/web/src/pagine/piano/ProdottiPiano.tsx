import { Avviso } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryProdottiPiano } from '../../api/prodotti-piano.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';

/**
 * F-330: descrizione dei prodotti finiti nel piano (schede di F-322). Le versioni approvate
 * mostrano le schede congelate all'approvazione; le altre quelle attuali delle ricette.
 */
export function ProdottiPiano({ tenantId, versioneId }: { tenantId: string; versioneId: string }) {
  const { t } = useTranslation('prodottiPiano');
  const q = useQuery(queryProdottiPiano(tenantId, versioneId));
  const d = q.data;
  const prodotti = d?.prodotti ?? [];
  const daCompilare = prodotti.filter((p) => p.aggiornatoIl === null).length;
  const incompleti = prodotti.filter((p) => !p.completo).length;
  return (
    <section
      aria-labelledby="prodotti-piano"
      className="flex flex-col gap-2 rounded-lg bg-superficie shadow-scheda p-4"
    >
      <h2 id="prodotti-piano" className="text-titolo-sezione">
        {t('titolo')}
      </h2>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {d ? (
        <p className="text-sm text-neutro-600">{t(d.congelati ? 'congelati' : 'attuali')}</p>
      ) : null}
      {d && d.prodotti === null ? <p>{t('assenti')}</p> : null}
      {d?.prodotti?.length === 0 ? <Avviso tono="attenzione">{t('nessuno')}</Avviso> : null}
      {daCompilare > 0 ? (
        <Avviso tono="attenzione">{t('daCompilare', { count: daCompilare })}</Avviso>
      ) : null}
      {incompleti > 0 ? (
        <Avviso tono="attenzione">{t('allergeniIncompleti', { count: incompleti })}</Avviso>
      ) : null}
      {prodotti.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {prodotti.map((p) => (
            <li key={p.nome} className="flex flex-col gap-0.5 border-t border-bordo pt-2">
              <span className="font-medium">{p.nome}</span>
              <span className="text-sm">
                {t('allergeni', {
                  elenco:
                    p.contiene.length > 0
                      ? p.contiene.join(', ')
                      : t(p.completo ? 'nessunAllergene' : 'allergeniDaCompletare'),
                })}
              </span>
              <span className="text-sm">
                {t('usoPrevisto', { testo: p.campi.usoPrevisto ?? t('daCompletare') })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <Link
        to="/t/$tenantId/impostazioni/ricette"
        params={{ tenantId }}
        className="flex min-h-tocco items-center self-start font-medium text-accento underline"
      >
        {t('apriRicette')}
      </Link>
    </section>
  );
}
