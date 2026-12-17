import {
  LIMITI_MISURE_ETICHETTA,
  type EsitoAdattamento,
  type FormatoEtichetta,
} from '@haccp/shared';
import { Avviso } from '@haccp/ui';
import { useTranslation } from 'react-i18next';
import { Campo } from '../../componenti/Campo.js';

export interface ValoriMisure {
  larghezza: string;
  altezza: string;
  confezionePiccola: boolean;
}

const testo = (n: number) => String(n).replace('.', ',');

/**
 * F-336: misure del supporto per i modelli che si adattano. Il carattere si riduce fino al minimo
 * dell'art. 13 e, se non basta, la pagina dice quali indicazioni resterebbero fuori.
 */
export function CampiMisure({
  formato,
  valori: v,
  esito,
  vuota,
  onCambia,
}: {
  formato: FormatoEtichetta;
  valori: ValoriMisure;
  /** `null` se le misure scritte non sono valide, assente mentre arriva l'anteprima. */
  esito: EsitoAdattamento | null | undefined;
  /** Mancano i dati di questo modello: l'etichetta sarebbe bianca. */
  vuota: boolean;
  onCambia: (nuovi: Partial<ValoriMisure>) => void;
}) {
  const { t } = useTranslation('etichette');
  const L = LIMITI_MISURE_ETICHETTA;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 items-end gap-3">
        <Campo
          etichetta={t('misure.larghezza')}
          inputMode="decimal"
          value={v.larghezza}
          onChange={(e) => {
            onCambia({ larghezza: e.target.value });
          }}
        />
        <Campo
          etichetta={t('misure.altezza')}
          inputMode="decimal"
          value={v.altezza}
          onChange={(e) => {
            onCambia({ altezza: e.target.value });
          }}
        />
      </div>
      <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
        <input
          type="checkbox"
          checked={v.confezionePiccola}
          onChange={(e) => {
            onCambia({ confezionePiccola: e.target.checked });
          }}
        />
        {t('misure.confezionePiccola')}
      </label>
      {formato === 'su_misura' ? null : (
        <p className="text-sm text-neutro-600">{t('misure.soloUnaParte')}</p>
      )}
      <div role="status">
        {esito === null ? (
          <p className="text-sm font-medium text-tono-critico">
            {t('misure.nonValide', {
              min: L.minMm,
              l: L.larghezzaMaxMm,
              a: L.altezzaMaxMm,
            })}
          </p>
        ) : !esito ? null : vuota ? (
          <Avviso tono="attenzione">
            <p>{t('misure.vuota')}</p>
          </Avviso>
        ) : esito.entra ? (
          <p className="text-sm text-neutro-600">
            {t('misure.carattere', { pt: testo(esito.adattamento.pt) })}
            {esito.adattamento.nutrizioneInRiga ? ` ${t('misure.inRiga')}` : null}
          </p>
        ) : (
          <Avviso tono="critico">
            <p>
              {t('misure.nonEntra', {
                pt: testo(esito.ptMinimo),
                blocchi: esito.blocchi.map((b) => t(`impaginazione.nomi.${b}`)).join(', '),
              })}
            </p>
          </Avviso>
        )}
      </div>
    </div>
  );
}
