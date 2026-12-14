/**
 * F-245 (corsia A): cruscotto di produzione e tracciabilità della sede. Indicatori, lotti
 * prodotti al giorno negli ultimi 30 giorni e lotti (materie prime e prodotti) in scadenza
 * entro N giorni scelti dall'utente. Nessun valore normativo: la finestra dei giorni è solo
 * un filtro di consultazione.
 */
import { z } from 'zod';
import { aggiungiGiorni } from './lotti-produzione.js';

/** Giorni della finestra degli indicatori e del grafico (lotti e spedizioni "ultimi 30 giorni"). */
export const GIORNI_FINESTRA_PRODUZIONE = 30;
/** Limite tecnico della finestra delle scadenze. */
export const GIORNI_MASSIMI_SCADENZE_CRUSCOTTO = 365;
/** Finestra proposta per le scadenze. ESEMPIO – valore dimostrativo, modificabile dall'utente. */
export const GIORNI_SCADENZE_PROPOSTI = 7;

export const schemaFiltriCruscottoProduzione = z.object({
  giorni: z.coerce
    .number()
    .int()
    .min(0)
    .max(GIORNI_MASSIMI_SCADENZE_CRUSCOTTO)
    .default(GIORNI_SCADENZE_PROPOSTI),
});
export type FiltriCruscottoProduzione = z.infer<typeof schemaFiltriCruscottoProduzione>;

const giorno = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const schemaCruscottoProduzione = z
  .object({
    oggi: giorno,
    dal: giorno,
    giorniScadenze: z.number().int(),
    indicatori: z.object({
      prodottiAttivi: z.number().int(),
      lottiProdotti: z.number().int(),
      spedizioni: z.number().int(),
      lottiMateriaDisponibili: z.number().int(),
      richiamiAperti: z.number().int(),
      lottiBloccati: z.number().int(),
    }),
    lottiAlGiorno: z.array(z.object({ giorno, lotti: z.number().int() })),
    inScadenza: z.array(
      z.object({
        tipo: z.enum(['materia', 'prodotto']),
        id: z.uuid(),
        codice: z.string(),
        nome: z.string(),
        scadenza: giorno,
        residuo: z.number().nullable(),
        unita: z.string().nullable(),
        scaduto: z.boolean(),
      }),
    ),
    /**
     * F-250: materie prime attive della sede sotto la scorta minima decisa dall'azienda (F-241),
     * con giacenza e minimo nella stessa unità. Vuoto se nessun minimo è impostato.
     */
    sottoScorta: z.array(
      z.object({
        materiaPrimaId: z.uuid(),
        materia: z.string(),
        giacenza: z.number(),
        minimo: z.number(),
        unita: z.string(),
        lottiNonConfrontabili: z.number().int(),
      }),
    ),
  })
  .meta({ id: 'CruscottoProduzione' });
export type CruscottoProduzione = z.infer<typeof schemaCruscottoProduzione>;

/** Primo giorno della finestra di `giorni` giorni che termina `oggi` (incluso). */
export const inizioFinestra = (oggi: string, giorni: number) => aggiungiGiorni(oggi, 1 - giorni);

/**
 * Serie giornaliera completa da `dal` a `al` (inclusi): i giorni senza lotti valgono 0, così il
 * grafico non salta i giorni vuoti.
 */
export function serieLottiAlGiorno(
  dal: string,
  al: string,
  conteggi: readonly { giorno: string; lotti: number }[],
): { giorno: string; lotti: number }[] {
  const perGiorno = new Map(conteggi.map((c) => [c.giorno, c.lotti]));
  const serie: { giorno: string; lotti: number }[] = [];
  for (let g = dal; g <= al; g = aggiungiGiorni(g, 1)) {
    serie.push({ giorno: g, lotti: perGiorno.get(g) ?? 0 });
  }
  return serie;
}

/** Scadenza entro la finestra: da oggi a oggi + `giorni`, più i lotti già scaduti con residuo. */
export const scadeEntro = (scadenza: string | null, oggi: string, giorni: number) =>
  scadenza !== null && scadenza <= aggiungiGiorni(oggi, giorni);
