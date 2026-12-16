import { getRouteApi, Navigate } from '@tanstack/react-router';

const rotta = getRouteApi('/t/$tenantId/documenti/nuovo');

/**
 * F-270: «Nuovo documento» è un pannello della pagina Documenti (`NuovoDocumento.tsx`). Questo
 * indirizzo resta per le azioni rapide, i collegamenti salvati e quelli già inviati.
 */
export function PaginaNuovoDocumento() {
  const { tenantId } = rotta.useParams();
  return (
    <Navigate to="/t/$tenantId/documenti" params={{ tenantId }} search={{ nuovo: true }} replace />
  );
}
