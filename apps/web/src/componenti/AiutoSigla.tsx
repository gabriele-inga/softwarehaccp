import { Comparsa } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CircleQuestionMark } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { testiSigle } from '../i18n/it/sigle.js';

export type SiglaGlossario = keyof typeof testiSigle.sigle.voci;

/** L'argomento della guida con la voce del glossario (`i18n/it/guida/glossario.ts`). */
export const argomentoSigla = (sigla: SiglaGlossario): string => `glossario-${sigla.toLowerCase()}`;

/**
 * F-438: un piccolo «?» da mettere subito dopo il testo in cui una sigla compare la prima volta
 * in una pagina (accanto al titolo, nei suoi `accessori`, o dopo un'etichetta principale), non a
 * ogni ripetizione. Toccandolo si apre un pannellino con la forma estesa, la definizione in parole
 * semplici e il collegamento alla voce del glossario nella guida. Il pulsante ha un nome che si
 * legge («Che cosa vuol dire CCP?»). Sul telefono è grande quanto un tocco (48 px) ma con un
 * margine negativo in alto e in basso, così la riga non cresce; dal computer è di 24 px.
 * Sta fuori dal titolo: il nome del titolo per i lettori di schermo non cambia. Il pannellino va
 * in fondo alla pagina (`createPortal`), così il pulsante si può mettere anche in un paragrafo.
 */
export function AiutoSigla({ sigla }: { sigla: SiglaGlossario }) {
  const { t } = useTranslation('sigle');
  const id = useId();
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(false);
  const estesa = t(`voci.${sigla}.estesa`);
  const domanda = t('domanda', { sigla });
  return (
    <>
      <button
        ref={pulsante}
        type="button"
        aria-label={domanda}
        aria-expanded={aperto}
        aria-controls={aperto ? id : undefined}
        onClick={() => {
          setAperto((a) => !a);
        }}
        className="-my-3 inline-flex size-tocco shrink-0 items-center justify-center self-center rounded-full align-middle text-accento hover:bg-primario-tenue md:my-0 md:size-6 focus-visible:outline-2 focus-visible:outline-accento aria-expanded:bg-primario-tenue print:hidden"
      >
        <CircleQuestionMark aria-hidden="true" className="size-4" />
      </button>
      {aperto
        ? createPortal(
            <Comparsa
              id={id}
              ancora={pulsante}
              etichetta={domanda}
              allinea="inizio"
              onChiudi={() => {
                setAperto(false);
              }}
              className="gap-2 p-4 md:w-80"
            >
              <p className="text-titolo-scheda">{t('titolo', { sigla, estesa })}</p>
              <p className="text-sm text-neutro-700">{t(`voci.${sigla}.definizione`)}</p>
              <Link
                to="."
                search={(attuale) => ({
                  ...attuale,
                  finestra: 'guida' as const,
                  argomento: argomentoSigla(sigla),
                })}
                state={{ sopraLaPagina: true }}
                resetScroll={false}
                data-autofocus=""
                onClick={() => {
                  setAperto(false);
                }}
                className="inline-flex min-h-tocco items-center gap-1 self-start rounded-md text-sm font-semibold text-accento underline underline-offset-3 hover:text-accento-scuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-9"
              >
                {t('leggi')}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Comparsa>,
            document.body,
          )
        : null}
    </>
  );
}
