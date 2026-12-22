import { DomandaUscita } from '@haccp/ui';
import { useBlocker } from '@tanstack/react-router';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSO_ACCESSO } from '../accesso.js';

/** Valori visibili dei campi dentro `el`, nell'ordine (anche quelli scritti col tastierino). */
function impronta(el: HTMLElement): string {
  return JSON.stringify(
    [
      ...el.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
        'input, select, textarea',
      ),
    ].map((c) =>
      c instanceof HTMLInputElement && (c.type === 'checkbox' || c.type === 'radio')
        ? [c.value, c.checked]
        : c.value,
    ),
  );
}

/**
 * F-401 (collaudo B-16): un modulo di pagina iniziato e non salvato non si perde in silenzio.
 * «Indietro», un collegamento interno o la ricarica chiedono prima conferma. Il ritorno alla
 * pagina di accesso per la sessione scaduta non si ferma: quel caso lo gestisce chi salva
 * (coda del dispositivo o bozza). Il modulo è «toccato» quando i valori dei suoi campi sono
 * diversi da quelli iniziali.
 */
export function ProteggiModulo({ children }: { children: ReactNode }) {
  const { t } = useTranslation('barraStrumenti');
  const id = useId();
  const contenitore = useRef<HTMLDivElement>(null);
  const iniziale = useRef<string | null>(null);

  useEffect(() => {
    if (contenitore.current) iniziale.current = impronta(contenitore.current);
  }, []);

  // Si confrontano i campi al momento dell'uscita: vale anche per il tastierino, che cambia i
  // valori senza eventi `input`.
  const toccato = () =>
    contenitore.current !== null &&
    iniziale.current !== null &&
    impronta(contenitore.current) !== iniziale.current;

  const blocco = useBlocker({
    shouldBlockFn: ({ next }) => next.pathname !== PERCORSO_ACCESSO && toccato(),
    enableBeforeUnload: toccato,
    withResolver: true,
  });

  return (
    <div ref={contenitore}>
      {children}
      {blocco.status === 'blocked' ? (
        <div className="fixed inset-0 z-50">
          <DomandaUscita
            id={id}
            testi={{
              conferma: t('uscitaPagina.conferma'),
              spiegazione: t('uscitaPagina.spiegazione'),
              resta: t('uscitaPagina.resta'),
              esci: t('uscitaPagina.esci'),
            }}
            onEsci={blocco.proceed}
            onResta={blocco.reset}
          />
        </div>
      ) : null}
    </div>
  );
}
