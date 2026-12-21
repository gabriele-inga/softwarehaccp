import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { leggiParte, type ParteImpostazioni } from './pagine/impostazioni/parti.js';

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
 * Le pagine a cui si può tornare dopo l'accesso (P-001). Nell'indirizzo di `/accedi` sta solo il
 * nome (`?da=promemoria`), mai un percorso: la destinazione la scrive questo elenco, quindi un
 * collegamento preparato da altri non può portare fuori dal CRM né a una pagina non prevista.
 */
const RITORNI = {
  promemoria: { to: '/promemoria' },
  impostazioni: { to: '/impostazioni' },
  sicurezza: { to: '/impostazioni', search: { parte: 'sicurezza' } },
  sessioni: { to: '/impostazioni', search: { parte: 'sessioni' } },
  registro: { to: '/impostazioni', search: { parte: 'registro' } },
} as const satisfies Record<
  string,
  { to: '/promemoria' | '/impostazioni'; search?: { parte: ParteImpostazioni } }
>;
export type Ritorno = keyof typeof RITORNI;

export function leggiRitorno(valore: unknown): Ritorno | undefined {
  return (Object.keys(RITORNI) as Ritorno[]).find((r) => r === valore);
}

/** Dove si va dopo l'accesso: la pagina chiesta, se è nell'elenco, altrimenti quella iniziale. */
export function destinazione(ritorno: Ritorno | undefined) {
  return ritorno ? RITORNI[ritorno] : ({ to: '/' } as const);
}

/** Il nome della pagina da cui si viene mandati all'accesso, se ci si può tornare. */
export function ritornoDa(luogo: { pathname: string; search: unknown }): Ritorno | undefined {
  if (luogo.pathname === '/promemoria') return 'promemoria';
  if (luogo.pathname !== '/impostazioni') return undefined;
  const parte = leggiParte((luogo.search as { parte?: unknown } | undefined)?.parte);
  return parte === undefined || parte === 'account' ? 'impostazioni' : parte;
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
  // Solo se la sessione è finita da sola: chi esce apposta ricomincia dalla pagina iniziale.
  const da = motivo === 'scaduta' ? ritornoDa(router.state.location) : undefined;
  void router
    .navigate({ to: PERCORSO_ACCESSO, search: { motivo, ...(da ? { da } : {}) } })
    .then(svuota, svuota);
}
