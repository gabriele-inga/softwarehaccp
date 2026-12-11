/**
 * Ambiente locale completo senza Docker (F-135): PostgreSQL 16 embedded, migrazioni, api, worker
 * e web (Vite) con configurazione di sviluppo passata dall'ambiente (il `.env` non viene letto).
 * Usato da `pnpm demo` e dagli E2E. Mai in produzione.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createECDH } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout as attendi } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  applicaMigrazioni,
  assicuraDatabase,
  assicuraRuoli,
  ricreaDatabase,
} from '@haccp/db/amministrazione';
import { avviaPgEmbedded } from '@haccp/db/pg-embedded';

export const RADICE = fileURLToPath(new URL('..', import.meta.url));

/** Chiave 2FA di sviluppo (la stessa di `.env.example`): l'api la rifiuta in produzione. */
const CHIAVE_DUE_FATTORI_SVILUPPO = 'c3ZpbHVwcG8tc29sby1ub24tdXNhcmUtaW4tcHJvZC0=';

/**
 * F-094: chiavi VAPID della demo, generate una volta per cartella (`vapid.json`) così le
 * iscrizioni push dei browser restano valide tra un avvio e l'altro.
 */
function chiaviVapidLocali(cartella: string): { pubblica: string; privata: string } {
  const file = join(cartella, 'vapid.json');
  if (existsSync(file))
    return JSON.parse(readFileSync(file, 'utf8')) as { pubblica: string; privata: string };
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const chiavi = {
    pubblica: ecdh.getPublicKey().toString('base64url'),
    privata: ecdh.getPrivateKey().toString('base64url'),
  };
  mkdirSync(cartella, { recursive: true });
  writeFileSync(file, JSON.stringify(chiavi), { mode: 0o600 });
  return chiavi;
}

export interface OpzioniAmbiente {
  /** Cartella di lavoro: dati di PostgreSQL, file caricati, ancore dell'audit. */
  cartella: string;
  /** `true` ⇒ database ricreato da zero (E2E); `false` ⇒ dati conservati (demo). */
  ricreaDb: boolean;
  portaApi: number;
  portaWeb: number;
  /** Avvia anche il worker (email nel terminale, job ricorrenti). */
  worker: boolean;
  /** Livello di log dell'api (`warn` per un terminale leggibile). */
  logApi: string;
  /**
   * F-082: limiti di frequenza sugli accessi (default attivi). Gli E2E li spengono: decine di
   * accessi dallo stesso indirizzo in pochi minuti (i limiti hanno i loro test nell'api).
   */
  limitiAccesso?: boolean;
  /** Eseguita dopo le migrazioni con l'URL superutente del database (es. dati demo). */
  dopoMigrazioni?: (urlAdminDb: string) => Promise<void>;
}

export interface Ambiente {
  urlWeb: string;
  urlAdminDb: string;
  /** Si risolve quando un processo termina da solo (errore): l'ambiente è già fermo. */
  terminato: Promise<void>;
  ferma(): Promise<void>;
}

export function portaLibera(): Promise<number> {
  return new Promise((risolvi, rifiuta) => {
    const srv = createServer();
    srv.once('error', rifiuta);
    srv.listen(0, '127.0.0.1', () => {
      const a = srv.address();
      srv.close(() => {
        risolvi(typeof a === 'object' && a ? a.port : 0);
      });
    });
  });
}

/** `true` se la porta è già usata (es. un `pnpm dev` aperto). */
export function portaOccupata(porta: number): Promise<boolean> {
  return new Promise((risolvi) => {
    const srv = createServer();
    srv.once('error', () => {
      risolvi(true);
    });
    srv.listen(porta, '127.0.0.1', () => {
      srv.close(() => {
        risolvi(false);
      });
    });
  });
}

