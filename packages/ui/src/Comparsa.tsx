import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
import { classi } from './classi.js';
import { escDaGestire } from './finestra.js';
import { attributoPopover, haTopLayer, posiziona } from './posizione.js';

export interface ProprietaComparsa {
  /** Da mettere in `aria-controls` del pulsante che lo apre (con `aria-expanded`). */
  id: string;
  /** Il pulsante che lo apre: dà il posto su desktop e riprende il focus con Esc. */
  ancora: RefObject<HTMLElement | null>;
  onChiudi: () => void;
  /** Nome del gruppo per i lettori di schermo. */
  etichetta: string;
  /** Bordo del pulsante a cui si allinea su desktop. */
  allinea?: 'inizio' | 'fine';
  className?: string;
  children: ReactNode;
}

/**
 * F-270: pannellino che si apre da un pulsante (filtri, aiuto, menu di riga). Esiste solo mentre è
 * aperto. Su desktop sta accanto al pulsante, dentro lo schermo; sul telefono sale dal basso sul
 * fondo velato, come il menu del profilo. Si chiude con Esc (il focus torna al pulsante),
 * toccando fuori o uscendo con Tab. Riceve il focus il primo elemento con `data-autofocus`.
 */
export function Comparsa({
  id,
  ancora,
  onChiudi,
  etichetta,
  allinea = 'fine',
  className,
  children,
}: ProprietaComparsa) {
  const cornice = useRef<HTMLDivElement>(null);
  const chiudi = useEffectEvent(onChiudi);

  useLayoutEffect(() => {
    const el = cornice.current;
    const pulsante = ancora.current;
    if (!el || !pulsante) return;
    if (haTopLayer()) el.showPopover();
    const sistema = () => {
      posiziona(el, pulsante, allinea);
    };
    sistema();
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    window.addEventListener('resize', sistema);
    window.addEventListener('scroll', sistema, true);
    return () => {
      window.removeEventListener('resize', sistema);
      window.removeEventListener('scroll', sistema, true);
    };
  }, [ancora, allinea]);

  useEffect(() => {
    // In cattura: dentro un pannello laterale Esc chiude prima questo, non il pannello.
    const suTasto = (e: KeyboardEvent) => {
      if (!escDaGestire(e)) return;
      e.preventDefault();
      e.stopPropagation();
      ancora.current?.focus();
      chiudi();
    };
    const suClic = (e: MouseEvent) => {
      const bersaglio = e.target as Node;
      if (cornice.current?.contains(bersaglio) || ancora.current?.contains(bersaglio)) return;
      chiudi();
    };
    document.addEventListener('keydown', suTasto, true);
    document.addEventListener('mousedown', suClic);
    return () => {
      document.removeEventListener('keydown', suTasto, true);
      document.removeEventListener('mousedown', suClic);
    };
  }, [ancora]);

  return (
    <div
      ref={cornice}
      id={id}
      popover={attributoPopover()}
      onBlur={(e) => {
        const verso = e.relatedTarget;
        if (!verso || e.currentTarget.contains(verso) || ancora.current?.contains(verso)) return;
        onChiudi();
      }}
      onClick={(e) => {
        // Il fondo velato del telefono è la cornice stessa.
        if (e.target === e.currentTarget) onChiudi();
      }}
      className={classi(
        // Niente opacità animata qui: spegnerebbe la sfocatura del vetro che sta dentro.
        'fixed inset-0 z-40 m-0 flex h-auto max-h-none w-auto max-w-none flex-col justify-end overflow-visible border-0 bg-velo p-2 text-neutro-900 transition-colors duration-200 print:hidden starting:bg-transparent',
        'md:inset-auto md:top-(--comparsa-y) md:left-(--comparsa-x) md:w-max md:max-w-[calc(100vw-1rem)] md:bg-transparent md:p-0',
      )}
    >
      <div
        role="group"
        aria-label={etichetta}
        className={classi(
          'vetro-forte flex max-h-[80dvh] animate-comparsa flex-col overflow-y-auto overscroll-contain rounded-xl p-2 font-sans text-base shadow-pannello motion-reduce:animate-dissolvenza md:max-h-(--comparsa-altezza) md:rounded-lg md:text-sm',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
