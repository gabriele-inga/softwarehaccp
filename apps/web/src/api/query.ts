/** TanStack Query: client con gestione uniforme degli errori e query condivise tra le pagine. */
import {
  schemaAzienda,
  schemaContesto,
  schemaElencoLocali,
  schemaElencoModelli,
  schemaElencoPunti,
  schemaElencoSedi,
  schemaElencoTemplate,
  schemaModello,
  schemaPunto,
  schemaRispostaMe,
  schemaSede,
} from '@haccp/shared';
import { MutationCache, QueryCache, QueryClient, queryOptions } from '@tanstack/react-query';
import { api } from './client.js';
import { conCopia } from '../offline/riferimenti.js';
import { ErroreApi, mappaErrore, ritentabile } from './errori.js';

const TENTATIVI_MASSIMI = 2;

export interface OpzioniQueryClient {
  /** Chiamata a ogni 401 di sessione (query o mutazione): porta alla pagina di accesso. */
  suNonAutenticato: () => void;
}

export function creaQueryClient({ suNonAutenticato }: OpzioniQueryClient): QueryClient {
  const suErrore = (errore: unknown) => {
    if (mappaErrore(errore).azione === 'accesso') suNonAutenticato();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: suErrore }),
    mutationCache: new MutationCache({ onError: suErrore }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Un 4xx non cambia riprovando: si ritenta solo su rete assente ed errori del server.
        retry: (tentativi, errore) => tentativi < TENTATIVI_MASSIMI && ritentabile(errore),
      },
      // Le mutazioni non si ripetono da sole: il rischio è una doppia registrazione.
      mutations: { retry: false },
    },
  });
}

export const chiaviQuery = {
  me: ['me'] as const,
  /** Sotto `me`: invalidare `me` aggiorna anche questa. */
  sessione: ['me', 'sessione'] as const,
  contesto: (tenantId: string) => ['t', tenantId, 'contesto'] as const,
  azienda: (tenantId: string) => ['t', tenantId, 'azienda'] as const,
  sedi: (tenantId: string) => ['t', tenantId, 'sedi'] as const,
  sede: (tenantId: string, sedeId: string) => ['t', tenantId, 'sedi', sedeId] as const,
  locali: (tenantId: string, sedeId: string) => ['t', tenantId, 'sedi', sedeId, 'locali'] as const,
  punti: (tenantId: string, sedeId: string) => ['t', tenantId, 'sedi', sedeId, 'punti'] as const,
  modelli: (tenantId: string) => ['t', tenantId, 'modelli'] as const,
};

/** Utente della sessione e membership attive. */
export const queryMe = queryOptions({
  queryKey: chiaviQuery.me,
  queryFn: ({ signal }) =>
    conCopia('/me', schemaRispostaMe, () => api.get('/me', schemaRispostaMe, signal)),
  // F-095: senza rete si usa la copia sul dispositivo invece di restare in attesa.
  networkMode: 'always',
});

/**
 * Utente della sessione, se c'è (F-129): senza sessione restituisce `null` invece di un 401,
 * così chi la usa (es. la shell) non porta alla pagina di accesso.
 */
export const querySessione = queryOptions({
  queryKey: chiaviQuery.sessione,
  queryFn: async ({ signal }) => {
    try {
      return await conCopia('/me', schemaRispostaMe, () =>
        api.get('/me', schemaRispostaMe, signal),
      );
    } catch (e) {
      if (e instanceof ErroreApi && e.stato === 401) return null;
      throw e;
    }
  },
  retry: false,
  networkMode: 'always',
});

/** Ruolo, sedi e permessi effettivi nell'azienda `tenantId`. */
export function queryContesto(tenantId: string) {
  return queryOptions({
    queryKey: chiaviQuery.contesto(tenantId),
    queryFn: ({ signal }) => {
      const percorso = `/t/${encodeURIComponent(tenantId)}/contesto`;
      return conCopia(percorso, schemaContesto, () => api.get(percorso, schemaContesto, signal));
    },
    networkMode: 'always',
  });
}

/** F-017: anagrafica dell'azienda. */
export function queryAzienda(tenantId: string) {
  return queryOptions({
    queryKey: chiaviQuery.azienda(tenantId),
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/azienda`, schemaAzienda, signal),
  });
}

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;

/** F-018: sedi dell'ambito (con `archiviate` anche quelle archiviate, se consentito). */
export function querySedi(tenantId: string, archiviate = false) {
  return queryOptions({
    queryKey: [...chiaviQuery.sedi(tenantId), { archiviate }] as const,
    queryFn: ({ signal }) => {
      const percorso = `${t(tenantId)}/sedi${archiviate ? '?archiviate=true' : ''}`;
      return conCopia(percorso, schemaElencoSedi, () =>
        api.get(percorso, schemaElencoSedi, signal),
      );
    },
    networkMode: 'always',
  });
}

export function querySede(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaviQuery.sede(tenantId, sedeId),
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}`, schemaSede, signal),
  });
}

export function queryLocali(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaviQuery.locali(tenantId, sedeId),
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/locali`,
        schemaElencoLocali,
        signal,
      ),
  });
}

/** F-137: punti di controllo della sede (configurazione). */
export function queryPunti(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaviQuery.punti(tenantId, sedeId),
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/punti-controllo`,
        schemaElencoPunti,
        signal,
      ),
  });
}

export function queryPunto(tenantId: string, sedeId: string, puntoId: string) {
  return queryOptions({
    queryKey: [...chiaviQuery.punti(tenantId, sedeId), puntoId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/punti-controllo/${encodeURIComponent(puntoId)}`,
        schemaPunto,
        signal,
      ),
  });
}

export function queryModelli(tenantId: string) {
  return queryOptions({
    queryKey: chiaviQuery.modelli(tenantId),
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/modelli-registro`, schemaElencoModelli, signal),
  });
}

export function queryModello(tenantId: string, modelloId: string) {
  return queryOptions({
    queryKey: [...chiaviQuery.modelli(tenantId), modelloId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/modelli-registro/${encodeURIComponent(modelloId)}`,
        schemaModello,
        signal,
      ),
  });
}

export function queryTemplate(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'template'] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/template-registro`, schemaElencoTemplate, signal),
    staleTime: Infinity,
  });
}
