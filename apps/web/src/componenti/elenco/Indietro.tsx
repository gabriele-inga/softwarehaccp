import { ArrowLeft } from 'lucide-react';
import { cloneElement, type ReactElement, type ReactNode } from 'react';

interface ProprietaCollegamento {
  className?: string;
  'aria-label'?: string;
  children?: ReactNode;
}

/** F-270: freccia «torna all'elenco» accanto al titolo di un dettaglio, uguale in ogni pagina. */
export function Indietro({
  nome,
  collegamento,
}: {
  /** Dove porta («Torna alle sedi»). */
  nome: string;
  /** Un `<Link>` senza contenuto. */
  collegamento: ReactElement<ProprietaCollegamento>;
}) {
  return cloneElement(collegamento, {
    'aria-label': nome,
    className:
      'flex size-12 shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:size-10',
    children: <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />,
  });
}
