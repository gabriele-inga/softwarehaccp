/**
 * Albero di tracciabilità dei lotti fino ai clienti e simulazione di richiamo (F-206).
 * Origine: un lotto di materia prima ricevuto (F-139) o un lotto di produzione (F-204).
 * A monte: lotti consumati (materie prime con fornitore, semilavorati espansi); a valle: lotti di
 * produzione che lo contengono (anche attraverso semilavorati), preparazioni (F-142) e spedizioni
 * ai clienti (F-205). La simulazione è solo un report marcato come tale: non blocca nulla.
 */
import { z } from 'zod';
import { STATI_LOTTO_PRODUZIONE } from './lotti-produzione.js';

export const DIREZIONI_TRACCIABILITA = ['auto', 'monte', 'valle'] as const;
export type DirezioneTracciabilita = (typeof DIREZIONI_TRACCIABILITA)[number];

/** Stato mostrato di un lotto di materia prima. */
export const STATI_LOTTO_MATERIA = ['in_giacenza', 'esaurito', 'bloccato'] as const;
export type StatoLottoMateria = (typeof STATI_LOTTO_MATERIA)[number];

export const schemaOrigineTracciabilita = z.union([
  z.object({ lottoId: z.uuid() }),
  z.object({ lottoProduzioneId: z.uuid() }),
]);

export const schemaFiltriTracciabilita = z.object({
  lottoId: z.uuid().optional(),
  lottoProduzioneId: z.uuid().optional(),
  direzione: z.enum(DIREZIONI_TRACCIABILITA).default('auto'),
  /** Solo per il CSV: intestazione «Simulazione di richiamo». */
  simulazione: z.stringbool().optional(),
});
export type FiltriTracciabilita = z.input<typeof schemaFiltriTracciabilita>;

export const schemaRisultatoRicercaLotti = z.object({
  lottiMateria: z.array(
    z.object({
      id: z.uuid(),
      codice: z.string(),
      materia: z.string(),
      fornitore: z.string().nullable(),
      ricevutoIl: z.iso.datetime({ offset: true }),
      scadenza: z.iso.date().nullable(),
      stato: z.enum(STATI_LOTTO_MATERIA),
    }),
  ),
  lottiProduzione: z.array(
    z.object({
      id: z.uuid(),
      codice: z.string(),
      prodotto: z.string(),
      prodottoIl: z.iso.date(),
      scadenza: z.iso.date().nullable(),
      stato: z.enum(STATI_LOTTO_PRODUZIONE),
    }),
  ),
});
export type RisultatoRicercaLotti = z.infer<typeof schemaRisultatoRicercaLotti>;

/** Nodo a monte: lotto consumato (materia prima con fornitore o lotto di produzione). */
export const schemaNodoMonte = z.object({
  tipo: z.enum(['materia', 'produzione']),
  id: z.uuid(),
  /** Lotto di produzione che lo ha consumato (l'origine al primo livello). */
  padreId: z.uuid(),
  livello: z.number(),
  codice: z.string(),
  nome: z.string(),
  fornitore: z.string().nullable(),
  ricevutoIl: z.iso.datetime({ offset: true }).nullable(),
  scadenza: z.iso.date().nullable(),
  quantita: z.number(),
  unita: z.string().nullable(),
  stato: z.string(),
});
export type NodoMonte = z.infer<typeof schemaNodoMonte>;

/** Nodo a valle: lotto di produzione che contiene l'origine (o un suo discendente). */
export const schemaNodoValle = z.object({
  id: z.uuid(),
  /** Lotto (di materia o di produzione) consumato da questo lotto, verso l'origine. */
  padreId: z.uuid(),
  livello: z.number(),
  codice: z.string(),
  prodotto: z.string(),
  prodottoIl: z.iso.date(),
  scadenza: z.iso.date().nullable(),
  quantitaUsata: z.number(),
  stato: z.enum(STATI_LOTTO_PRODUZIONE),
});
export type NodoValle = z.infer<typeof schemaNodoValle>;

export const schemaSpedizioneTracciata = z.object({
  spedizioneId: z.uuid(),
  lottoProduzioneId: z.uuid(),
  codiceLotto: z.string(),
  clienteId: z.uuid(),
  cliente: z.string(),
  citta: z.string().nullable(),
  email: z.string().nullable(),
  telefono: z.string().nullable(),
  speditaIl: z.iso.date(),
  documento: z.string().nullable(),
  quantita: z.number(),
  unita: z.string(),
});
export type SpedizioneTracciata = z.infer<typeof schemaSpedizioneTracciata>;

export const schemaPreparazioneTracciata = z.object({
  id: z.uuid(),
  nome: z.string(),
  lottoInterno: z.string(),
  preparataIl: z.iso.datetime({ offset: true }),
});

export const schemaAlberoTracciabilita = z
  .object({
    origine: z.object({
      tipo: z.enum(['materia', 'produzione']),
      id: z.uuid(),
      codice: z.string(),
      nome: z.string(),
      fornitore: z.string().nullable(),
      data: z.string(),
      scadenza: z.iso.date().nullable(),
      stato: z.string(),
    }),
    direzione: z.enum(['monte', 'valle', 'entrambe']),
    monte: z.array(schemaNodoMonte),
    valle: z.array(schemaNodoValle),
    preparazioni: z.array(schemaPreparazioneTracciata),
    spedizioni: z.array(schemaSpedizioneTracciata),
    riepilogo: z.object({
      lotti: z.array(
        z.object({
          tipo: z.enum(['materia', 'produzione']),
          id: z.uuid(),
          codice: z.string(),
          nome: z.string(),
          stato: z.string(),
          bloccabile: z.boolean(),
        }),
      ),
      clienti: z.array(
        z.object({
          clienteId: z.uuid(),
          cliente: z.string(),
          citta: z.string().nullable(),
          email: z.string().nullable(),
          telefono: z.string().nullable(),
          spedizioni: z.number(),
          quantita: z.array(z.object({ quantita: z.number(), unita: z.string() })),
        }),
      ),
      fornitori: z.array(z.string()),
      quantitaSpedita: z.array(z.object({ quantita: z.number(), unita: z.string() })),
    }),
  })
  .meta({ id: 'AlberoTracciabilita' });
export type AlberoTracciabilita = z.infer<typeof schemaAlberoTracciabilita>;

/**
 * Blocco in un solo passaggio dei lotti coinvolti: i lotti di materia prima diventano «bloccati»,
 * quelli di produzione aperti o rilasciati passano allo stato `bloccato`. Lo sblocco è per lotto.
 */
export const schemaBloccoLotti = z.object({
  lotti: z.array(schemaOrigineTracciabilita).min(1).max(500),
  motivo: z.string().trim().min(1).max(500),
});
export type BloccoLotti = z.input<typeof schemaBloccoLotti>;

export const schemaEsitoBloccoLotti = z.object({
  /** Lotti bloccati ora (gli altri erano già bloccati, richiamati o esauriti). */
  modificati: z.number(),
});

/** Somma delle quantità per unità (le unità diverse non si sommano). */
export function sommaPerUnita(
  righe: readonly { quantita: number; unita: string }[],
): { quantita: number; unita: string }[] {
  const m = new Map<string, number>();
  for (const r of righe) m.set(r.unita, (m.get(r.unita) ?? 0) + r.quantita);
  return [...m.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([unita, q]) => ({ unita, quantita: Math.round(q * 1000) / 1000 }));
}