export async function avviaAmbiente(o: OpzioniAmbiente): Promise<Ambiente> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error("L'ambiente locale non si avvia con NODE_ENV=production");
  }
  for (const porta of [o.portaApi, o.portaWeb]) {
    if (await portaOccupata(porta)) {
      throw new Error(`La porta ${String(porta)} è già in uso (c'è un \`pnpm dev\` aperto?)`);
    }
  }
  const cartellaPg = join(o.cartella, 'pgdata');
  if (o.ricreaDb) rmSync(cartellaPg, { recursive: true, force: true });
  mkdirSync(o.cartella, { recursive: true });

  const portaPg = await portaLibera();
  const pg = await avviaPgEmbedded({
    cartella: cartellaPg,
    porta: portaPg,
    utente: 'postgres',
    password: 'postgres',
    persistente: true,
  });
  const figli: ChildProcess[] = [];
  let chiusura: Promise<void> | null = null;
  let segnalaTerminato: () => void = () => undefined;
  const terminato = new Promise<void>((r) => {
    segnalaTerminato = r;
  });

  const ferma = (): Promise<void> => {
    chiusura ??= (async () => {
      for (const f of figli) if (f.exitCode === null) f.kill('SIGTERM');
      await Promise.race([
        Promise.all(
          figli.map((f) => (f.exitCode === null ? new Promise((r) => f.once('exit', r)) : null)),
        ),
        attendi(5000),
      ]);
      await pg.ferma().catch(() => undefined);
    })();
    return chiusura;
  };

  try {
    const nomeDb = 'haccp_locale';
    const passwordApp = 'app_user_locale';
    const urlAdmin = `postgres://postgres:postgres@127.0.0.1:${String(portaPg)}/postgres`;
    const urlAdminDb = `postgres://postgres:postgres@127.0.0.1:${String(portaPg)}/${nomeDb}`;
    await assicuraRuoli(urlAdmin, passwordApp);
    await (o.ricreaDb ? ricreaDatabase : assicuraDatabase)(urlAdmin, nomeDb);
    await applicaMigrazioni(urlAdmin, nomeDb);
    await o.dopoMigrazioni?.(urlAdminDb);

    const urlWeb = `http://localhost:${String(o.portaWeb)}`;
    const vapid = chiaviVapidLocali(o.cartella);
    // Niente S3 ereditato dall'ambiente: i file vanno su disco.
    const ambienteBase = Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith('S3_')),
    );
    const env: NodeJS.ProcessEnv = {
      ...ambienteBase,
      HACCP_ENV_FILE: '0',
      NODE_ENV: 'development',
      LOG_LEVEL: o.logApi,
      API_HOST: '127.0.0.1',
      API_PORT: String(o.portaApi),
      API_DOCS: 'true',
      LIMITI_ACCESSO: o.limitiAccesso === false ? 'disattivati' : 'attivi',
      DATABASE_URL: `postgres://app_user:${passwordApp}@127.0.0.1:${String(portaPg)}/${nomeDb}`,
      AUTH_SECRET: 'segreto-di-sviluppo-locale-non-usare-in-produzione',
      AUTH_BASE_URL: urlWeb,
      DUE_FATTORI_CHIAVE: CHIAVE_DUE_FATTORI_SVILUPPO,
      FILE_CARTELLA: join(o.cartella, 'file'),
      SMTP_URL: 'console://',
      EMAIL_MITTENTE: 'Registri HACCP <noreply@localhost>',
      ANCORAGGIO_AUDIT_DIR: join(o.cartella, 'ancore-audit'),
      API_PROXY_TARGET: `http://127.0.0.1:${String(o.portaApi)}`,
      // F-094: notifiche push con chiavi di sviluppo (il browser le riceve dai servizi push).
      VAPID_PUBLIC_KEY: vapid.pubblica,
      VAPID_PRIVATE_KEY: vapid.privata,
    };

    const avvia = (cartella: string, argomenti: string[]) => {
      const figlio = spawn(process.execPath, argomenti, {
        cwd: join(RADICE, cartella),
        env,
        stdio: 'inherit',
      });
      figli.push(figlio);
      figlio.once('exit', (codice) => {
        if (chiusura) return;
        console.error(`[locale] ${cartella} terminato (codice ${String(codice)}): chiudo tutto`);
        void ferma().then(segnalaTerminato);
      });
    };

    /** Attende che `url` risponda (massimo un minuto). */
    const pronto = async (url: string, nome: string) => {
      for (let i = 0; ; i++) {
        try {
          if ((await fetch(url)).ok) return;
        } catch {
          // non ancora in ascolto
        }
        if (i > 240 || chiusura) throw new Error(`${nome} non è partito`);
        await attendi(250);
      }
    };

    avvia('apps/api', ['--import', 'tsx', 'src/main.ts']);
    await pronto(`http://127.0.0.1:${String(o.portaApi)}/api/v1/ping`, "l'api");
    if (o.worker) avvia('apps/worker', ['--import', 'tsx', 'src/main.ts']);
    avvia('apps/web', [
      join(RADICE, 'apps/web/node_modules/vite/bin/vite.js'),
      '--port',
      String(o.portaWeb),
      '--strictPort',
    ]);
    await pronto(urlWeb, 'il web');
    return { urlWeb, urlAdminDb, terminato, ferma };
  } catch (e) {
    await ferma();
    throw e;
  }
}
