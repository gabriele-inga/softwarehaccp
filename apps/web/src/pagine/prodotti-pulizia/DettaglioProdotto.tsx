import type { ProdottoPulizia } from '@haccp/shared';
import { useTranslation } from 'react-i18next';
import { LinkAllegato } from '../compila/CampoAllegato.js';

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
  const parti: string[] = [
    prodotto.dosaggio ? t('dettaglio.dosaggio', { valore: prodotto.dosaggio }) : null,
    prodotto.tempoContattoMinuti === null
      ? null
      : t('dettaglio.tempo', { count: prodotto.tempoContattoMinuti }),
    prodotto.risciacquo === null
      ? null
      : prodotto.risciacquo
        ? t('dettaglio.risciacquoSi')
        : t('dettaglio.risciacquoNo'),
  ].filter((x) => x !== null);
  return (
    <>
      {parti.length > 0 ? <span className="text-sm">{parti.join(' · ')}</span> : null}
      {prodotto.schedaFileId && !senzaScheda ? (
        <LinkAllegato tenantId={tenantId} fileId={prodotto.schedaFileId} testo={t('apriScheda')} />
      ) : null}
    </>
  );
}
