/** Cambio di stato, piano e funzioni di un'azienda (F-353). */
import { queryOptions } from '@tanstack/react-query';
import * as z from 'zod/mini';
import { PIANI, STATI } from '../pagine/clienti/ricerca.js';
import { richiesta } from './client.js';

const configPiano = z.object({
  funzioni: z.array(z.string()),
  /** `null`: senza limite. */
  sedi: z.nullable(z.int()),
  storageGb: z.nullable(z.number()),
});

/** Di `GET /api/opzioni` solo ciò che serve a preparare un cambio. */
export const schemaOpzioni = z.object({
  passaggi: z.array(
    z.object({
      azione: z.string(),
      /** `null` per piano e funzioni: vale da ogni valore a ogni altro. */
      da: z.nullable(z.string()),
      a: z.nullable(z.string()),
      causale: z.string(),
      /** Le parole esatte che il cliente trova nel suo registro. */
      testo: z.string(),
    }),
  ),
  configPiani: z.object({ base: configPiano, pro: configPiano, enterprise: configPiano }),
});
export type Opzioni = z.infer<typeof schemaOpzioni>;
export type Piano = (typeof PIANI)[number];
export type StatoAzienda = (typeof STATI)[number];
export type Eccezioni = Record<string, boolean>;

/** Ciò che accompagna ogni cambio. */
export interface DatiConferma {
  causale: string;
  motivo: string;
  confermaNome: string;
  codice: string;
}

const stato = z.enum(STATI);
const piano = z.enum(PIANI);
const eccezioni = z.record(z.string(), z.boolean());

/** Oltre questo tempo non si aspetta più: il cambio può essere passato lo stesso, e si rilegge. */
const ATTESA_MASSIMA_MS = 30_000;

const cambio = <T extends z.ZodMiniType>(
  id: string,
  che: 'stato' | 'piano' | 'eccezioni',
  corpo: object,
  valore: T,
) =>
  richiesta(`/aziende/${encodeURIComponent(id)}/${che}`, {
    metodo: 'POST',
    corpo,
    schema: z.object({ prima: valore, dopo: valore }),
    segnale: AbortSignal.timeout(ATTESA_MASSIMA_MS),
  });

/** Ognuna manda anche il valore che la pagina ha mostrato: se non è più quello, il servizio rifiuta. */
export const chiamateCambi = {
  opzioni: (segnale?: AbortSignal) => richiesta('/opzioni', { schema: schemaOpzioni, segnale }),
  stato: (id: string, c: DatiConferma & { statoAttuale: StatoAzienda; nuovoStato: StatoAzienda }) =>
    cambio(id, 'stato', c, stato),
  piano: (id: string, c: DatiConferma & { pianoAttuale: Piano; piano: Piano }) =>
    cambio(id, 'piano', c, piano),
  eccezioni: (
    id: string,
    c: DatiConferma & { eccezioniAttuali: Eccezioni; modifiche: Record<string, boolean | null> },
  ) => cambio(id, 'eccezioni', c, eccezioni),
};

/** Si legge quando si apre un cambio, non con la scheda. */
export const queryOpzioni = queryOptions({
  queryKey: ['opzioni'] as const,
  queryFn: ({ signal }) => chiamateCambi.opzioni(signal),
});
