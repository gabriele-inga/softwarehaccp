import {
  createContext,
  use,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { classi } from './classi.js';
import { escDaGestire, useFinestraModale } from './finestra.js';
import { Pulsante } from './Pulsante.js';
import { animaUscita } from './uscita.js';

/** Testi del pannello: le primitive non ne hanno di propri. */
export interface TestiPannello {
  /** Nome del pulsante con la X. */
  chiudi: string;
  /** Domanda mostrata se si chiude con dati non salvati, e che cosa succede. */
  conferma: string;
  spiegazione: string;
  /** Torna al modulo. */
  resta: string;
  /** Chiude e perde i dati. */
  esci: string;
}

export interface ProprietaPannelloLaterale {
  aperto: boolean;
  /** Chiusura decisa: Esc, X, clic fuori o «Annulla», dopo l'eventuale conferma. */
  onChiudi: () => void;
  titolo: ReactNode;
  /** Riga sotto il titolo, collegata con `aria-describedby`. */
  descrizione?: ReactNode;
  /** Etichetta di stato o «?» accanto al titolo. */
  accessori?: ReactNode;
  /** `normale` 520 px; `larga` fino a 880 px, per i moduli lunghi su due colonne. */
  larghezza?: 'normale' | 'larga';
  /** Ci sono dati scritti e non salvati: la chiusura chiede conferma dentro il pannello. */
  nonSalvato?: boolean;
  testi: TestiPannello;
  children: ReactNode;
  className?: string;
}

const Chiusura = createContext<() => void>(() => undefined);

/** Chiede la chiusura del pannello che contiene il componente (con la conferma, se serve). */
export function useChiusuraPannello(): () => void {
  return use(Chiusura);
}

/**
 * F-270: pannello per i moduli «Nuovo …» e «Modifica …» e per i dettagli aperti da un elenco. Su
 * desktop scorre da destra, staccato dal bordo come la barra laterale; sul telefono sale dal
 * basso a tutto schermo; alla chiusura esce da dove è entrato (`animaUscita`). È un `<dialog>` modale come `Dialogo`: il resto della pagina è inerte,
 * Esc chiude, alla chiusura il focus torna al pulsante che l'ha aperto. Dentro vanno
 * `CorpoPannello` (che scorre) e `BarraPannello` (ferma in fondo), di solito in un `<form>` che
 * li contiene entrambi.
 */
export function PannelloLaterale({
  aperto,
  onChiudi,
  titolo,
  descrizione,
  accessori,
  larghezza = 'normale',
  nonSalvato = false,
  testi,
  children,
  className,
}: ProprietaPannelloLaterale) {
  const ref = useFinestraModale(aperto, animaUscita);
  const id = useId();
  const [conferma, setConferma] = useState(false);
  // Il clic fuori conta solo se è anche cominciato fuori: chi seleziona un testo e rilascia il
  // mouse oltre il bordo non chiude il pannello.
  const premutoFuori = useRef(false);

  const chiediChiusura = () => {
    if (nonSalvato && !conferma) {
      setConferma(true);
      return;
    }
    setConferma(false);
    onChiudi();
  };
  const suEsc = () => {
    // Con la domanda aperta Esc torna al modulo: non perde mai i dati da solo.
    if (conferma) setConferma(false);
    else chiediChiusura();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titolo`}
      aria-describedby={descrizione ? `${id}-descrizione` : undefined}
      aria-modal="true"
      data-larghezza={larghezza}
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
        'fixed inset-0 m-0 hidden h-dvh max-h-none w-screen max-w-none flex-col overflow-hidden bg-superficie p-0 text-neutro-900 backdrop:animate-dissolvenza backdrop:bg-velo open:flex open:animate-pannello-basso motion-reduce:open:animate-dissolvenza',
        'md:vetro-forte md:inset-y-3 md:right-3 md:left-auto md:h-[calc(100dvh-1.5rem)] md:rounded-xl md:shadow-pannello md:open:animate-pannello-destra md:motion-reduce:open:animate-dissolvenza',
        larghezza === 'larga'
          ? 'md:w-[min(55rem,calc(100vw-1.5rem))]'
          : 'md:w-[min(32.5rem,calc(100vw-1.5rem))]',
        className,
      )}
    >
      {aperto ? (
        <Chiusura value={chiediChiusura}>
          <header
            inert={conferma}
            className="flex items-center gap-2 border-b border-primario/10 py-1.5 pr-1 pl-4 md:py-2.5 md:pr-3 md:pl-5"
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <h2
                  id={`${id}-titolo`}
                  // Senza un campo da cui cominciare il focus parte dal titolo, non dalla X.
                  data-autofocus-riserva=""
                  tabIndex={-1}
                  className="min-w-0 text-titolo-sezione outline-none focus-visible:outline-none"
                >
                  {titolo}
                </h2>
                {accessori}
              </div>
              {descrizione ? (
                <p id={`${id}-descrizione`} className="text-sm text-neutro-600">
                  {descrizione}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={testi.chiudi}
              onClick={chiediChiusura}
              className="flex size-tocco shrink-0 items-center justify-center rounded-md text-neutro-700 transition-colors hover:bg-primario/10 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento md:size-controllo"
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
          </header>
          <div className="flex min-h-0 flex-1 flex-col" inert={conferma}>
            {children}
          </div>
          {conferma ? (
            <div className="absolute inset-0 flex animate-dissolvenza flex-col justify-end bg-velo">
              <div
                role="alertdialog"
                aria-labelledby={`${id}-conferma`}
                aria-describedby={`${id}-spiegazione`}
                className="flex animate-comparsa flex-col gap-3 rounded-t-xl bg-superficie px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-pannello motion-reduce:animate-dissolvenza md:px-5"
              >
                <div className="flex flex-col gap-1">
                  <p id={`${id}-conferma`} className="text-titolo-scheda">
                    {testi.conferma}
                  </p>
                  <p id={`${id}-spiegazione`} className="text-sm text-neutro-600">
                    {testi.spiegazione}
                  </p>
                </div>
                <div className="flex flex-col justify-end gap-2 md:flex-row">
                  <Pulsante variante="critico" onClick={chiediChiusura}>
                    {testi.esci}
                  </Pulsante>
                  <Pulsante
                    // La scelta che non perde nulla riceve il focus e resta la più vicina al pollice.
                    autoFocus
                    variante="secondario"
                    onClick={() => {
                      setConferma(false);
                    }}
                  >
                    {testi.resta}
                  </Pulsante>
                </div>
              </div>
            </div>
          ) : null}
        </Chiusura>
      ) : null}
    </dialog>
  );
}

/** Contenuto del pannello: l'unica parte che scorre. */
export function CorpoPannello({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={classi(
        'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 md:px-5',
        className,
      )}
      {...props}
    />
  );
}

export interface ProprietaBarraPannello {
  /** Testo di «Annulla»: chiude il pannello con la stessa conferma della X. Senza, non c'è. */
  annulla?: string | undefined;
  /** Errori del salvataggio e avvisi da leggere prima di premere: sempre in vista sopra i pulsanti. */
  avviso?: ReactNode;
  /** Azione principale, a destra. */
  children: ReactNode;
}

/** Barra ferma in fondo al pannello: avvisi, «Annulla» e l'azione principale. */
export function BarraPannello({ annulla, avviso, children }: ProprietaBarraPannello) {
  const chiudi = useChiusuraPannello();
  return (
    <div className="flex flex-col gap-3 border-t border-primario/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-5">
      {/* Sempre presente, anche vuota: i lettori di schermo annunciano ciò che vi compare. */}
      <div
        aria-live="polite"
        className="flex max-h-[40dvh] flex-col gap-2 overflow-y-auto empty:-mb-3"
      >
        {avviso}
      </div>
      <div className="flex justify-end gap-2">
        {annulla ? (
          <Pulsante variante="secondario" onClick={chiudi}>
            {annulla}
          </Pulsante>
        ) : null}
        {/* Sul telefono l'azione principale prende lo spazio che resta. */}
        <div className="flex min-w-0 flex-1 gap-2 *:flex-1 md:flex-none md:*:flex-none">
          {children}
        </div>
      </div>
    </div>
  );
}
