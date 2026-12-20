import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { it } from '../i18n/it.js';

/** Segnaposto delle pagine che arrivano con le voci successive (elenco, scheda, promemoria). */
function PaginaInArrivo({ titolo }: { titolo: string }) {
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={titolo} />
      <Scheda>
        <p className="text-sm text-neutro-600">{it.inArrivo.testo}</p>
      </Scheda>
    </ContenitorePagina>
  );
}

export const PaginaClientiInArrivo = () => <PaginaInArrivo titolo={it.inArrivo.clientiTitolo} />;
export const PaginaPromemoriaInArrivo = () => (
  <PaginaInArrivo titolo={it.inArrivo.promemoriaTitolo} />
);
