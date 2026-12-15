import type { CampoModello } from '@haccp/shared';
import { classi } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { valoreLeggibile } from '../compila/modulo-compila.js';

/**
 * Valori compilati con le etichette del modello; i campi fuori limite sono evidenziati. Con
 * `compatti` (elenchi) ogni coppia scorre come testo e va a capo dove serve, senza colonne.
 */
export function Valori({
  campi,
  valori,
  fuoriLimite,
  compatti = false,
}: {
  campi: readonly CampoModello[];
  valori: Record<string, unknown>;
  fuoriLimite: readonly string[];
  compatti?: boolean;
}) {
  const { t } = useTranslation('registri');
  const righe = campi
    .map((c) => ({ c, v: valoreLeggibile(c, valori[c.chiave]) }))
    .filter((r) => r.v !== null);
  return (
    <dl
      className={
        compatti ? 'flex flex-wrap gap-x-3 gap-y-1' : 'grid grid-cols-[auto_1fr] gap-x-3 gap-y-1'
      }
    >
      {righe.map(({ c, v }) => {
        const fuori = fuoriLimite.includes(c.chiave);
        const testo =
          v === null
            ? ''
            : 'chiave' in v
              ? t(v.chiave)
              : 'foto' in v
                ? t('foto', { count: v.foto })
                : 'allegati' in v
                  ? t('allegati', { count: v.allegati })
                  : 'lotto' in v
                    ? t(v.lotto.nome ? 'valoreLotto' : 'valoreLottoSenzaNome', {
                        origine: t(`origineLotto.${v.lotto.origine}`),
                        codice: v.lotto.codice,
                        nome: v.lotto.nome,
                      })
                    : v.testo;
        return (
          <div key={c.chiave} className={compatti ? 'min-w-0' : 'contents'}>
            <dt className={classi('text-neutro-600', compatti && 'inline')}>
              {c.etichetta}:{compatti ? ' ' : null}
            </dt>
            <dd
              className={classi(
                fuori ? 'font-semibold text-tono-critico' : 'font-medium',
                compatti && 'inline',
              )}
            >
              {fuori ? <span aria-hidden="true">✕ </span> : null}
              {testo}
              {fuori ? <span className="sr-only"> ({t('fuoriLimite')})</span> : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
