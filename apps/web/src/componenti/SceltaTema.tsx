import { useTranslation } from 'react-i18next';
import {
  PREFERENZE_TEMA,
  salvaPreferenzaTema,
  usePreferenzaTema,
  useSistemaScuro,
  type PreferenzaTema,
} from '../tema.js';

/** F-247: scelta del tema (chiaro, scuro, come il sistema) nel profilo; vale su questo dispositivo. */
export function SceltaTema() {
  const { t } = useTranslation('tema');
  const preferenza = usePreferenzaTema();
  const scuroDiSistema = useSistemaScuro();
  const etichetta: Record<PreferenzaTema, string> = {
    chiaro: t('chiaro'),
    scuro: t('scuro'),
    sistema: t('sistema'),
  };
  return (
    <fieldset className="flex flex-col gap-1" data-testid="scelta-tema">
      <legend className="mb-1 text-titolo-sezione">{t('titolo')}</legend>
      <p className="mb-1 text-sm text-neutro-600">{t('spiegazione')}</p>
      {PREFERENZE_TEMA.map((p) => (
        <label key={p} className="flex min-h-tocco items-center gap-3">
          <input
            type="radio"
            name="tema"
            value={p}
            className="size-5"
            checked={preferenza === p}
            onChange={() => {
              salvaPreferenzaTema(p);
            }}
          />
          <span className="flex flex-col">
            <span>{etichetta[p]}</span>
            {p === 'sistema' ? (
              <span className="text-sm text-neutro-600">
                {t('sistemaDettaglio', {
                  attuale: scuroDiSistema ? t('attualeScuro') : t('attualeChiaro'),
                })}
              </span>
            ) : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
