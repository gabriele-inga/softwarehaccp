import { useRouter } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { cloneElement, type ReactElement, type ReactNode } from 'react';
import { ultimaRicerca } from '../../ultima-ricerca.js';

interface ProprietaCollegamento {
  className?: string;
  'aria-label'?: string;
  children?: ReactNode;
  to?: unknown;
  params?: unknown;
  search?: unknown;
}

/**
 * F-270: freccia «torna all'elenco» accanto al titolo di un dettaglio, uguale in ogni pagina.
 * L'elenco si ritrova com'era: se lo si è lasciato con una ricerca o un filtro, la freccia li
 * riporta nell'indirizzo.
 */
export function Indietro({
  nome,
  collegamento,
}: {
  /** Dove porta («Torna alle sedi»). */
  nome: string;
  /** Un `<Link>` senza contenuto. */
  collegamento: ReactElement<ProprietaCollegamento>;
}) {
  const router = useRouter();
  const { to, params, search } = collegamento.props;
  const elenco =
    search === undefined && typeof to === 'string'
      ? router.buildLocation({ to, params } as never).pathname
      : undefined;
  // Da una vista della stessa pagina («Torna a tutti i tipi» nei Documenti) si torna all'elenco
  // intero: lì la ricerca ricordata è proprio quella che si vuole lasciare.
  const ricerca =
    elenco && elenco !== router.state.location.pathname ? ultimaRicerca(router, elenco) : undefined;
  return cloneElement(collegamento, {
    ...(ricerca ? { search: ricerca } : {}),
    'aria-label': nome,
    className:
      'flex size-12 shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:size-10',
    children: <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />,
  });
}
