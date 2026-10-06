/**
 * F-100: scansione antivirus dei file caricati (funzione `antivirus_upload`, piano Pro), fatta
 * dal worker con ClamAV dopo la conferma del caricamento. `n/d` = non richiesta (piano senza la
 * funzione o antivirus non configurato).
 */
import { z } from 'zod';

export const STATI_SCANSIONE = ['n/d', 'in_attesa', 'pulito', 'infetto', 'errore'] as const;
export type StatoScansione = (typeof STATI_SCANSIONE)[number];

export const CODA_SCANSIONE_FILE = 'scansione-file';
export const schemaJobScansione = z.object({ tenantId: z.uuid(), fileId: z.uuid() });
export type JobScansione = z.infer<typeof schemaJobScansione>;
