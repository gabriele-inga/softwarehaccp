import { Link } from '@tanstack/react-router';
import { ArrowRight, X } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  IllustrazioneCalendario,
  IllustrazioneControlli,
  IllustrazioneTermometro,
  type ProprietaIllustrazione,
} from '../../componenti/illustrazioni/index.js';
import type { IdSuggerimento, Suggerimento } from './regole-suggerimenti.js';

/** I suggerimenti portano a pagine con il solo `$tenantId`: al `Link` basta un percorso tipo. */
type PercorsoAzienda = '/t/$tenantId/oggi';

const ASPETTO: Record<
  IdSuggerimento,
  { Illustrazione: (p: ProprietaIllustrazione) => ReactNode; to: PercorsoAzienda }
> = {
  puntiIncompleti: {
    Illustrazione: IllustrazioneTermometro,
    to: '/t/$tenantId/impostazioni/punti-controllo' as PercorsoAzienda,
  },
  scadenzePassate: {
    Illustrazione: IllustrazioneCalendario,
    to: '/t/$tenantId/documenti' as PercorsoAzienda,
  },
  mancati: { Illustrazione: IllustrazioneControlli, to: '/t/$tenantId/oggi' },
};

/** Pulsante «X» in alto a destra di una card che si può chiudere: 48 px su telefono. */
export function PulsanteChiudi({ nome, onChiudi }: { nome: string; onChiudi: () => void }) {
  return (
    <button
      type="button"
      aria-label={nome}
      onClick={onChiudi}
      className="absolute top-0 right-0 flex size-12 items-center justify-center rounded-md text-neutro-600 transition-colors duration-150 ease-uscita hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accento md:top-1.5 md:right-1.5 md:size-8 md:hover:bg-primario/10 md:focus-visible:outline-offset-0"
    >
      <X aria-hidden="true" className="size-[1.125rem]" />
    </button>
  );
}

/**
 * F-262: card di suggerimento («Da sistemare»): illustrazione, il fatto con il suo numero, che
 * cosa fare e il collegamento alla pagina, con la X per chiuderla. Inviti a completare ciò che
 * manca, mai obblighi o scadenze inventati.
 */
export function Suggerimenti({
  tenantId,
  suggerimenti,
  onChiudi,
}: {
  tenantId: string;
  /** Quelli ancora aperti: se sono zero la sezione non c'è. */
  suggerimenti: readonly Suggerimento[];
  onChiudi: (s: Suggerimento) => void;
}) {
  const { t } = useTranslation('dashboard');
  const idTitolo = useId();
  const sezione = useRef<HTMLElement>(null);
  if (suggerimenti.length === 0) return null;

  return (
    <section
      ref={sezione}
      tabIndex={-1}
      aria-labelledby={idTitolo}
      className="flex flex-col gap-2 focus-visible:outline-none md:gap-3"
    >
      <h2 id={idTitolo} className="px-0.5 text-titolo-sezione">
        {t('suggerimenti.titolo')}
      </h2>
      {/* Telefono: una riga che scorre di lato, la card dopo spunta dal bordo. Desktop: affiancate. */}
      <ul className="flex gap-2 max-md:-mx-4 max-md:-mb-2 max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-3 max-md:[scrollbar-width:none] md:flex-wrap md:gap-4">
        {suggerimenti.map((s) => {
          const { Illustrazione, to } = ASPETTO[s.id];
          const titolo = t(`suggerimenti.${s.id}.titolo`);
          return (
            <li
              key={s.id}
              data-suggerimento={s.id}
              // Telefono: illustrazione a sinistra. Desktop: illustrazione in alto su una fascia
              // tenue, poi titolo, due righe e il collegamento.
              className="relative flex min-w-0 items-center gap-3 overflow-hidden rounded-lg bg-superficie p-3 pr-11 shadow-scheda max-md:w-[86%] max-md:shrink-0 max-md:snap-start max-md:only:w-full md:max-w-md md:flex-1 md:basis-72 md:flex-col md:items-stretch md:gap-0 md:p-0"
            >
              <div className="flex shrink-0 items-center md:bg-primario/6 md:px-4 md:py-1.5">
                <Illustrazione className="w-[4.5rem] md:w-28" />
              </div>
              <div className="flex min-w-0 flex-col md:px-4 md:pt-3 md:pb-2.5">
                <h3 className="text-titolo-scheda">{titolo}</h3>
                <p className="mt-0.5 text-sm font-medium">
                  {t(`suggerimenti.${s.id}.testo`, { count: s.quanti })}
                </p>
                <p className="text-sm text-neutro-600 max-md:hidden">
                  {t(`suggerimenti.${s.id}.dettaglio`)}
                </p>
                <Link
                  to={to}
                  params={{ tenantId }}
                  className="mt-1 inline-flex min-h-tocco items-center gap-1.5 self-start rounded-md text-sm font-semibold text-accento hover:text-accento-scuro focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8"
                >
                  {t(`suggerimenti.${s.id}.azione`)}
                  <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
              <PulsanteChiudi
                nome={t('suggerimenti.chiudi', { titolo })}
                onChiudi={() => {
                  onChiudi(s);
                  // La card sparisce: il focus resta nella sezione (o torna al contenuto).
                  requestAnimationFrame(() => {
                    (sezione.current ?? document.getElementById('contenuto'))?.focus();
                  });
                }}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
