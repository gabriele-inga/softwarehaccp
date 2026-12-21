import type { QueryClient } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { leggiId } from './identificativo.js';
import { leggiRicerca, type Ricerca } from './pagine/clienti/ricerca.js';
import { leggiParte, PARTE_REGISTRO, type ParteImpostazioni } from './pagine/impostazioni/parti.js';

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
  clienti: { to: '/' },
  promemoria: { to: '/promemoria' },
  impostazioni: { to: '/impostazioni' },
  sicurezza: { to: '/impostazioni', search: { parte: 'sicurezza' } },
  sessioni: { to: '/impostazioni', search: { parte: 'sessioni' } },
  etichette: { to: '/impostazioni', search: { parte: 'etichette' } },
  registro: { to: '/registro' },
  /** Con l'id dell'azienda, che `destinazione` rimette nel suo posto: senza, si va all'elenco. */
  scheda: { to: '/' },
} as const satisfies Record<
  string,
  { to: '/' | '/promemoria' | '/registro' | '/impostazioni'; search?: { parte: ParteImpostazioni } }
>;

/**
 * Il nome della pagina e poi solo ciò che la riguarda: per `clienti` vista, filtri, ordine e pagina
 * dell'elenco, per `scheda` l'id dell'azienda.
 */
export interface Ritorno extends Ricerca {
  da?: keyof typeof RITORNI;
  azienda?: string;
}

/**
 * Legge il ritorno dai parametri di `/accedi`. I filtri passano da `leggiRicerca`, la stessa
 * dell'elenco (valori ammessi, mai il testo cercato), l'id da `leggiId`; con un altro `da` non
 * valgono niente.
 */
export function leggiRitorno(ricerca: Record<string, unknown>): Ritorno {
  const da = (Object.keys(RITORNI) as (keyof typeof RITORNI)[]).find((r) => r === ricerca.da);
  if (da === undefined) return {};
  if (da === 'clienti') return { da, ...leggiRicerca(ricerca) };
  if (da !== 'scheda') return { da };
  const azienda = leggiId(ricerca.azienda);
  return azienda === undefined ? {} : { da, azienda };
}

/** Dove si va dopo l'accesso: la pagina chiesta, se è nell'elenco, altrimenti quella iniziale. */
export function destinazione({ da, azienda, ...filtri }: Ritorno) {
  if (da === 'scheda' && azienda !== undefined) {
    return { to: '/aziende/$id', params: { id: azienda } } as const;
  }
  if (da === undefined || da === 'clienti') return { to: '/', search: filtri } as const;
  return RITORNI[da];
}

/** Il ritorno alla pagina da cui si viene mandati all'accesso, se ci si può tornare. */
export function ritornoDa(luogo: { pathname: string; search: unknown }): Ritorno {
  const ricerca = (luogo.search ?? {}) as Record<string, unknown>;
  if (luogo.pathname === '/') {
    // Senza filtri è la pagina iniziale: ci si arriva comunque.
    const filtri = leggiRicerca(ricerca);
    return Object.keys(filtri).length > 0 ? { da: 'clienti', ...filtri } : {};
  }
  if (luogo.pathname === '/promemoria') return { da: 'promemoria' };
  if (luogo.pathname === '/registro') return { da: 'registro' };
  // Solo l'id, non il periodo o il modulo scelti nella scheda.
  const azienda = leggiId(/^\/aziende\/([^/]+)\/?$/.exec(luogo.pathname)?.[1]);
  if (azienda !== undefined) return { da: 'scheda', azienda };
  if (luogo.pathname !== '/impostazioni') return {};
  // Il registro stava qui: chi ha il vecchio indirizzo ci arriva lo stesso, senza altri parametri.
  if (ricerca.parte === PARTE_REGISTRO) return { da: 'registro' };
  const parte = leggiParte(ricerca.parte);
  return { da: parte === undefined || parte === 'account' ? 'impostazioni' : parte };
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
  const ritorno = motivo === 'scaduta' ? ritornoDa(router.state.location) : {};
  void router
    .navigate({ to: PERCORSO_ACCESSO, search: { motivo, ...ritorno } })
    .then(svuota, svuota);
}
