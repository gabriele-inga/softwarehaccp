import type { Sede } from '@haccp/shared';
import { useTranslation } from 'react-i18next';
import { Campo } from '../../componenti/Campo.js';
import type { ErroriCampi } from '../accesso/comune.js';

/**
 * Campi della sede: una colonna nel pannello, due dove c'è posto (la scheda della sede). Le regole
 * delle registrazioni stanno in un gruppo a parte.
 */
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
    <div className="@container flex flex-col gap-5">
      <div className="grid gap-4 @xl:grid-cols-2">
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
        {campo('comune', { autoComplete: 'address-level2' })}
        {campo('provincia', { maxLength: 2, autoCapitalize: 'characters' })}
        {campo('cap', { inputMode: 'numeric', maxLength: 5, autoComplete: 'postal-code' })}
        {campo('numeroRegistrazione')}
        {campo('telefono', { type: 'tel', autoComplete: 'tel' })}
      </div>
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-titolo-scheda">{t('regole')}</legend>
        <div className="grid items-start gap-4 @xl:grid-cols-2">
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
        </div>
      </fieldset>
    </div>
  );
}
