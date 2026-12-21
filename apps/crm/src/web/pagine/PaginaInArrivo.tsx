import { ContenitorePagina, IntestazionePagina, Scheda } from '@haccp/ui';
import { it } from '../i18n/it.js';

/** Segnaposto dei promemoria, che arrivano con F-351. */
export const PaginaPromemoriaInArrivo = () => (
  <ContenitorePagina larghezza="piena">
    <IntestazionePagina titolo={it.inArrivo.promemoriaTitolo} />
    <Scheda>
      <p className="text-sm text-neutro-600">{it.inArrivo.testo}</p>
    </Scheda>
  </ContenitorePagina>
);
