import { Badge } from '@haccp/ui';
import { Lock } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { it } from '../i18n/it.js';
import { Marchio } from './Marchio.js';

/** Titolo della scheda del browser: mai nomi di clienti, solo il nome della pagina. */
export function useTitoloDocumento(titolo: string): void {
  useEffect(() => {
    document.title = `${titolo} · ${it.nomeCrm}`;
  }, [titolo]);
}

/** Pagine fuori dal CRM (accesso, attivazione): solo il logo al centro, come nel programma. */
export function PaginaLibera({ children }: { children: ReactNode }) {
  return (
    <div className="sfondo-pagina flex min-h-dvh flex-col bg-sfondo font-sans text-base text-neutro-900">
      <header className="flex flex-col items-center gap-2 px-4 pt-6 md:pt-12">
        <Marchio className="h-9 md:h-11" />
        <Badge icona={<Lock aria-hidden="true" className="size-3.5" />}>{it.crmInterno}</Badge>
      </header>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
