import { ContenitorePagina, Pulsante, Scheda } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { it } from '../i18n/it.js';

export function PaginaNonTrovata() {
  return (
    <div className="sfondo-pagina min-h-dvh bg-sfondo p-4 font-sans text-neutro-900 md:p-8">
      <ContenitorePagina larghezza="stretta">
        <Scheda className="items-center gap-2 py-8 text-center">
          <h1 className="text-titolo-pagina">{it.nonTrovata.titolo}</h1>
          <p className="text-sm text-neutro-600">{it.nonTrovata.testo}</p>
          <Pulsante variante="secondario" asChild>
            <Link to="/">{it.nonTrovata.vaiAiClienti}</Link>
          </Pulsante>
        </Scheda>
      </ContenitorePagina>
    </div>
  );
}
