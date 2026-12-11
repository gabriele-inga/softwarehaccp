import { ElencoRighe } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryStrumenti } from '../../api/strumenti.js';
import { BadgeStatoStrumento } from './comune.js';

/** F-221: strumenti di misura collegati, nella scheda dell'attrezzatura. */
export function StrumentiAttrezzatura({
  tenantId,
  sedeId,
  attrezzaturaId,
}: {
  tenantId: string;
  sedeId: string;
  attrezzaturaId: string;
}) {
  const { t } = useTranslation('strumenti');
  const elenco = useQuery(queryStrumenti(tenantId, sedeId, attrezzaturaId));
  const strumenti = elenco.data?.strumenti ?? [];
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
      <h2 className="text-titolo-sezione">{t('collegati')}</h2>
      {elenco.isSuccess && strumenti.length === 0 ? (
        <p className="text-neutro-600">{t('nessunCollegato')}</p>
      ) : null}
      <ElencoRighe className="-mx-4 border-y border-bordo empty:hidden">
        {strumenti.map((s) => (
          <li key={s.id} className="flex flex-col gap-1 px-4 py-2">
            <Link
              to="/t/$tenantId/strumenti/$sedeId/$strumentoId"
              params={{ tenantId, sedeId, strumentoId: s.id }}
              className="min-h-tocco content-center font-medium text-accento hover:underline"
            >
              {s.nome}
            </Link>
            {s.attivo ? <BadgeStatoStrumento stato={s.stato} /> : null}
          </li>
        ))}
      </ElencoRighe>
      <Link
        to="/t/$tenantId/impostazioni/strumenti"
        params={{ tenantId }}
        className="min-h-tocco content-center font-medium text-accento hover:underline"
      >
        {t('gestisci')}
      </Link>
    </section>
  );
}
