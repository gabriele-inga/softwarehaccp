import { ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { blocchiRaggiungibili, caricaArea, ErroreCaricamentoArea } from '../aree/indice.js';
import { ricaricaApp } from './ricarica-app.js';

function iscriviRete(avvisa: () => void): () => void {
  window.addEventListener('online', avvisa);
  window.addEventListener('offline', avvisa);
  return () => {
    window.removeEventListener('online', avvisa);
    window.removeEventListener('offline', avvisa);
  };
}

/**
 * F-267: la pagina non si è aperta (`router.tsx`, `defaultErrorComponent`). Sta al posto della
 * pagina, dentro la shell, così non resta mai lo schermo bianco.
 *
 * - Blocco dell'area non chiesto perché manca la rete: lo si dice, con «Riprova»; tornata la
 *   rete si riprova da soli.
 * - Blocco non arrivato con la rete: può essere uscita una versione nuova (il file di quella
 *   aperta non c'è più), quindi anche «Ricarica l'app». Il browser ricorda il download fallito
 *   di un modulo finché la pagina non viene ricaricata: se anche il nuovo tentativo fallisce,
 *   «Riprova» ricarica l'app (si resta sullo stesso indirizzo).
 * - Qualsiasi altro errore della pagina: messaggio generico con gli stessi due pulsanti.
 */
export function ErrorePagina({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation('paginaInArrivo');
  const router = useRouter();
  const inRete = useSyncExternalStore(
    iscriviRete,
    () => navigator.onLine,
    () => true,
  );
  const [inCorso, setInCorso] = useState(false);
  const montato = useRef(true);
  useEffect(() => {
    montato.current = true;
    return () => {
      montato.current = false;
    };
  }, []);

  const bloccoMancante = error instanceof ErroreCaricamentoArea;
  const senzaRete = bloccoMancante && !inRete;

  const riprova = useCallback(async () => {
    setInCorso(true);
    try {
      if (error instanceof ErroreCaricamentoArea) {
        const arrivato = await caricaArea(error.area).then(
          () => true,
          () => false,
        );
        if (!arrivato) {
          // Ancora senza rete: si resta qui. Con la rete il blocco non arriverà più in questa
          // pagina (il browser ricorda il fallimento): si riparte dall'app ricaricata.
          if (blocchiRaggiungibili()) ricaricaApp();
          return;
        }
      }
      // Ricaricare la rotta fa prendere la pagina al router; poi si esce dalla schermata d'errore.
      await router.invalidate();
      reset();
    } finally {
      if (montato.current) setInCorso(false);
    }
  }, [error, router, reset]);

  useEffect(() => {
    if (!bloccoMancante) return;
    const suRete = () => void riprova();
    window.addEventListener('online', suRete);
    return () => window.removeEventListener('online', suRete);
  }, [bloccoMancante, riprova]);

  const testo = senzaRete ? 'senzaRete' : bloccoMancante ? 'nonArrivata' : 'imprevisto';

  return (
    <ContenitorePagina larghezza="stretta" data-testid="errore-pagina">
      <Scheda className="items-start gap-4 md:p-6">
        <IntestazionePagina titolo={t('erroreTitolo')} />
        <p role="alert" className="text-neutro-600">
          {t(testo)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Pulsante onClick={() => void riprova()} disabled={inCorso} aria-busy={inCorso}>
            {inCorso ? t('riprovaInCorso') : t('riprova')}
          </Pulsante>
          {senzaRete ? null : (
            <Pulsante variante="secondario" onClick={ricaricaApp}>
              {t('ricarica')}
            </Pulsante>
          )}
        </div>
      </Scheda>
    </ContenitorePagina>
  );
}
