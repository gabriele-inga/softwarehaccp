import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import { lavoro } from '../../i18n/lavoro.js';
import { ElencoPromemoria } from './ElencoPromemoria.js';
import { leggiFiltriPromemoria } from './filtri-promemoria.js';

const rotta = getRouteApi('/dentro/promemoria');

/** `/promemoria` (F-351): i filtri stanno nell'indirizzo, senza nomi. */
export function PaginaPromemoria() {
  useTitoloDocumento(lavoro.promemoria.titolo);
  // Riletti qui: il router unisce i parametri validati a quelli grezzi dell'indirizzo.
  const filtri = leggiFiltriPromemoria(rotta.useSearch());
  const navigate = useNavigate();
  return (
    <ElencoPromemoria
      filtri={filtri}
      onFiltri={(nuovi) => {
        void navigate({ to: '/promemoria', search: nuovi, resetScroll: false });
      }}
    />
  );
}
