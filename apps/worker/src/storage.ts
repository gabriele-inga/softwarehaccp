/**
 * Eliminazione degli oggetti dello storage dei file (F-131) dal worker: stessa configurazione
 * dell'api (S3 compatibile con S3_*, altrimenti cartella locale FILE_CARTELLA, F-134).
 */
import { rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DeleteObjectCommand, S3Client } from '@aws-sdk/client-s3';

export type EliminaOggetto = (chiave: string) => Promise<void>;

/** Stesso formato delle chiavi dell'api: `t/<tenant>/<file>`. */
const CHIAVE = /^t\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;

/** Cartella di default dell'api: `.file-locali/` nella radice del repository. */
export const CARTELLA_FILE_LOCALI_DEFAULT = fileURLToPath(
  new URL('../../../.file-locali', import.meta.url),
);

export type ConfigStorage =
  | {
      tipo: 's3';
      endpoint: string;
      regione: string;
      bucket: string;
      accessKey: string;
      secretKey: string;
    }
  | { tipo: 'locale'; cartella?: string | undefined };

export function eliminatoreStorage(config: ConfigStorage): EliminaOggetto {
  if (config.tipo === 's3') {
    const client = new S3Client({
      endpoint: config.endpoint,
      region: config.regione,
      forcePathStyle: true,
      credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
    });
    return async (chiave) => {
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: chiave }));
    };
  }
  const radice = resolve(config.cartella ?? CARTELLA_FILE_LOCALI_DEFAULT);
  return async (chiave) => {
    if (!CHIAVE.test(chiave)) throw new Error('chiave non valida');
    const p = resolve(radice, chiave);
    if (!p.startsWith(radice + sep)) throw new Error('chiave fuori dalla cartella');
    await rm(p, { force: true });
  };
}
