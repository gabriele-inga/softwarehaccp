/**
 * Eliminazione degli oggetti dello storage dei file (F-131) dal worker: stessa configurazione
 * dell'api (S3 compatibile con S3_*, altrimenti cartella locale FILE_CARTELLA, F-134).
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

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

/** F-076: scrittura e lettura degli oggetti generati dal worker (PDF, logo per l'intestazione). */
export interface ArchivioWorker {
  scrivi(chiave: string, contenuto: Buffer, mime: string): Promise<void>;
  /** `null` se l'oggetto non esiste. */
  leggi(chiave: string): Promise<Buffer | null>;
}

export function archivioWorker(config: ConfigStorage): ArchivioWorker {
  if (config.tipo === 's3') {
    const client = new S3Client({
      endpoint: config.endpoint,
      region: config.regione,
      forcePathStyle: true,
      credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
    });
    return {
      async scrivi(chiave, contenuto, mime) {
        await client.send(
          new PutObjectCommand({
            Bucket: config.bucket,
            Key: chiave,
            Body: contenuto,
            ContentType: mime,
          }),
        );
      },
      async leggi(chiave) {
        try {
          const r = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: chiave }));
          return r.Body ? Buffer.from(await r.Body.transformToByteArray()) : null;
        } catch (e) {
          if (e instanceof NoSuchKey) return null;
          throw e;
        }
      },
    };
  }
  const radice = resolve(config.cartella ?? CARTELLA_FILE_LOCALI_DEFAULT);
  const percorso = (chiave: string) => {
    if (!CHIAVE.test(chiave)) throw new Error('chiave non valida');
    const p = resolve(radice, chiave);
    if (!p.startsWith(radice + sep)) throw new Error('chiave fuori dalla cartella');
    return p;
  };
  return {
    async scrivi(chiave, contenuto) {
      const p = percorso(chiave);
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, contenuto);
    },
    async leggi(chiave) {
      try {
        return await readFile(percorso(chiave));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw e;
      }
    },
  };
}
