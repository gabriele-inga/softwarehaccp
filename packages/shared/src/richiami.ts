/**
 * F-244 (corsia A): registro di simulazioni di richiamo, ritiri dal mercato (B2B) e richiami al
 * consumatore della sede. L'albero di tracciabilità (F-206) si salva all'apertura; ritiro e
 * richiamo bloccano i lotti coinvolti (il richiamo porta i lotti prodotti allo stato
 * `richiamato`). Nessun modello di avviso al consumatore né termine verso l'autorità: arrivano
 * solo dopo la ricerca documentata (docs/ricerche/F-244-richiami.md).
 */
import { z } from 'zod';
import { schemaAlberoTracciabilita } from './tracciabilita.js';

export const TIPI_RICHIAMO = ['simulazione', 'ritiro', 'richiamo'] as const;
export type TipoRichiamo = (typeof TIPI_RICHIAMO)[number];

export const schemaDatiRichiamo = z
  .object({
    tipo: z.enum(TIPI_RICHIAMO),
    lottoId: z.uuid().optional(),
    lottoProduzioneId: z.uuid().optional(),
    motivo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(500),
  })
  .refine((d) => (d.lottoId === undefined) !== (d.lottoProduzioneId === undefined), {
    error: 'Indica un solo lotto di origine',
  });
export type DatiRichiamo = z.input<typeof schemaDatiRichiamo>;

export const schemaChiusuraRichiamo = z.object({
  esito: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(2000),
});
export type ChiusuraRichiamo = z.input<typeof schemaChiusuraRichiamo>;

export const schemaVoceRichiamo = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPI_RICHIAMO),
    origineTipo: z.enum(['materia', 'produzione']),
    origineCodice: z.string(),
    motivo: z.string(),
    lottiBloccati: z.number().int(),
    apertoIl: z.iso.datetime({ offset: true }),
    apertoDa: z.string(),
    chiusoIl: z.iso.datetime({ offset: true }).nullable(),
    chiusoDa: z.string().nullable(),
    esito: z.string().nullable(),
    /** Secondi dall'apertura alla chiusura (cronometro della simulazione); `null` se aperto. */
    durataSecondi: z.number().int().nullable(),
  })
  .meta({ id: 'VoceRichiamo' });
export type VoceRichiamo = z.infer<typeof schemaVoceRichiamo>;

export const schemaElencoRichiami = z.object({ richiami: z.array(schemaVoceRichiamo) });

export const schemaDettaglioRichiamo = schemaVoceRichiamo
  .extend({ albero: schemaAlberoTracciabilita })
  .meta({ id: 'DettaglioRichiamo' });
export type DettaglioRichiamo = z.infer<typeof schemaDettaglioRichiamo>;

/** Durata leggibile `h:mm:ss` del cronometro. */
export function durataLeggibile(secondi: number): string {
  const h = Math.floor(secondi / 3600);
  const m = Math.floor((secondi % 3600) / 60);
  const s = secondi % 60;
  return `${String(h)}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
