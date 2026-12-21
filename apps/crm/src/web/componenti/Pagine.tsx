import { Pulsante } from '@haccp/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { it } from '../i18n/it.js';

/** Precedente e successiva sotto un elenco. Con una pagina sola non c'è. */
export function Pagine({
  pagina,
  pagine,
  inAttesa,
  onVai,
}: {
  pagina: number;
  pagine: number;
  inAttesa: boolean;
  onVai: (pagina: number) => void;
}) {
  if (pagine <= 1) return null;
  return (
    <nav aria-label={it.pagine.etichetta} className="flex items-center justify-between gap-2">
      <Pulsante
        variante="secondario"
        aria-label={it.pagine.vaiPrecedente}
        disabled={inAttesa || pagina <= 1}
        onClick={() => {
          onVai(pagina - 1);
        }}
      >
        <ChevronLeft aria-hidden="true" className="size-5 md:size-4" />
        {it.pagine.precedente}
      </Pulsante>
      <span className="text-center text-sm text-neutro-600 tabular-nums">
        {it.pagine.diQuante(pagina, pagine)}
      </span>
      <Pulsante
        variante="secondario"
        aria-label={it.pagine.vaiSuccessiva}
        disabled={inAttesa || pagina >= pagine}
        onClick={() => {
          onVai(pagina + 1);
        }}
      >
        {it.pagine.successiva}
        <ChevronRight aria-hidden="true" className="size-5 md:size-4" />
      </Pulsante>
    </nav>
  );
}
