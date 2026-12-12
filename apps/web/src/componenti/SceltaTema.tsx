import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { PREFERENZE_TEMA, scegliTema, usePreferenzaTema, type PreferenzaTema } from '../tema.js';

const ICONE: Record<PreferenzaTema, LucideIcon> = { sistema: Monitor, chiaro: Sun, scuro: Moon };

/** F-247: scelta del tema (automatico, chiaro, scuro) per questo dispositivo. */
export function SceltaTema() {
  const { t } = useTranslation('tema');
  const preferenza = usePreferenzaTema();
  const id = useId();

  return (
    <section aria-labelledby={`${id}-titolo`} className="flex flex-col gap-2">
      <h2 id={`${id}-titolo`} className="text-titolo-sezione">
        {t('titolo')}
      </h2>
      <fieldset className="flex flex-col gap-1" aria-describedby={`${id}-spiegazione`}>
        <legend className="sr-only">{t('scelta')}</legend>
        <p id={`${id}-spiegazione`} className="text-sm text-neutro-600">
          {t('spiegazione')}
        </p>
        {PREFERENZE_TEMA.map((p) => {
          const Icona = ICONE[p];
          return (
            <label key={p} className="flex min-h-tocco items-center gap-3 md:min-h-controllo">
              <input
                type="radio"
                name={`${id}-tema`}
                value={p}
                className="size-5"
                checked={preferenza === p}
                onChange={() => scegliTema(p)}
              />
              <Icona aria-hidden="true" className="size-5 text-neutro-600" />
              <span className="flex flex-col">
                <span>{t(p)}</span>
                {p === 'sistema' ? (
                  <span className="text-sm text-neutro-600">{t('sistemaDescrizione')}</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </fieldset>
    </section>
  );
}
