import { numeroOppureNull } from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import type { testiSpedizioni } from '../../i18n/it/spedizioni.js';

type CodiceErrore = keyof (typeof testiSpedizioni)['spedizioni']['errori'];

/** Quantità all'italiana (F-400): `null` se vuota, `NaN` se non valida o negativa. */
export const numero = (v: string) => numeroOppureNull(v, { negativi: false });

/** F-205: messaggio specifico per gli errori delle spedizioni, altrimenti quello comune. */
export function ErroreSpedizione({ errore }: { errore: unknown }) {
  const { t, i18n } = useTranslation('spedizioni');
  const chiave = errore instanceof ErroreApi ? `errori.${errore.codice}` : null;
  if (chiave && i18n.exists(`spedizioni:${chiave}`))
    return (
      <Avviso tono="critico" role="alert">
        <p>{t(chiave as `errori.${CodiceErrore}`)}</p>
      </Avviso>
    );
  return <AvvisoErrore errore={errore} />;
}
