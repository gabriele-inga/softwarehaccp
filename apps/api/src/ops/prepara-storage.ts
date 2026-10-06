/**
 * F-090: prepara lo storage S3 (job `storage-init` della compose di produzione, una tantum a ogni
 * avvio): crea il bucket se manca e attiva il versioning (docs/04) dove il server lo supporta.
 * Funziona con qualsiasi S3 compatibile (SeaweedFS in self-hosting, S3 UE su VPS).
 * Uso: `pnpm --filter @haccp/api ops:prepara-storage` con le variabili S3_* dell'api.
 */
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketVersioningCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { leggiConfigApi } from '../config.js';

const config = leggiConfigApi();
if (config.storage.tipo !== 's3') {
  console.log('Storage locale: niente da preparare.');
  process.exit(0);
}
const s = config.storage;
const client = new S3Client({
  endpoint: s.endpoint,
  region: s.regione,
  forcePathStyle: true,
  credentials: { accessKeyId: s.accessKey, secretAccessKey: s.secretKey },
});

/** Lo storage appena avviato può non rispondere subito: qualche tentativo distanziato. */
async function conTentativi<T>(f: () => Promise<T>, volte = 30): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await f();
    } catch (e) {
      const stato = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (stato !== undefined || i >= volte) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

const esiste = await conTentativi(async () => {
  try {
    await client.send(new HeadBucketCommand({ Bucket: s.bucket }));
    return true;
  } catch (e) {
    const stato = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (stato === 404) return false;
    throw e;
  }
});
if (!esiste) {
  await client.send(new CreateBucketCommand({ Bucket: s.bucket }));
  console.log(`Bucket "${s.bucket}" creato.`);
} else {
  console.log(`Bucket "${s.bucket}" già presente.`);
}
try {
  await client.send(
    new PutBucketVersioningCommand({
      Bucket: s.bucket,
      VersioningConfiguration: { Status: 'Enabled' },
    }),
  );
  console.log('Versioning attivo.');
} catch (e) {
  // Alcuni server S3 compatibili non lo supportano: si avvisa senza fermare l'avvio.
  console.warn(`Versioning non attivato: ${e instanceof Error ? e.message : String(e)}`);
}
