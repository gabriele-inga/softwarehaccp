import { Scheda } from '@haccp/ui';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Impaginazione comune di accesso e attivazione, come nel programma: sotto il logo, una scheda di
 * vetro stretta con titolo e introduzione al centro. A ogni cambio di passo il titolo prende il
 * focus, così tastiera e lettori di schermo ripartono dall'inizio del passo nuovo.
 */
export function RiquadroAccesso({
  titolo,
  introduzione,
  sopra,
  children,
}: {
  titolo: string;
  introduzione?: string;
  /** Sopra il titolo (i passi dell'attivazione). */
  sopra?: ReactNode;
  children: ReactNode;
}) {
  const rifTitolo = useRef<HTMLHeadingElement>(null);
  const primo = useRef(true);
  useEffect(() => {
    // Non al primo disegno: lì il focus resta dove lo mette il browser (il primo campo).
    if (primo.current) {
      primo.current = false;
      return;
    }
    rifTitolo.current?.focus();
  }, [titolo]);
  return (
    <div className="mx-auto flex w-full max-w-md flex-col pt-2 md:pt-4">
      <Scheda className="gap-5 rounded-xl p-5 md:p-8">
        {sopra}
        <div className="flex flex-col gap-1.5 text-center">
          <h1
            ref={rifTitolo}
            tabIndex={-1}
            className="text-titolo-pagina text-balance outline-none"
          >
            {titolo}
          </h1>
          {introduzione ? (
            <p className="text-sm text-pretty text-neutro-600">{introduzione}</p>
          ) : null}
        </div>
        {children}
      </Scheda>
    </div>
  );
}
