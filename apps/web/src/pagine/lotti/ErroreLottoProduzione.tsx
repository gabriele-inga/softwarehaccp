import { Avviso } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import type { testiLottiProduzione } from '../../i18n/it/lotti-produzione.js';

type CodiceErrore = keyof (typeof testiLottiProduzione)['lottiProduzione']['errori'];

/** F-204: messaggio specifico per gli errori dei lotti di produzione, altrimenti quello comune. */
export function ErroreLottoProduzione({ errore }: { errore: unknown }) {
  const { t, i18n } = useTranslation('lottiProduzione');
  const chiave = errore instanceof ErroreApi ? `errori.${errore.codice}` : null;
  if (chiave && i18n.exists(`lottiProduzione:${chiave}`))
    return (
      <Avviso tono="critico" role="alert">
        <p>{t(chiave as `errori.${CodiceErrore}`)}</p>
      </Avviso>
    );
  return <AvvisoErrore errore={errore} />;
}
