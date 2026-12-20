import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';

export const PERCORSO_ACCESSO = '/accedi';
export const PERCORSO_ATTIVAZIONE = '/attiva';

/** Perché si arriva alla pagina di accesso: decide la frase mostrata sopra il modulo. */
export const MOTIVI_ACCESSO = [
  'scaduta',
  'uscita',
  'uscita-ovunque',
  'attivato',
  'cambiato',
] as const;
export type MotivoAccesso = (typeof MOTIVI_ACCESSO)[number];

export function leggiMotivo(valore: unknown): MotivoAccesso | undefined {
  return MOTIVI_ACCESSO.find((m) => m === valore);
}

/**
 * Porta alla pagina di accesso e svuota tutto ciò che la pagina aveva in memoria: dopo l'uscita
 * (o una sessione finita) non resta nessun dato dei clienti nel browser.
 */
export function vaiAllAccesso(
  router: AnyRouter,
  queryClient: QueryClient,
  motivo: MotivoAccesso = 'scaduta',
): void {
  const svuota = () => {
    queryClient.clear();
  };
  if (router.state.location.pathname === PERCORSO_ACCESSO) {
    svuota();
    return;
  }
  void router.navigate({ to: PERCORSO_ACCESSO, search: { motivo } }).then(svuota, svuota);
}
