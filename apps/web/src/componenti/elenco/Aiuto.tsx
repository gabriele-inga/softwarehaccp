import { Comparsa, Suggerimento } from '@haccp/ui';
import { CircleQuestionMark } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { classePulsanteIcona } from './azioni.js';

/**
 * F-270: pulsante «?» con le spiegazioni che prima stavano in testa alla pagina. In pagina restano
 * solo gli avvisi normativi o di sicurezza: quelli non vanno mai qui dentro.
 */
export function Aiuto({
  argomento,
  children,
}: {
  /** Di che cosa parla («Lotti in giacenza»): titolo del pannellino e parte del nome. */
  argomento: string;
  children: ReactNode;
}) {
  const { t } = useTranslation('barraStrumenti');
  const id = useId();
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(false);
  const nome = t('aiutoSu', { argomento });
  return (
    <>
      <Suggerimento titolo={t('aiuto')} testo={t('spiegazioneAiuto')}>
        <button
          ref={pulsante}
          type="button"
          className={classePulsanteIcona}
          aria-label={nome}
          aria-expanded={aperto}
          aria-controls={aperto ? id : undefined}
          onClick={() => {
            setAperto((a) => !a);
          }}
        >
          <CircleQuestionMark aria-hidden="true" className="size-5 md:size-4.5" />
        </button>
      </Suggerimento>
      {aperto ? (
        <Comparsa
          id={id}
          ancora={pulsante}
          etichetta={nome}
          onChiudi={() => {
            setAperto(false);
          }}
          className="gap-2 p-4 md:w-96"
        >
          <p className="text-titolo-scheda">{argomento}</p>
          <div className="flex flex-col gap-2 text-sm text-neutro-700">{children}</div>
        </Comparsa>
      ) : null}
    </>
  );
}
