import type { ContenutoTesto } from '@haccp/shared';
import { IntestazioneScheda, Pulsante, Scheda } from '@haccp/ui';
import { Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AnteprimaTesto } from './AnteprimaTesto.js';
import { stampaAnteprima } from './stampa.js';

/**
 * F-270: chi scrive ha l'editor a sinistra e, da 1024 px, i dati e l'anteprima fermi a destra. Sul
 * telefono l'ordine è quello del lavoro: dati, testo, anteprima (il lato sparisce con `contents` e
 * l'anteprima va in fondo).
 *
 * Nella stampa il lato deve restare `contents`: l'anteprima si stampa da sola, posizionata in cima
 * al foglio (`stampa.ts`), e un antenato fermo o che scorre la taglierebbe.
 */
export function ImpaginazioneTesto({
  dati,
  anteprima,
  children,
}: {
  dati: ReactNode;
  anteprima: ReactNode;
  /** L'editor e il salvataggio. */
  children: ReactNode;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
      <div className="contents lg:sticky lg:top-19 lg:col-start-2 lg:row-start-1 lg:flex lg:max-h-[calc(100dvh-5.75rem)] lg:min-w-0 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:pb-3 print:contents">
        <div className="min-w-0 shrink-0 print:hidden">{dati}</div>
        <div className="min-w-0 shrink-0 max-lg:order-last">{anteprima}</div>
      </div>
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1 print:hidden">
        {children}
      </div>
    </div>
  );
}

/** F-238: il documento come si stampa, con il pulsante che stampa solo questo. */
export function RiquadroAnteprima({
  titolo,
  contenuto,
  tenantId,
}: {
  titolo: string;
  contenuto: ContenutoTesto;
  tenantId: string;
}) {
  const { t } = useTranslation('testi');
  return (
    <section aria-label={t('anteprima')}>
      <Scheda className="md:p-5">
        <IntestazioneScheda
          titolo={t('anteprima')}
          className="items-center print:hidden"
          azioni={
            <Pulsante variante="secondario" onClick={stampaAnteprima}>
              <Printer aria-hidden="true" className="size-4" />
              {t('stampa')}
            </Pulsante>
          }
        />
        <div className="border-t border-primario/10 pt-4 print:visible print:absolute print:inset-x-0 print:top-0 print:border-0 print:pt-0">
          <AnteprimaTesto titolo={titolo} contenuto={contenuto} tenantId={tenantId} />
        </div>
      </Scheda>
    </section>
  );
}
