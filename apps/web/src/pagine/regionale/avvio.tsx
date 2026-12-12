import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { queryProfiloRegionale } from '../../api/regionale.js';
import { SceltaRegione } from './comune.js';

/** F-230: scelta della Regione nel primo passo dell'avvio (si cambia anche dopo, da «Altro»). */
export function RegioneAvvio({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('regionale');
  const profilo = useQuery(queryProfiloRegionale(tenantId));
  if (!profilo.data) return null;
  return (
    <section className="flex flex-col gap-2">
      <p>{t('avvioRegione')}</p>
      <SceltaRegione
        key={profilo.data.regione}
        tenantId={tenantId}
        attuale={profilo.data.regione}
      />
    </section>
  );
}
