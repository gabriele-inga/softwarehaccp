import { Slot } from '@radix-ui/react-slot';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { classi } from './classi.js';
import { attributoPopover, haTopLayer, posiziona } from './posizione.js';

/** Attesa prima di comparire: chi attraversa la barra col mouse non accende una scia (ms). */
export const ATTESA_SUGGERIMENTO = 300;
/** Tempo per portare il puntatore dal pulsante al suggerimento senza perderlo (ms). */
const ATTESA_CHIUSURA = 120;

export interface ProprietaSuggerimento {
  /** Nome dell'azione. Il pulsante deve averlo comunque come nome accessibile. */
  titolo: ReactNode;
  /** Una riga che dice che cosa succede; è anche la descrizione del pulsante per chi non vede. */
  testo?: ReactNode;
  /** Dove compare: sotto il pulsante (predefinito) o a destra, per le colonne di icone (F-294). */
  lato?: 'sotto' | 'destra';
  /** Un solo elemento (pulsante o collegamento) che accetta gli eventi e `aria-describedby`. */
  children: ReactElement;
}

function focusDaTastiera(elemento: Element): boolean {
  try {
    return elemento.matches(':focus-visible');
  } catch {
    return true;
  }
}

/**
 * F-270: suggerimento di un pulsante a icona. Compare al passaggio del mouse e al focus da
 * tastiera dopo 300 ms, sparisce uscendo, premendo o con Esc, e sta sempre dentro lo schermo. Al
 * tocco non compare: sul telefono i pulsanti a icona hanno un nome scritto o un menu. La riga di
 * spiegazione è nel documento anche da chiusa (`aria-describedby`), così i lettori di schermo
 * la dicono subito e non dopo l'attesa.
 */
export function Suggerimento({ titolo, testo, lato = 'sotto', children }: ProprietaSuggerimento) {
  const id = useId();
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const bolla = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const aperto = ancora !== null;

  const programma = (elemento: HTMLElement | null, attesa: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setAncora(elemento);
    }, attesa);
  };
  const chiudi = () => {
    clearTimeout(timer.current);
    setAncora(null);
  };
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  useLayoutEffect(() => {
    const el = bolla.current;
    if (!el || !ancora) return;
    if (haTopLayer()) el.showPopover();
    posiziona(el, ancora, lato === 'destra' ? 'lato' : 'centro');
    const suTasto = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAncora(null);
    };
    const suMovimento = () => {
      setAncora(null);
    };
    document.addEventListener('keydown', suTasto, true);
    window.addEventListener('scroll', suMovimento, true);
    window.addEventListener('resize', suMovimento);
    return () => {
      document.removeEventListener('keydown', suTasto, true);
      window.removeEventListener('scroll', suMovimento, true);
      window.removeEventListener('resize', suMovimento);
      if (haTopLayer() && el.isConnected) el.hidePopover();
    };
  }, [ancora, lato]);

  return (
    <>
      <Slot
        aria-describedby={testo ? `${id}-testo` : undefined}
        onPointerEnter={(e: PointerEvent<HTMLElement>) => {
          if (e.pointerType !== 'touch') programma(e.currentTarget, ATTESA_SUGGERIMENTO);
        }}
        onPointerLeave={() => {
          programma(null, ATTESA_CHIUSURA);
        }}
        onFocus={(e: FocusEvent<HTMLElement>) => {
          if (focusDaTastiera(e.currentTarget)) programma(e.currentTarget, ATTESA_SUGGERIMENTO);
        }}
        onBlur={chiudi}
        onPointerDown={chiudi}
        onClick={chiudi}
      >
        {children}
      </Slot>
      {aperto || testo ? (
        <span
          ref={bolla}
          role="tooltip"
          popover={attributoPopover()}
          hidden={!aperto}
          onPointerEnter={() => {
            clearTimeout(timer.current);
          }}
          onPointerLeave={() => {
            programma(null, ATTESA_CHIUSURA);
          }}
          className={classi(
            'pointer-events-auto fixed inset-auto top-(--comparsa-y) left-(--comparsa-x) z-50 m-0 w-max max-w-64 flex-col gap-0.5 overflow-visible rounded-sm border-0 bg-neutro-900 px-2.5 py-1.5 text-left text-xs font-normal whitespace-normal text-superficie shadow-pannello print:hidden',
            aperto && 'flex animate-dissolvenza',
          )}
        >
          <span className="font-semibold">{titolo}</span>
          {testo ? <span id={`${id}-testo`}>{testo}</span> : null}
        </span>
      ) : null}
    </>
  );
}
