/**
 * Piani e feature flag per tenant (F-013, docs/11). Ogni piano è un insieme di funzioni e di
 * limiti; `tenant.feature_flags` può accendere o spegnere singole funzioni per un'azienda.
 * Le funzioni del nucleo (MVP) non sono flag: sono sempre incluse.
 */
import { z } from 'zod';

export const PIANI = ['base', 'pro', 'enterprise'] as const;
export type Piano = (typeof PIANI)[number];

/** Funzioni attivabili per piano o per singola azienda (docs/11 "Pro" ed "Enterprise"). */
export const FUNZIONI = [
  'notifiche_push',
  'offline_completo',
  'editor_diagrammi',
  'calendario_attivita',
  'audit_interni',
  'report_avanzati',
  'antivirus_upload',
  'white_label',
  'sso',
  'api_pubblica',
  'accesso_supporto',
  'vista_aggregata_studio',
] as const;
export type Funzione = (typeof FUNZIONI)[number];

export interface Limiti {
  /** Numero massimo di sedi attive; `null` = nessun limite. */
  sedi: number | null;
  /** Spazio massimo per i file, in GB; `null` = nessun limite. */
  storageGb: number | null;
}

export interface ConfigPiano {
  funzioni: readonly Funzione[];
  limiti: Limiti;
}

const PRO: readonly Funzione[] = [
  'notifiche_push',
  'offline_completo',
  'editor_diagrammi',
  'calendario_attivita',
  'audit_interni',
  'report_avanzati',
  'antivirus_upload',
];

// ESEMPIO – da definire (Q-203): funzioni e limiti dei piani sono proposte in attesa della
// decisione commerciale; cambiano qui e solo qui.
export const CONFIG_PIANI: Record<Piano, ConfigPiano> = {
  base: { funzioni: [], limiti: { sedi: 1, storageGb: 5 } },
  pro: { funzioni: PRO, limiti: { sedi: 5, storageGb: 25 } },
  enterprise: {
    funzioni: [
      ...PRO,
      'white_label',
      'sso',
      'api_pubblica',
      'accesso_supporto',
      'vista_aggregata_studio',
    ],
    limiti: { sedi: null, storageGb: null },
  },
};

/**
 * `tenant.feature_flags`: funzione ⇒ `true` (inclusa anche se il piano non la prevede) o
 * `false` (esclusa anche se il piano la prevede). Chiavi sconosciute ignorate.
 */
export const schemaFeatureFlags = z
  .record(z.string(), z.unknown())
  .transform(
    (flag) =>
      Object.fromEntries(
        Object.entries(flag).filter(
          (voce): voce is [Funzione, boolean] =>
            (FUNZIONI as readonly string[]).includes(voce[0]) && typeof voce[1] === 'boolean',
        ),
      ) as Partial<Record<Funzione, boolean>>,
  )
  .catch({});
export type FeatureFlags = z.infer<typeof schemaFeatureFlags>;

/** Piano del tenant: un valore sconosciuto vale come `base` (il più restrittivo). */
export function pianoDi(valore: string | null | undefined): Piano {
  return (PIANI as readonly string[]).includes(valore ?? '') ? (valore as Piano) : 'base';
}

/** Funzioni effettive: quelle del piano, più/meno le eccezioni del tenant. */
export function funzioniEffettive(piano: Piano, flag: FeatureFlags): Funzione[] {
  const incluse = new Set<Funzione>(CONFIG_PIANI[piano].funzioni);
  for (const [f, attiva] of Object.entries(flag) as [Funzione, boolean][]) {
    if (attiva) incluse.add(f);
    else incluse.delete(f);
  }
  return FUNZIONI.filter((f) => incluse.has(f));
}

/** `true` se la funzione è inclusa per l'azienda del contesto (server e client). */
export function haFunzione(ctx: { funzioni: readonly Funzione[] }, funzione: Funzione): boolean {
  return ctx.funzioni.includes(funzione);
}

/** F-132: byte in un GB (limiti di storage del piano). */
export const BYTE_PER_GB = 1024 ** 3;

/** F-132: spazio occupato dai file dell'azienda e limite del piano (`null` = nessun limite). */
export const schemaSpazioFile = z.object({
  usatoByte: z.number().int().min(0),
  limiteByte: z.number().int().nullable(),
});
export type SpazioFile = z.infer<typeof schemaSpazioFile>;
