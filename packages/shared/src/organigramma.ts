/**
 * Organigramma e responsabilità (F-227, corsia B): vista generata dagli addetti (F-019), dai
 * Responsabili HACCP in carica (aziendale e per sede) e dal ruolo nell'app dell'utente collegato.
 * Nessun dato nuovo: si aggiorna da solo quando cambiano addetti, nomine o ruoli.
 */
import { z } from 'zod';
import { RUOLI } from './permessi.js';

export const schemaPersonaOrganigramma = z.object({
  addettoId: z.uuid(),
  nome: z.string(),
  mansione: z.string().nullable(),
  /** Ruolo nell'app dell'utente collegato, se è un membro attivo. */
  ruolo: z.enum(RUOLI).nullable(),
});
export type PersonaOrganigramma = z.infer<typeof schemaPersonaOrganigramma>;

export const schemaResponsabileOrganigramma = schemaPersonaOrganigramma.extend({
  /** In carica dal (data locale). */
  dal: z.iso.date(),
});

/** Addetti con la stessa mansione (`null` = mansione non indicata). */
export const schemaGruppoOrganigramma = z.object({
  mansione: z.string().nullable(),
  addetti: z.array(schemaPersonaOrganigramma),
});
export type GruppoOrganigramma = z.infer<typeof schemaGruppoOrganigramma>;

export const schemaOrganigramma = z
  .object({
    /** Giorno a cui si riferisce (addetti attivi e nomine in carica). */
    data: z.iso.date(),
    responsabileAziendale: schemaResponsabileOrganigramma.nullable(),
    sedi: z.array(
      z.object({
        id: z.uuid(),
        nome: z.string(),
        responsabile: schemaResponsabileOrganigramma.nullable(),
        gruppi: z.array(schemaGruppoOrganigramma),
      }),
    ),
    /** Addetti senza una sede assegnata (lavorano per tutta l'azienda). */
    senzaSede: z.array(schemaGruppoOrganigramma),
  })
  .meta({ id: 'Organigramma' });
export type Organigramma = z.infer<typeof schemaOrganigramma>;

/** Parametri dell'export `organigramma`: sedi visibili a chi l'ha chiesto (`null` = tutte). */
export const schemaParametriOrganigramma = z.object({
  sedi: z.array(z.uuid()).nullable(),
});
