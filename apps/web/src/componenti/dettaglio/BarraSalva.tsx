import type { ReactNode } from 'react';

/**
 * F-270: barra bassa con il salvataggio di una pagina lunga che si scrive o si configura (testo di
 * un documento, modello). Su desktop resta in vista in fondo alla colonna mentre il contenuto
 * scorre; sul telefono sta dove la pagina finisce, per non togliere altro spazio alla tastiera.
 */
export function BarraSalva({
  stato,
  children,
}: {
  /** «Modifiche non salvate», «Bozza salvata alle 10:32.»: letto anche dai lettori di schermo. */
  stato?: ReactNode;
  /** I pulsanti, con quello principale per ultimo. */
  children: ReactNode;
}) {
  return (
    <div className="vetro z-10 flex flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-lg p-1.5 shadow-scheda md:sticky md:bottom-4 print:hidden">
      {/* Resta nel documento anche vuoto: così un messaggio nuovo viene letto. */}
      <span
        role="status"
        className="min-w-0 flex-1 basis-48 px-2.5 text-sm text-neutro-700 empty:basis-0"
      >
        {stato}
      </span>
      {children}
    </div>
  );
}
