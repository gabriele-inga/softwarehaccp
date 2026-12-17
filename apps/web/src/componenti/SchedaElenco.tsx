import { Badge, classi, Scheletro } from '@haccp/ui';
import type { LucideIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AvvisoErrore } from './AvvisoErrore.js';

/** Collegamento a destra nell'intestazione di una scheda («Vedi tutte»): 48 px su telefono. */
export const classeCollegamentoScheda =
  'inline-flex min-h-tocco min-w-tocco shrink-0 items-center justify-end rounded-md text-sm font-semibold whitespace-nowrap text-accento hover:text-accento-scuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8';

/**
 * Scheda di contenuto con un elenco (linee guida §7.3, nata nel cruscotto F-262 e usata anche in
 * Documenti F-263): intestazione con icona, titolo, conteggio e collegamento a destra, poi le
 * righe. È una regione che prende il nome dal titolo. Con `inAttesa` mostra tre sagome di riga.
 */
export function SchedaElenco({
  titolo,
  Icona,
  conteggio,
  collegamento,
  errore,
  inAttesa,
  className,
  giro,
  children,
}: {
  titolo: string;
  Icona: LucideIcon;
  /** Quante voci ci sono in tutto, accanto al titolo. */
  conteggio?: number | undefined;
  collegamento?: ReactNode;
  errore?: unknown;
  inAttesa: boolean;
  className?: string | undefined;
  /** Nome con cui il giro guidato (F-277) trova la scheda. */
  giro?: string | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation('comune');
  const idTitolo = useId();
  return (
    <section
      aria-labelledby={idTitolo}
      aria-busy={inAttesa}
      data-giro={giro}
      className={classi(
        'flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda',
        className,
      )}
    >
      <header className="flex min-h-13 items-center gap-2.5 border-b border-primario/10 px-4 py-1">
        <Icona aria-hidden="true" className="size-[1.125rem] shrink-0 text-accento" />
        <h2 id={idTitolo} className="min-w-0 text-titolo-scheda">
          {titolo}
        </h2>
        {conteggio !== undefined && conteggio > 0 ? <Badge>{conteggio}</Badge> : null}
        <span className="flex-1" />
        {collegamento}
      </header>
      {errore ? <AvvisoErrore errore={errore} className="m-4" /> : null}
      {inAttesa ? (
        <div className="flex flex-col gap-4 p-4">
          <span className="sr-only">{t('caricamento')}</span>
          {[0, 1, 2].map((i) => (
            <span key={i} className="flex items-center gap-3">
              <Scheletro className="size-8 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Scheletro className="h-3.5 w-2/3" />
                <Scheletro className="h-3 w-1/3" />
              </span>
            </span>
          ))}
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** Stato vuoto di una scheda: piccola illustrazione e una frase che dice che cosa comparirà. */
export function VuotoElenco({
  illustrazione,
  children,
}: {
  illustrazione: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 items-center gap-3 p-4">
      {illustrazione}
      <p className="text-sm text-neutro-600">{children}</p>
    </div>
  );
}
