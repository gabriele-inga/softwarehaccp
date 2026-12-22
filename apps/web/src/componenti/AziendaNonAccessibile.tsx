import { ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../api/errori.js';

/**
 * F-402 (B-26): l'indirizzo è di un'azienda che non esiste o di cui non si fa parte. Il server
 * risponde «non trovato» al contesto (nessun dato esposto); al posto di una pagina vuota si
 * spiega cosa succede e si torna alla propria azienda.
 */
export function aziendaNonAccessibile(errore: unknown): boolean {
  return errore instanceof ErroreApi && [400, 403, 404].includes(errore.stato);
}

export function AziendaNonAccessibile() {
  const { t } = useTranslation('nonTrovata');
  return (
    <ContenitorePagina larghezza="stretta">
      <Scheda className="items-start gap-4 md:p-6">
        <IntestazionePagina titolo={t('aziendaTitolo')} />
        <p className="text-neutro-600">{t('aziendaTesto')}</p>
        <Pulsante asChild variante="secondario">
          <Link to="/">{t('aziendaTorna')}</Link>
        </Pulsante>
      </Scheda>
    </ContenitorePagina>
  );
}
