import { useId, type ReactNode } from 'react';
import { classi } from './classi.js';
import { escDaGestire, useFinestraModale } from './finestra.js';

export interface ProprietaDialogo {
  aperto: boolean;
  /** Chiusura chiesta dall'utente (Esc o pulsanti del chiamante). */
  onChiudi: () => void;
  titolo: ReactNode;
  /** Testo sotto il titolo, collegato con `aria-describedby`. */
  descrizione?: ReactNode;
  children: ReactNode;
  /** Pulsanti in fondo (es. azione principale e "Chiudi"). */
  azioni?: ReactNode;
  className?: string;
}

/**
 * Finestra modale a tutto schermo sullo smartphone e ampia sul desktop (F-210). Usa `<dialog>`
 * con `showModal()`: il resto della pagina diventa inerte (focus trattenuto), Esc chiude, alla
 * chiusura il focus torna dove era. Il primo elemento con `data-autofocus` riceve il focus
 * all'apertura. Il contenuto esiste solo mentre è aperto. Dove `showModal` manca (jsdom) si apre con l'attributo `open`.
 */
export function Dialogo({
  aperto,
  onChiudi,
  titolo,
  descrizione,
  children,
  azioni,
  className,
}: ProprietaDialogo) {
  const ref = useFinestraModale(aperto);
  const id = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titolo`}
      aria-describedby={descrizione ? `${id}-descrizione` : undefined}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onChiudi();
      }}
      onKeyDown={(e) => {
        if (escDaGestire(e)) {
          e.preventDefault();
          onChiudi();
        }
      }}
      className={classi(
        'fixed inset-0 m-0 hidden h-dvh max-h-none w-screen max-w-none flex-col bg-sfondo p-0 text-neutro-900 backdrop:bg-velo backdrop:backdrop-blur-xs open:flex',
        'md:m-auto md:h-[94dvh] md:w-[min(64rem,94vw)] md:rounded-xl md:shadow-xl',
        className,
      )}
    >
      {aperto ? (
        <>
          <div className="flex flex-col gap-1 border-b border-bordo bg-superficie px-4 py-3">
            <h2 id={`${id}-titolo`} className="text-lg font-semibold">
              {titolo}
            </h2>
            {descrizione ? (
              <p id={`${id}-descrizione`} className="text-sm text-neutro-600">
                {descrizione}
              </p>
            ) : null}
          </div>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          {azioni ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-bordo bg-superficie px-4 py-3">
              {azioni}
            </div>
          ) : null}
        </>
      ) : null}
    </dialog>
  );
}
