import type { Azienda } from '@haccp/shared';
import { useTranslation } from 'react-i18next';
import { Campo } from '../../componenti/Campo.js';
import type { ErroriCampi } from '../accesso/comune.js';

/** Campi dell'anagrafica, comuni a creazione e modifica. */
export function CampiAzienda({
  errori,
  valori,
  disabilitati = false,
}: {
  errori: ErroriCampi;
  valori?: Azienda;
  disabilitati?: boolean;
}) {
  const { t } = useTranslation('azienda');
  return (
    <>
      <Campo
        etichetta={t('ragioneSociale')}
        name="ragioneSociale"
        autoComplete="organization"
        required
        defaultValue={valori?.ragioneSociale}
        disabled={disabilitati}
        errori={errori['ragioneSociale']}
      />
      <Campo
        etichetta={t('piva')}
        name="piva"
        inputMode="numeric"
        maxLength={11}
        defaultValue={valori?.piva ?? ''}
        disabled={disabilitati}
        errori={errori['piva']}
      />
      <Campo
        etichetta={t('codiceFiscale')}
        name="codiceFiscale"
        autoCapitalize="characters"
        maxLength={16}
        defaultValue={valori?.codiceFiscale ?? ''}
        disabled={disabilitati}
        errori={errori['codiceFiscale']}
      />
      <Campo
        etichetta={t('tipologiaAttivita')}
        aiuto={t('aiutoTipologia')}
        name="tipologiaAttivita"
        defaultValue={valori?.tipologiaAttivita ?? ''}
        disabled={disabilitati}
        errori={errori['tipologiaAttivita']}
      />
    </>
  );
}
