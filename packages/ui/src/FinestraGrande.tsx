import { createContext, use, useId, useRef, useState, type ReactNode } from 'react';
import { classi } from './classi.js';
import { DomandaUscita } from './DomandaUscita.js';
import { escDaGestire, useFinestraModale } from './finestra.js';
import type { TestiPannello } from './PannelloLaterale.js';
import { animaUscita } from './uscita.js';

const Dentro = createContext(false);

/**
 * Vero dentro una `Finestra`: una pagina che si può aprire anche da sola (es. i termini di
 * servizio) lì non ripete la sua scheda né il collegamento per tornare indietro.
 */
export function useInFinestra(): boolean {
  return use(Dentro);
}

const MISURE = {
  ampia: 'md:h-[min(50rem,calc(100dvh-3rem))] md:w-[min(72rem,calc(100vw-3rem))]',
  media: 'md:h-[min(50rem,calc(100dvh-3rem))] md:w-[min(48rem,calc(100vw-3rem))]',
  stretta: 'md:h-fit md:max-h-[calc(100dvh-3rem)] md:w-[min(32rem,calc(100vw-3rem))]',
} as const;

export interface ProprietaFinestra {
  /** Nome della finestra per i lettori di schermo; il titolo da vedere sta nel contenuto. */
  titolo: string;
  /** Chiusura decisa: Esc, X o clic fuori, dopo l'eventuale conferma. */
  onChiudi: () => void;
  /** `ampia` per profilo ed elenchi, `media` per i testi da leggere, `stretta` per un modulo. */
  misura?: keyof typeof MISURE;
  /** Ci sono dati scritti e non salvati: la chiusura chiede conferma dentro la finestra. */
  nonSalvato?: boolean;
  testi: TestiPannello;
  children: ReactNode;
  className?: string;
}

/**
 * F-270: finestra grande sopra il programma, per ciò che non è una pagina dell'azienda (profilo,
 * clienti del consulente, nuova azienda, termini e privacy): chi la chiude ritrova la pagina
 * dov'era. Niente barre sopra e sotto: il contenuto comincia subito e occupa tutto, con la sola X
 * nell'angolo. Sul telefono è a tutto schermo. Il contenuto si mette da sé in `CorpoFinestra`, o
 * in colonne che scorrono ognuna per conto suo.
 */
export function Finestra({
  titolo,
  onChiudi,
  misura = 'ampia',
  nonSalvato = false,
  testi,
  children,
  className,
}: ProprietaFinestra) {
  const ref = useFinestraModale(true, animaUscita);
  const id = useId();
  const [conferma, setConferma] = useState(false);
  // Il clic fuori conta solo se è anche cominciato fuori (come in `PannelloLaterale`).
  const premutoFuori = useRef(false);

  const chiediChiusura = () => {
    if (nonSalvato && !conferma) setConferma(true);
    else onChiudi();
  };
  const suEsc = () => {
    if (conferma) setConferma(false);
    else chiediChiusura();
  };

  return (
    <dialog
      ref={ref}
      aria-label={titolo}
      aria-modal="true"
      data-uscita="centro"
      data-testid="finestra"
      onCancel={(e) => {
        e.preventDefault();
        suEsc();
      }}
      onKeyDown={(e) => {
        if (escDaGestire(e)) {
          e.preventDefault();
          suEsc();
        }
      }}
      onMouseDown={(e) => {
        premutoFuori.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (premutoFuori.current && e.target === e.currentTarget) chiediChiusura();
        premutoFuori.current = false;
      }}
      className={classi(
        // Una barra strumenti che resta in vista qui si ferma al bordo, non sotto la barra in alto.
        '[--alto-barra:0px]',
        'fixed inset-0 m-0 hidden h-dvh max-h-none w-screen max-w-none flex-col overflow-hidden bg-superficie p-0 text-neutro-900 backdrop:animate-dissolvenza backdrop:bg-velo open:flex open:animate-pannello-basso motion-reduce:open:animate-dissolvenza',
        'md:vetro-forte md:m-auto md:rounded-xl md:shadow-pannello md:open:animate-comparsa md:motion-reduce:open:animate-dissolvenza',
        MISURE[misura],
        className,
      )}
    >
      <Dentro value={true}>
        <div className="flex min-h-0 flex-1 flex-col" inert={conferma}>
          {children}
        </div>
      </Dentro>
      <button
        type="button"
        aria-label={testi.chiudi}
        inert={conferma}
        onClick={chiediChiusura}
        className="absolute top-0 right-0 z-10 flex size-tocco items-center justify-center rounded-bl-lg text-neutro-600 transition-colors hover:bg-primario/10 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento max-md:vetro-forte"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
      {conferma ? (
        <DomandaUscita
          id={id}
          testi={testi}
          onEsci={onChiudi}
          onResta={() => {
            setConferma(false);
          }}
        />
      ) : null}
    </dialog>
  );
}

/** Contenuto della finestra in una sola colonna che scorre; il titolo non finisce sotto la X. */
export function CorpoFinestra({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      // All'apertura il focus va qui e non sulla X: i tasti freccia scorrono subito il testo, e ci
      // si torna con Tab anche quando dentro non c'è nulla su cui fermarsi (termini e privacy).
      tabIndex={0}
      data-autofocus-riserva=""
      className={classi(
        'scorrimento-fine flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento pb-[max(1rem,env(safe-area-inset-bottom))] md:p-6 [&_h1]:pr-10',
        className,
      )}
    >
      {children}
    </div>
  );
}
