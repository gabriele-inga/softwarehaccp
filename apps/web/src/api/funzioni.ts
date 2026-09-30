/** F-013: funzioni del piano lato client (solo per nascondere; il server decide con 403). */
import { haFunzione, type Funzione } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { queryContesto } from './query.js';

/**
 * `true`/`false` se la funzione è inclusa nel piano dell'azienda `tenantId`; `undefined` finché
 * il contesto non è caricato (o senza azienda scelta).
 */
export function useFunzione(tenantId: string | undefined, funzione: Funzione): boolean | undefined {
  const { data } = useQuery({ ...queryContesto(tenantId ?? ''), enabled: Boolean(tenantId) });
  return data ? haFunzione(data, funzione) : undefined;
}
