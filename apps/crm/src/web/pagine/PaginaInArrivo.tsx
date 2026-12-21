import type { ReactNode } from 'react';
import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { it } from '../i18n/it.js';

/** Segnaposto delle pagine che arrivano con le voci successive (scheda, promemoria). */
function PaginaInArrivo({ titolo, indietro }: { titolo: string; indietro?: ReactNode }) {
  return (
    <ContenitorePagina larghezza="piena">
      {indietro}
      <IntestazionePagina titolo={titolo} />
      <Scheda>
        <p className="text-sm text-neutro-600">{it.inArrivo.testo}</p>
      </Scheda>
    </ContenitorePagina>
  );
}

export const PaginaPromemoriaInArrivo = () => (
  <PaginaInArrivo titolo={it.inArrivo.promemoriaTitolo} />
);

/** La scheda arriva con F-349. Si torna all'elenco com'era con «indietro» del browser. */
export const PaginaSchedaInArrivo = () => (
  <PaginaInArrivo
    titolo={it.inArrivo.schedaTitolo}
    indietro={
      <Link
        to="/"
        className="inline-flex min-h-tocco items-center gap-1 self-start rounded-md pr-2 text-sm font-semibold text-accento-scuro hover:underline md:min-h-controllo"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
        {it.inArrivo.tornaAiClienti}
      </Link>
    }
  />
);
