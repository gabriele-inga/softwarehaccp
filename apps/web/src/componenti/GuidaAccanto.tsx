import { Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { BookOpen, Maximize2, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { caricaArea } from '../aree/indice.js';
import { chiudiGuidaAccanto, useGuidaAccanto } from '../guida/accanto.js';
import { daScaricare } from './FinestraProgramma.js';
import { useSchermoAffiancato } from './useDesktop.js';

// I contenuti della guida stanno nella loro area (F-267): arrivano la prima volta che servono.
const Pannello = daScaricare<{ tenantId: string }>(
  async () => (await caricaArea('guida')).PaginaGuidaAccanto,
);

/** Apre la guida nella sua finestra, sopra la pagina in cui si è, sull'argomento che si leggeva. */
function ATuttaPagina({
  argomento,
  className,
  children,
}: {
  argomento: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to="."
      search={(attuale) => ({ ...attuale, finestra: 'guida' as const, argomento })}
      state={{ sopraLaPagina: true }}
      resetScroll={false}
      className={className}
    >
      {children}
    </Link>
  );
}

/**
 * F-292: la guida accanto al programma, dopo che si è toccato il nome di una pagina in un passo.
 * Su schermo largo è una colonna a destra della pagina, con l'argomento aperto e il passo
 * evidenziato; resta lì mentre si cambia pagina. Dove due colonne non ci stanno (telefono, tablet)
 * è una barra fissa «Torna alla guida», che riapre la guida a tutto schermo sullo stesso passo.
 * In tutti e due i casi si chiude solo con il suo pulsante «Chiudi».
 */
export function GuidaAccanto({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('guida');
  const accanto = useGuidaAccanto(tenantId);
  const affiancato = useSchermoAffiancato();
  // Il pannello toglie posto alla pagina: `stili.css` e `useSchermoTabella` ne tengono conto.
  const inColonna = accanto !== null && affiancato;
  useEffect(() => {
    if (!inColonna) return;
    document.documentElement.dataset['guidaAccanto'] = '';
    return () => {
      delete document.documentElement.dataset['guidaAccanto'];
    };
  }, [inColonna]);
  if (!accanto) return null;

  if (!affiancato) {
    return (
      <div
        role="region"
        aria-label={t('accanto')}
        data-testid="guida-accanto"
        className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 flex items-stretch gap-1 bg-primario p-1.5 text-primario-testo shadow-pannello md:inset-x-auto md:right-4 md:bottom-4 md:max-w-md md:rounded-xl"
      >
        <ATuttaPagina
          argomento={accanto.argomento}
          className="flex min-h-tocco min-w-0 flex-1 items-center gap-3 rounded-md px-2.5 hover:bg-primario-scuro focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primario-testo"
        >
          <BookOpen aria-hidden="true" className="size-6 shrink-0" />
          <span className="flex min-w-0 flex-col">
            <span className="font-semibold">{t('tornaAllaGuida')}</span>
            {accanto.titolo ? (
              <span className="truncate text-sm opacity-90">{accanto.titolo}</span>
            ) : null}
          </span>
        </ATuttaPagina>
        <button
          type="button"
          onClick={chiudiGuidaAccanto}
          aria-label={t('chiudiGuida')}
          className="flex min-h-tocco shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-semibold hover:bg-primario-scuro focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primario-testo"
        >
          <X aria-hidden="true" className="size-5" />
          {t('chiudi')}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={t('accanto')}
      data-testid="guida-accanto"
      className="sticky top-0 flex h-dvh w-96 shrink-0 flex-col py-3 pr-3"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-superficie shadow-scheda ring-1 ring-primario/20">
        <div className="flex shrink-0 flex-col gap-2 bg-primario/6 p-3">
          <p className="flex items-center gap-2 pl-1 text-titolo-scheda">
            <BookOpen aria-hidden="true" className="size-5 shrink-0 text-accento" />
            {t('titolo')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Pulsante asChild variante="secondario" dimensione="compatto">
              <ATuttaPagina argomento={accanto.argomento}>
                <Maximize2 aria-hidden="true" className="size-4" />
                {t('tuttaPagina')}
              </ATuttaPagina>
            </Pulsante>
            <Pulsante variante="secondario" dimensione="compatto" onClick={chiudiGuidaAccanto}>
              <X aria-hidden="true" className="size-4" />
              {t('chiudiGuida')}
            </Pulsante>
          </div>
        </div>
        <Pannello tenantId={tenantId} />
      </div>
    </aside>
  );
}
