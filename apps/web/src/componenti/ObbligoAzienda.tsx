import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { PERCORSO_CREA_AZIENDA } from '../accesso.js';
import { querySessione } from '../api/query.js';

/** F-017: chi ha una sessione ma nessuna azienda viene portato a "Crea la tua azienda". */
export function ObbligoAzienda() {
  // Solo con dati aggiornati: dopo una creazione/attivazione la cache può essere vecchia.
  const { data, isFetching } = useQuery(querySessione);
  const navigate = useNavigate();
  const senzaAziende = data && !isFetching ? data.membership.length === 0 : false;

  useEffect(() => {
    if (senzaAziende) void navigate({ to: PERCORSO_CREA_AZIENDA });
  }, [senzaAziende, navigate]);

  return null;
}
