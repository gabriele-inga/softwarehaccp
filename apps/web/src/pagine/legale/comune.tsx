import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avviso, classi, ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';

/** Impaginazione delle pagine legali segnaposto (F-083), leggibile a 360 px. */
export function PaginaLegale({ titolo, children }: { titolo: string; children: ReactNode }) {
  const { t } = useTranslation('legale');
  return (
    <ContenitorePagina larghezza="stretta" className="md:pt-8">
      <article className="flex flex-col gap-4">
        <IntestazionePagina titolo={titolo} sottotitolo={t('aggiornata')} />
        <div role="note">
          <Avviso tono="attenzione" className="border-2 border-tono-attenzione font-bold">
            {t('segnaposto')}
          </Avviso>
        </div>
        {children}
        <Link
          to="/"
          className="flex min-h-tocco items-center self-start font-medium text-accento underline"
        >
          {t('tornaIndietro')}
        </Link>
      </article>
    </ContenitorePagina>
  );
}

export function Sezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <Scheda className="gap-2">
      <section className="flex flex-col gap-2">
        <h2 className="text-titolo-sezione">{titolo}</h2>
        {children}
      </section>
    </Scheda>
  );
}

/** Link a termini e privacy (piè di pagina e pagine di registrazione). */
export function LinkLegali({
  introduzione = false,
  className,
}: {
  introduzione?: boolean;
  className?: string;
}) {
  const { t } = useTranslation('legale');
  return (
    <p className={classi('flex flex-wrap items-center gap-x-3 text-sm text-neutro-600', className)}>
      {introduzione ? <span>{t('leggiPrima')}</span> : null}
      <Link
        to="/termini"
        className="flex min-h-tocco items-center font-medium text-accento underline"
      >
        {t('termini')}
      </Link>
      <Link
        to="/privacy"
        className="flex min-h-tocco items-center font-medium text-accento underline"
      >
        {t('privacy')}
      </Link>
    </p>
  );
}
