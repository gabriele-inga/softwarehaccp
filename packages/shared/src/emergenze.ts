/**
 * F-209 (corsia A): pulsante di emergenza. Tipi di emergenza dell'azienda (passi, contatti,
 * gravità della NC, ruoli da avvisare, collegamento alla tracciabilità), attivazione in due
 * passaggi, timeline e chiusura. Nessuna procedura precaricata: vedi
 * `docs/ricerche/F-209-emergenze.md`.
 */
import { z } from 'zod';
import { RUOLI } from './permessi.js';

/**
 * Proposte per partire (solo nome e collegamento alla tracciabilità, nessun passo): l'azienda le
 * copia e le adatta. // ESEMPIO – valore dimostrativo, fonte: docs/ricerche/F-209-emergenze.md
 */
export const PROPOSTE_TIPI_EMERGENZA = [
  { nome: 'Guasto del freddo o blackout', tracciabilita: false },
  { nome: 'Sospetta contaminazione o intossicazione', tracciabilita: true },
  { nome: 'Allergene non dichiarato', tracciabilita: true },
  { nome: 'Richiamo di un prodotto', tracciabilita: true },
  { nome: 'Altro', tracciabilita: false },
] as const;

const testoBreve = (max: number) => z.string().trim().min(1).max(max);
const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => v || null);

export const schemaPassoEmergenza = z.object({
  testo: testoBreve(500),
  responsabile: facoltativo(100),
});
export type PassoEmergenza = z.infer<typeof schemaPassoEmergenza>;

export const schemaDatiTipoEmergenza = z.object({
  nome: testoBreve(100),
  descrizione: facoltativo(1000),
  passi: z.array(schemaPassoEmergenza).max(30),
  contatti: facoltativo(2000),
  gravitaId: z.uuid().nullable(),
  ruoliAvviso: z.array(z.enum(RUOLI)).max(RUOLI.length),
  tracciabilita: z.boolean(),
  attivo: z.boolean(),
});
export type DatiTipoEmergenza = z.input<typeof schemaDatiTipoEmergenza>;

export const schemaTipoEmergenza = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    descrizione: z.string().nullable(),
    passi: z.array(z.object({ testo: z.string(), responsabile: z.string().nullable() })),
    contatti: z.string().nullable(),
    gravitaId: z.uuid().nullable(),
    ruoliAvviso: z.array(z.enum(RUOLI)),
    tracciabilita: z.boolean(),
    attivo: z.boolean(),
  })
  .meta({ id: 'TipoEmergenza' });
export type TipoEmergenza = z.infer<typeof schemaTipoEmergenza>;
export const schemaElencoTipiEmergenza = z.object({ tipi: z.array(schemaTipoEmergenza) });

/** Attivazione: il secondo passaggio è la conferma esplicita (anti-pressione accidentale). */
export const schemaAttivazioneEmergenza = z.object({
  tipoId: z.uuid(),
  motivo: testoBreve(500),
  conferma: z.literal(true),
});
export type AttivazioneEmergenza = z.infer<typeof schemaAttivazioneEmergenza>;

export const TIPI_EVENTO_EMERGENZA = ['attivazione', 'passo', 'nota', 'foto', 'chiusura'] as const;
export type TipoEventoEmergenza = (typeof TIPI_EVENTO_EMERGENZA)[number];

/** Evento aggiunto alla timeline: passo fatto, nota o foto (con il file caricato prima). */
export const schemaNuovoEventoEmergenza = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('passo'),
    passo: z.number().int().min(0).max(29),
    testo: facoltativo(2000),
  }),
  z.object({ tipo: z.literal('nota'), testo: testoBreve(2000) }),
  z.object({ tipo: z.literal('foto'), fileId: z.uuid(), testo: facoltativo(2000) }),
]);
export type NuovoEventoEmergenza = z.infer<typeof schemaNuovoEventoEmergenza>;

export const schemaChiusuraEmergenza = z.object({ esito: testoBreve(2000) });
export type ChiusuraEmergenza = z.infer<typeof schemaChiusuraEmergenza>;

export const schemaEventoEmergenza = z.object({
  id: z.uuid(),
  il: z.iso.datetime({ offset: true }),
  utente: z.string(),
  tipo: z.enum(TIPI_EVENTO_EMERGENZA),
  passo: z.number().int().nullable(),
  testo: z.string().nullable(),
  fileId: z.uuid().nullable(),
});
export type EventoEmergenza = z.infer<typeof schemaEventoEmergenza>;

export const schemaVoceEmergenza = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    tipoId: z.uuid(),
    nomeTipo: z.string(),
    motivo: z.string(),
    tracciabilita: z.boolean(),
    ncId: z.uuid().nullable(),
    ncCodice: z.string().nullable(),
    attivataDa: z.string(),
    attivataIl: z.iso.datetime({ offset: true }),
    chiusaDa: z.string().nullable(),
    chiusaIl: z.iso.datetime({ offset: true }).nullable(),
    esito: z.string().nullable(),
    /** Passi segnati come fatti (indici). */
    passiFatti: z.array(z.number().int()),
    numeroPassi: z.number().int(),
  })
  .meta({ id: 'VoceEmergenza' });
export type VoceEmergenza = z.infer<typeof schemaVoceEmergenza>;
export const schemaElencoEmergenze = z.object({ emergenze: z.array(schemaVoceEmergenza) });

export const schemaDettaglioEmergenza = schemaVoceEmergenza
  .extend({
    passi: z.array(z.object({ testo: z.string(), responsabile: z.string().nullable() })),
    contatti: z.string().nullable(),
    eventi: z.array(schemaEventoEmergenza),
  })
  .meta({ id: 'DettaglioEmergenza' });
export type DettaglioEmergenza = z.infer<typeof schemaDettaglioEmergenza>;

/** Indici dei passi segnati come fatti nella timeline (senza doppioni, in ordine). */
export function passiFatti(eventi: readonly { tipo: string; passo: number | null }[]): number[] {
  return [
    ...new Set(eventi.flatMap((e) => (e.tipo === 'passo' && e.passo !== null ? [e.passo] : []))),
  ].sort((a, b) => a - b);
}
