import { classi, classiRigaElenco } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { CirclePlay } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../api/query.js';
import { giriPerArea } from './giri.js';
import type { IdGiro } from './stato.js';

/**
 * F-277: i giri guidati da rifare quando si vuole, come righe di un elenco, nella pagina Menu
 * (Impostazioni) e nella guida. Solo quelli con almeno una pagina che chi guarda può aprire.
 */
export function RigheGiri({
  tenantId,
  onScegli,
}: {
  tenantId: string;
  onScegli: (giro: IdGiro) => void;
}) {
  const { t } = useTranslation('giro');
  const contesto = useQuery(queryContesto(tenantId)).data;
  return (['iniziale', ...giriPerArea(contesto)] as const).map((giro) => (
    <li key={giro}>
      <button
        type="button"
        className={classi(classiRigaElenco, 'font-medium md:min-h-11')}
        onClick={() => {
          onScegli(giro);
        }}
      >
        {giro === 'iniziale' ? t('rifai') : t(`giri.${giro}`)}
        <CirclePlay aria-hidden="true" className="size-5 shrink-0 text-accento" />
      </button>
    </li>
  ));
}
