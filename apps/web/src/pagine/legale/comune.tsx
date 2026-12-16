import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Avviso, ContenitorePagina, IntestazionePagina, Scheda, useInFinestra } from '@haccp/ui';

/**
 * Impaginazione delle pagine legali segnaposto (F-083), leggibile a 360 px. Si aprono dalle
 * Impostazioni in una finestra (F-270) e restano pagine a sé per chi non ha ancora un account.
 */
export function PaginaLegale({ titolo, children }: { titolo: string; children: ReactNode }) {
  const { t } = useTranslation('legale');
  const inFinestra = useInFinestra();
  return (
    <ContenitorePagina larghezza="stretta" className={inFinestra ? undefined : 'md:pt-8'}>
      <article className="flex flex-col gap-4">
        <IntestazionePagina titolo={titolo} sottotitolo={t('aggiornata')} />
        <div role="note">
          <Avviso tono="attenzione" className="border-2 border-tono-attenzione font-bold">
            {t('segnaposto')}
          </Avviso>
        </div>
        {children}
        {inFinestra ? null : (
          <Link
            to="/"
            className="flex min-h-tocco items-center self-start font-medium text-accento underline"
          >
            {t('tornaIndietro')}
          </Link>
        )}
      </article>
    </ContenitorePagina>
  );
}

export function Sezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  const inFinestra = useInFinestra();
  const contenuto = (
    <section className="flex flex-col gap-2">
      <h2 className="text-titolo-sezione">{titolo}</h2>
      {children}
    </section>
  );
  return inFinestra ? contenuto : <Scheda className="gap-2">{contenuto}</Scheda>;
}

/**
 * Termini e privacy da leggere prima di inviare (registrazione e nuova azienda). Si aprono in
 * un'altra scheda: chi li legge non perde ciò che ha già scritto. Nel resto del programma stanno
 * solo nelle Impostazioni (F-270).
 */
export function LinkLegali() {
  const { t } = useTranslation('legale');
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm text-neutro-600">
      <span>{t('leggiPrima')}</span>
      {(['termini', 'privacy'] as const).map((pagina) => (
        <Link
          key={pagina}
          to={`/${pagina}`}
          target="_blank"
          className="flex min-h-tocco items-center font-medium text-accento underline"
        >
          {t(pagina)}
        </Link>
      ))}
    </p>
  );
}
