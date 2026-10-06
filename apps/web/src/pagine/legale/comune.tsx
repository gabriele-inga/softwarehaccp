import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { classi } from '@haccp/ui';

/** Impaginazione delle pagine legali segnaposto (F-083), leggibile a 360 px. */
export function PaginaLegale({ titolo, children }: { titolo: string; children: ReactNode }) {
  const { t } = useTranslation('legale');
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{titolo}</h1>
      <p
        role="note"
        className="rounded-md border-2 border-stato-attenzione bg-stato-attenzione-sfondo p-3 font-bold text-stato-attenzione"
      >
        {t('segnaposto')}
      </p>
      <p className="text-sm text-neutro-700">{t('aggiornata')}</p>
      {children}
      <Link to="/" className="flex min-h-tocco items-center self-start underline">
        {t('tornaIndietro')}
      </Link>
    </article>
  );
}

export function Sezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-lg bg-white p-4">
      <h2 className="text-lg font-semibold">{titolo}</h2>
      {children}
    </section>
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
    <p className={classi('flex flex-wrap items-center gap-x-3 text-sm text-neutro-700', className)}>
      {introduzione ? <span>{t('leggiPrima')}</span> : null}
      <Link to="/termini" className="flex min-h-tocco items-center underline">
        {t('termini')}
      </Link>
      <Link to="/privacy" className="flex min-h-tocco items-center underline">
        {t('privacy')}
      </Link>
    </p>
  );
}
