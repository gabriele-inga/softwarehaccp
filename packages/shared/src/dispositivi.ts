/**
 * Dispositivo condiviso e PIN operatore (F-022, docs/10): tablet abbinato a una sede con un
 * codice monouso; ogni operatore sceglie il proprio nome e digita il PIN (4–6 cifre).
 * I parametri di sicurezza sono tecnici (non HACCP) e marcati come esempi.
 */
import { z } from 'zod';

/** ESEMPIO – parametri tecnici di sicurezza, da rivedere con chi gestisce la piattaforma. */
export const PIN = {
  tentativiMassimi: 5,
  bloccoMinuti: 15,
  durataSessioneOre: 12,
  validitaCodiceMinuti: 15,
} as const;

export const schemaPin = z.string().regex(/^\d{4,6}$/, { error: 'Il PIN è di 4–6 cifre' });

export const schemaNuovoDispositivo = z.object({
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(80),
});

export const schemaDispositivo = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    nome: z.string(),
    stato: z.enum(['da_abbinare', 'abbinato', 'revocato']),
    abbinatoIl: z.iso.datetime({ offset: true }).nullable(),
    ultimoAccessoIl: z.iso.datetime({ offset: true }).nullable(),
  })
  .meta({ id: 'Dispositivo' });
export type Dispositivo = z.infer<typeof schemaDispositivo>;

export const schemaDispositivoCreato = z.object({
  dispositivo: schemaDispositivo,
  /** Da digitare sul tablet: monouso, vale `validitaCodiceMinuti`. */
  codice: z.string(),
  codiceScadeIl: z.iso.datetime({ offset: true }),
});
export const schemaElencoDispositivi = z.object({ dispositivi: z.array(schemaDispositivo) });

export const schemaAbbinamento = z.object({
  codice: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^[A-Z0-9]{8}$/, { error: 'Codice non valido' })),
});

export const schemaDispositivoAbbinato = z.object({
  azienda: z.string(),
  sede: z.string(),
  nome: z.string(),
});

export const schemaOperatori = z.object({
  dispositivo: schemaDispositivoAbbinato,
  operatori: z.array(z.object({ utenteId: z.uuid(), nome: z.string() })),
});

export const schemaLoginPin = z.object({ utenteId: z.uuid(), pin: schemaPin });
export const schemaEsitoLoginPin = z.object({ tenantId: z.uuid(), nome: z.string() });
export const schemaImpostaPin = z.object({ pin: schemaPin });
