/**
 * Storage dei file (F-012): S3 compatibile (qualsiasi S3 UE, docs/04) oppure
 * su disco (`archivio-locale.ts`). Il browser carica e scarica direttamente con URL firmati a scadenza breve; l'api
 * legge l'oggetto solo per verificarlo alla conferma.
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface ArchivioFile {
  /** URL per il PUT diretto; il client deve inviare esattamente `headers`. */
  urlCaricamento(
    chiave: string,
    opzioni: { mime: string; scadenzaSecondi: number },
  ): Promise<{ url: string; headers: Record<string, string> }>;
  /** URL per il GET diretto, con nome e tipo imposti nella risposta (download, non anteprima). */
  urlScaricamento(
    chiave: string,
    opzioni: { nome: string; mime: string; scadenzaSecondi: number },
  ): Promise<string>;
  /**
   * Contenuto dell'oggetto, letto al massimo fino a `massimoByte + 1` byte (oltre, il file non
   * corrisponde comunque a quanto dichiarato). `null` se l'oggetto non esiste.
   */
  leggi(chiave: string, massimoByte: number): Promise<Buffer | null>;
  elimina(chiave: string): Promise<void>;
  /** F-015: lo storage risponde? (controllo di prontezza `/ready`; rifiuta se non raggiungibile). */
  verifica(): Promise<void>;
}

export interface ConfigS3 {
  /** Endpoint raggiunto dall'api (es. `http://storage:8333`). */
  endpoint: string;
  /** Endpoint raggiunto dal browser, usato negli URL firmati (default: `endpoint`). */
  endpointPubblico?: string | undefined;
  regione: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
}

/** `Content-Disposition` con il nome originale (RFC 6266, UTF-8), sempre come allegato. */
export function disposizioneAllegato(nome: string): string {
  const semplice = nome.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `attachment; filename="${semplice}"; filename*=UTF-8''${encodeURIComponent(nome)}`;
}

export function archivioS3(config: ConfigS3): ArchivioFile {
  const opzioni = (endpoint: string) =>
    new S3Client({
      endpoint,
      region: config.regione,
      forcePathStyle: true,
      credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
      // Niente checksum aggiunti di default: negli URL firmati romperebbero il PUT del browser.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  const interno = opzioni(config.endpoint);
  const pubblico = opzioni(config.endpointPubblico ?? config.endpoint);
  const Bucket = config.bucket;

  return {
    async urlCaricamento(chiave, { mime, scadenzaSecondi }) {
      const url = await getSignedUrl(
        pubblico,
        new PutObjectCommand({ Bucket, Key: chiave, ContentType: mime }),
        { expiresIn: scadenzaSecondi, signableHeaders: new Set(['content-type']) },
      );
      return { url, headers: { 'content-type': mime } };
    },
    urlScaricamento(chiave, { nome, mime, scadenzaSecondi }) {
      return getSignedUrl(
        pubblico,
        new GetObjectCommand({
          Bucket,
          Key: chiave,
          ResponseContentDisposition: disposizioneAllegato(nome),
          ResponseContentType: mime,
        }),
        { expiresIn: scadenzaSecondi },
      );
    },
    async leggi(chiave, massimoByte) {
      let risposta;
      try {
        risposta = await interno.send(
          new GetObjectCommand({ Bucket, Key: chiave, Range: `bytes=0-${String(massimoByte)}` }),
        );
      } catch (e) {
        if (e instanceof NoSuchKey) return null;
        throw e;
      }
      if (!risposta.Body) return null;
      return Buffer.from(await risposta.Body.transformToByteArray());
    },
    async elimina(chiave) {
      await interno.send(new DeleteObjectCommand({ Bucket, Key: chiave }));
    },
    async verifica() {
      await interno.send(new HeadBucketCommand({ Bucket }), {
        abortSignal: AbortSignal.timeout(2000),
      });
    },
  };
}
