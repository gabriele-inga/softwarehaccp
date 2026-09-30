import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PERCORSO_DUE_FATTORI } from '../accesso.js';
import { querySessione } from '../api/query.js';

/**
 * F-011: attivazione forzata. Chi deve avere la verifica in due passaggi (Amministratore o
 * Consulente) e non l'ha ancora attivata viene portato alla pagina di attivazione. È solo una
 * comodità: l'api rifiuta comunque le rotte aziendali (403 `DUE_FATTORI_DA_ATTIVARE`).
 */
export function ObbligoDueFattori() {
  // Solo con dati aggiornati: dopo una creazione/attivazione la cache può essere vecchia.
  const { data, isFetching } = useQuery(querySessione);
  const navigate = useNavigate();
  const daAttivare =
    data && !isFetching ? data.dueFattori.richiesta && !data.dueFattori.attiva : false;

  useEffect(() => {
    if (daAttivare) void navigate({ to: PERCORSO_DUE_FATTORI });
  }, [daAttivare, navigate]);

  return null;
}
