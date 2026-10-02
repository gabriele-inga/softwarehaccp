import type { Sede } from '@haccp/shared';
import { useTranslation } from 'react-i18next';
import { Campo } from '../../componenti/Campo.js';
import type { ErroriCampi } from '../accesso/comune.js';

export function CampiSede({
  errori,
  valori,
  disabilitati = false,
}: {
  errori: ErroriCampi;
  valori?: Sede;
  disabilitati?: boolean;
}) {
  const { t } = useTranslation('sedi');
  const campo = (
    nome: 'indirizzo' | 'comune' | 'provincia' | 'cap' | 'numeroRegistrazione' | 'telefono',
    extra: Partial<Parameters<typeof Campo>[0]> = {},
  ) => (
    <Campo
      etichetta={t(nome)}
      name={nome}
      defaultValue={valori?.[nome] ?? ''}
      disabled={disabilitati}
      errori={errori[nome]}
      {...extra}
    />
  );
  return (
    <>
      <Campo
        etichetta={t('nome')}
        aiuto={t('aiutoNome')}
        name="nome"
        required
        defaultValue={valori?.nome}
        disabled={disabilitati}
        errori={errori['nome']}
      />
      {campo('indirizzo', { autoComplete: 'street-address' })}
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        {campo('comune', { autoComplete: 'address-level2' })}
        {campo('provincia', { maxLength: 2, autoCapitalize: 'characters' })}
      </div>
      {campo('cap', { inputMode: 'numeric', maxLength: 5, autoComplete: 'postal-code' })}
      {campo('numeroRegistrazione')}
      {campo('telefono', { type: 'tel', autoComplete: 'tel' })}
      <Campo
        etichetta={t('sogliaTardiva')}
        aiuto={t('aiutoSogliaTardiva')}
        name="sogliaTardivaMinuti"
        inputMode="numeric"
        defaultValue={valori?.sogliaTardivaMinuti ?? ''}
        disabled={disabilitati}
        errori={errori['sogliaTardivaMinuti']}
      />
      <Campo
        etichetta={t('finestraCorrezione')}
        aiuto={t('aiutoFinestraCorrezione')}
        name="finestraCorrezioneMinuti"
        inputMode="numeric"
        defaultValue={valori?.finestraCorrezioneMinuti ?? ''}
        disabled={disabilitati}
        errori={errori['finestraCorrezioneMinuti']}
      />
      <Campo
        etichetta={t('giorniIspezione')}
        aiuto={t('aiutoGiorniIspezione')}
        name="giorniIspezione"
        inputMode="numeric"
        defaultValue={valori?.giorniIspezione ?? ''}
        disabled={disabilitati}
        errori={errori['giorniIspezione']}
      />
    </>
  );
}
