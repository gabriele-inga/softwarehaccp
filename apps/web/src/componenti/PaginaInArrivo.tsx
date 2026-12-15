import { ContenitorePagina, Scheletro } from '@haccp/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Sotto questa soglia il caricamento non si mostra: quando il blocco dell'area è già sul
 * dispositivo (precaricato, o in cache) la pagina arriva prima e non c'è nessun lampo.
 */
export const ATTESA_INDICATORE_MS = 150;

/**
 * F-267: contenuto della pagina mentre arriva il blocco della sua area (`router.tsx`,
 * `defaultPendingComponent`). Sta al posto della pagina, dentro la shell: barra laterale e barra
 * in alto non si muovono. Lo spazio è occupato da subito (così i collegamenti in fondo non
 * saltano), le sagome compaiono solo dopo `ATTESA_INDICATORE_MS`, con una dissolvenza che
 * parte piano (`.in-arrivo-sagome` in `stili.css`). La pagina di prima resta nascosta finché
 * quella nuova non è pronta (è React a tenerla: non si vede e non si può usare).
 */
export function PaginaInArrivo() {
  const { t } = useTranslation('paginaInArrivo');
  const [visibile, setVisibile] = useState(false);

  useEffect(() => {
    const attesa = setTimeout(() => setVisibile(true), ATTESA_INDICATORE_MS);
    return () => clearTimeout(attesa);
  }, []);

  return (
    <ContenitorePagina className="min-h-[60dvh]" aria-busy="true" data-testid="pagina-in-arrivo">
      {/* La regione esiste da subito e il testo arriva dopo: così chi usa uno screen reader lo
          sente, e solo se l'attesa è reale. */}
      <p role="status" className="sr-only">
        {visibile ? t('caricamento') : null}
      </p>
      {visibile ? (
        <div className="in-arrivo-sagome flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Scheletro className="h-8 w-56 max-w-full" />
            <Scheletro className="h-4 w-80 max-w-full" />
          </div>
          <Scheletro className="h-12 w-full rounded-lg" />
          <Scheletro className="h-64 w-full rounded-lg" />
        </div>
      ) : null}
    </ContenitorePagina>
  );
}
