import type { ProdottoPulizia } from '@haccp/shared';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { LinkAllegato } from '../compila/CampoAllegato.js';

/** Dosaggio, tempo di contatto e risciacquo, dove indicati: una riga di testo. */
export function testoProdotto(t: TFunction<'prodottiPulizia'>, prodotto: ProdottoPulizia): string {
  return [
    prodotto.dosaggio ? t('dettaglio.dosaggio', { valore: prodotto.dosaggio }) : null,
    prodotto.tempoContattoMinuti === null
      ? null
      : t('dettaglio.tempo', { count: prodotto.tempoContattoMinuti }),
    prodotto.risciacquo === null
      ? null
      : prodotto.risciacquo
        ? t('dettaglio.risciacquoSi')
        : t('dettaglio.risciacquoNo'),
  ]
    .filter((x) => x !== null)
    .join(' · ');
}

/** F-225: dosaggio, tempo di contatto, risciacquo e scheda di un prodotto (dove indicati). */
export function DettaglioProdotto({
  tenantId,
  prodotto,
  senzaScheda = false,
}: {
  tenantId: string;
  prodotto: ProdottoPulizia;
  /** Dentro un'etichetta (es. una casella da spuntare) il link alla scheda non va messo. */
  senzaScheda?: boolean;
}) {
  const { t } = useTranslation('prodottiPulizia');
  const testo = testoProdotto(t, prodotto);
  return (
    <>
      {testo ? <span className="text-sm">{testo}</span> : null}
      {prodotto.schedaFileId && !senzaScheda ? (
        <LinkAllegato tenantId={tenantId} fileId={prodotto.schedaFileId} testo={t('apriScheda')} />
      ) : null}
    </>
  );
}
