/**
 * crm-sicurezza, cancello della fase 2: configurazione, avvio e demo
 * (docs/security/threat-crm.md).
 *
 * S-06, S-71 nessuna variabile spegne o allarga una difesa; quelle sconosciute fermano l'avvio
 * S-20 in produzione la soglia per indirizzo si può solo stringere
 * S-39 il servizio parte solo come `crm_app`, mai come app, comandi o superutente
 * S-64 ascolta solo su un indirizzo locale
 * S-67 segnaposto, segreti corti e valori mancanti: errore con il nome, mai con il valore
 * S-72 demo e dati di esempio: mai in produzione, mai su un database che non hanno avviato loro
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crm } from '@haccp/db';
import postgres from 'postgres';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALTRE_VARIABILI,
  leggiConfigCrm,
  LIMITE_ACCESSI_PREDEFINITO,
  VARIABILI_CRM,
} from './config.js';
import { connessioneCome, envProva, urlAdminDbProva } from './prova/aiuti.js';

const RADICE = fileURLToPath(new URL('../../../../', import.meta.url));
const CRM = join(RADICE, 'apps/crm');

/** Ambiente di produzione valido (valori inventati). */
const envProduzione = (extra: Record<string, string | undefined> = {}) =>
  envProva({
    NODE_ENV: 'production',
    SMTP_URL: 'smtp://127.0.0.1:2525',
    CRM_URL_PUBBLICO: 'https://crm.example.test',
    ...extra,
  });

function errore(env: Record<string, string | undefined>): string {
  try {
    leggiConfigCrm(env);
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
  return '';
}

/** File TypeScript sotto una cartella, senza dipendenze né prove. */
function sorgenti(cartella: string): string[] {
  return readdirSync(cartella, { withFileTypes: true }).flatMap((v) => {
    if (v.name === 'node_modules' || v.name === 'dist') return [];
    const percorso = join(cartella, v.name);
    if (v.isDirectory()) return sorgenti(percorso);
    return /\.tsx?$/.test(v.name) && !/\.test\.tsx?$/.test(v.name) ? [percorso] : [];
  });
}

const senzaCommenti = (testo: string) =>
  testo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('S-06, S-71: nessun interruttore che spegne le difese', () => {
  it('l’elenco delle variabili accettate è questo e nessun altro', () => {
    // Una variabile nuova fa fallire la prova: va aggiunta qui solo dopo averla rivista.
    expect([...VARIABILI_CRM, ...ALTRE_VARIABILI].sort()).toEqual([
      'CRM_ANCORE_DIR',
      'CRM_AVVISI_EMAIL',
      'CRM_CHIAVE_SEGRETI',
      'CRM_DATABASE_URL',
      'CRM_HOST',
      'CRM_LIMITE_ACCESSI_INDIRIZZO',
      'CRM_PORT',
      'CRM_SEGRETO',
      'CRM_URL_PUBBLICO',
      'EMAIL_MITTENTE',
      'LOG_LEVEL',
      'NODE_ENV',
      'SMTP_URL',
    ]);
  });

  it('una variabile CRM_ sconosciuta ferma l’avvio, anche vuota e anche fuori produzione', () => {
    for (const nome of [
      'CRM_SENZA_TOTP',
      'CRM_DEMO',
      'CRM_OPERATORE_PASSWORD',
      'CRM_ORIGINI_AMMESSE',
      'CRM_TRUST_PROXY',
      'CRM_OPS_DATABASE_URL',
      'CRM_',
    ]) {
      for (const valore of ['', '0', '1']) {
        expect(errore(envProva({ [nome]: valore })), nome).toContain(`${nome}: variabile`);
        expect(errore(envProduzione({ [nome]: valore })), nome).toContain(`${nome}: variabile`);
      }
    }
  });

  it('il servizio legge l’ambiente solo in config.ts (e i comandi in cli.ts)', () => {
    const lettori = [...sorgenti(join(CRM, 'src')), ...sorgenti(join(CRM, 'scripts'))]
      .filter((f) => /process\.env|import\.meta\.env/.test(senzaCommenti(readFileSync(f, 'utf8'))))
      .map((f) => relative(CRM, f))
      .sort();
    expect(lettori).toEqual(['src/server/comandi/cli.ts', 'src/server/config.ts']);
  });
});

describe('S-20, S-71: soglia per indirizzo', () => {
  it('in produzione si stringe soltanto', () => {
    expect(LIMITE_ACCESSI_PREDEFINITO).toBe(30);
    expect(leggiConfigCrm(envProduzione()).limiteAccessiIndirizzo).toBe(30);
    for (const valore of ['10', '30']) {
      const c = leggiConfigCrm(envProduzione({ CRM_LIMITE_ACCESSI_INDIRIZZO: valore }));
      expect(c.limiteAccessiIndirizzo).toBe(Number(valore));
    }
    for (const valore of ['31', '300', '1e3', '0', '-1', '30.5', 'Infinity', 'NaN', 'no']) {
      expect(errore(envProduzione({ CRM_LIMITE_ACCESSI_INDIRIZZO: valore })), valore).toContain(
        'CRM_LIMITE_ACCESSI_INDIRIZZO',
      );
    }
  });
});

describe('S-39: con chi è collegato il servizio', () => {
  it('la configurazione rifiuta ogni ruolo diverso da crm_app, senza ripetere l’indirizzo', () => {
    for (const ruolo of ['app_user', 'app_owner', 'postgres', 'crm_ops', 'CRM_APP', '']) {
      const m = errore(
        envProva({ CRM_DATABASE_URL: `postgres://${ruolo}:valore-riservato@127.0.0.1/haccp` }),
      );
      expect(m, ruolo).toContain('CRM_DATABASE_URL');
      expect(m).not.toContain('valore-riservato');
    }
  });

  it('anche il database conferma il ruolo: app, comandi e superutente sono rifiutati', async () => {
    for (const ruolo of ['app_user', 'crm_ops'] as const) {
      const sql = await connessioneCome(ruolo);
      try {
        await expect(crm.verificaRuoloCrm(sql, crm.RUOLI_CRM.app), ruolo).rejects.toThrow(
          /deve usare il ruolo crm_app/,
        );
      } finally {
        await sql.end();
      }
    }
    const admin = postgres(urlAdminDbProva(), { max: 1, onnotice: () => undefined });
    try {
      await expect(crm.verificaRuoloCrm(admin, crm.RUOLI_CRM.app)).rejects.toThrow(/crm_app/);
      // Assumere il ruolo con SET ROLE non basta: conta chi ha aperto la connessione.
      await admin.unsafe('set role crm_app');
      await expect(crm.verificaRuoloCrm(admin, crm.RUOLI_CRM.app)).rejects.toThrow(/crm_app/);
    } finally {
      await admin.end();
    }
    const giusta = await connessioneCome('crm_app');
    try {
      await expect(crm.verificaRuoloCrm(giusta, crm.RUOLI_CRM.app)).resolves.toBeUndefined();
    } finally {
      await giusta.end();
    }
  });

  it('il processo vero esce con errore e non stampa né indirizzo né credenziale', () => {
    const avvia = (url: string) =>
      spawnSync(process.execPath, ['--import', 'tsx', 'src/server/main.ts'], {
        cwd: CRM,
        encoding: 'utf8',
        timeout: 45_000,
        env: {
          PATH: process.env.PATH,
          ...envProva({ CRM_DATABASE_URL: url }),
        },
      });
    const app = avvia('postgres://app_user:valore-riservato@127.0.0.1:1/haccp');
    // Ruolo giusto ma database irraggiungibile: il controllo del ruolo non si salta.
    const irraggiungibile = avvia('postgres://crm_app:valore-riservato@127.0.0.1:1/haccp');
    expect(app.status).toBe(1);
    expect(app.stderr).toContain('CRM_DATABASE_URL');
    expect(irraggiungibile.status).toBe(1);
    expect(irraggiungibile.stderr).toContain('non riesce a collegarsi');
    for (const r of [app, irraggiungibile]) {
      expect(r.stdout + r.stderr).not.toMatch(/valore-riservato|postgres:\/\//);
    }
  });

  it('main.ts controlla il ruolo prima di mettersi in ascolto', () => {
    const main = senzaCommenti(readFileSync(join(CRM, 'src/server/main.ts'), 'utf8'));
    expect(main.indexOf('await crm.verificaRuoloCrm(')).toBeGreaterThan(0);
    expect(main.indexOf('.listen(')).toBeGreaterThan(main.indexOf('await crm.verificaRuoloCrm('));
  });

  it('apps/crm non nomina le variabili di connessione del programma', () => {
    for (const f of [...sorgenti(join(CRM, 'src')), ...sorgenti(join(CRM, 'scripts'))]) {
      expect(readFileSync(f, 'utf8'), relative(CRM, f)).not.toMatch(
        /(?<![A-Z_])DATABASE_(ADMIN_)?URL/,
      );
    }
  });
});

describe('S-64: solo indirizzo locale', () => {
  it('ogni altro indirizzo è un errore di configurazione', () => {
    for (const host of ['0.0.0.0', '::', '*', '192.0.2.10', '10.0.0.1', 'crm.example.test']) {
      expect(errore(envProva({ CRM_HOST: host })), host).toContain('CRM_HOST');
      expect(errore(envProduzione({ CRM_HOST: host })), host).toContain('CRM_HOST');
    }
    expect(leggiConfigCrm(envProduzione({ CRM_HOST: undefined })).host).toBe('127.0.0.1');
    expect(leggiConfigCrm(envProduzione({ CRM_HOST: '' })).host).toBe('127.0.0.1');
  });
});

describe('S-67: valori mancanti, segnaposto e segreti deboli', () => {
  it('l’ambiente di produzione di riferimento è valido', () => {
    expect(errore(envProduzione())).toBe('');
  });

  it('ogni variabile obbligatoria mancante o vuota: errore con il suo nome', () => {
    for (const nome of [
      'CRM_URL_PUBBLICO',
      'CRM_DATABASE_URL',
      'CRM_SEGRETO',
      'CRM_CHIAVE_SEGRETI',
      'CRM_AVVISI_EMAIL',
      'SMTP_URL',
    ]) {
      for (const valore of [undefined, '', '   ']) {
        expect(errore(envProduzione({ [nome]: valore })), nome).toContain(`${nome}: mancante`);
      }
    }
  });

  it('un segnaposto in qualunque variabile letta: errore con il nome, mai il valore', () => {
    for (const nome of [...VARIABILI_CRM, ...ALTRE_VARIABILI]) {
      // NODE_ENV con un segnaposto non è «production», ma si ferma lo stesso.
      const m = errore(envProduzione({ [nome]: 'da_compilare-riservato' }));
      expect(m, nome).toContain(nome);
      expect(m, nome).not.toContain('riservato');
    }
  });

  it('segreti corti o malformati: errore con il nome, mai il valore', () => {
    const casi: [string, string][] = [
      ['CRM_SEGRETO', 'r'.repeat(31)],
      ['CRM_CHIAVE_SEGRETI', 'ab'.repeat(31)],
      ['CRM_CHIAVE_SEGRETI', 'zz'.repeat(32)],
      ['CRM_URL_PUBBLICO', 'https://utente:riservato@crm.example.test'],
      ['CRM_URL_PUBBLICO', 'ftp://riservato.example.test'],
      ['SMTP_URL', 'http://utente:riservato@127.0.0.1'],
      ['CRM_AVVISI_EMAIL', 'riservato-senza-chiocciola'],
    ];
    for (const [nome, valore] of casi) {
      const m = errore(envProduzione({ [nome]: valore }));
      expect(m, nome).toContain(nome);
      expect(m, nome).not.toContain(valore);
      expect(m, nome).not.toContain('riservato');
    }
    expect(errore(envProduzione({ CRM_SEGRETO: 'r'.repeat(32) }))).toBe('');
  });
});

describe('S-72: demo e dati di esempio', () => {
  /** Import dal percorso: `demo/` non è una dipendenza del pacchetto e non deve diventarlo. */
  const importa = async (file: string) =>
    (await import(/* @vite-ignore */ pathToFileURL(join(RADICE, 'demo', file)).href)) as Record<
      string,
      (...a: unknown[]) => Promise<unknown>
    >;

  /** Database finto: risponde come il superutente locale e conta le transazioni aperte. */
  const databaseFinto = () => {
    const usi = { transazioni: 0 };
    const sql = Object.assign(
      () => Promise.resolve([{ indirizzo: '127.0.0.1', superutente: 'on' }]),
      {
        begin: () => {
          usi.transazioni += 1;
          return Promise.resolve();
        },
      },
    );
    return { sql, usi };
  };

  it('con NODE_ENV=production si rifiutano tutti gli ingressi, prima di toccare il database', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const ambiente = await importa('ambiente.ts');
    const demo = await importa('crm.ts');
    const dati = await importa('dati/crm.ts');
    const { sql, usi } = databaseFinto();
    const locale = 'postgres://postgres:x@127.0.0.1:1/x';
    await expect(ambiente['avviaAmbiente']?.({})).rejects.toThrow(/NODE_ENV=production/);
    await expect(demo['avviaCrm']?.({ urlAdminDb: locale })).rejects.toThrow(/NODE_ENV=production/);
    await expect(
      dati['seminaCrm']?.({ sql, adesso: new Date(), databaseDellaDemo: true }),
    ).rejects.toThrow(/NODE_ENV=production/);
    await expect(dati['seminaCrmCommerciale']?.(sql, 'x')).rejects.toThrow(/NODE_ENV=production/);
    expect(usi.transazioni).toBe(0);
  });

  it('la demo del CRM rifiuta un database diverso da quello che avvia da sé', async () => {
    const demo = await importa('crm.ts');
    for (const url of [
      'postgres://postgres:x@db.example.test/haccp',
      'postgres://haccp_admin:x@127.0.0.1/haccp',
    ]) {
      await expect(demo['avviaCrm']?.({ urlAdminDb: url }), url).rejects.toThrow(
        /PostgreSQL embedded/,
      );
    }
    for (const f of ['demo/crm.ts', 'demo/dati/crm.ts', 'demo/ambiente.ts']) {
      const testo = senzaCommenti(readFileSync(join(RADICE, f), 'utf8'));
      expect(testo, f).not.toMatch(/process\.env(\.|\[['"])\w*DATABASE/);
    }
  });

  it('un database locale di cui nessuno dichiara l’origine non basta: nessuna transazione (L-12)', async () => {
    // Su un server anche il database vero è locale: `db:seed:demo` lo prende dall'ambiente.
    const dati = await importa('dati/crm.ts');
    const { sql, usi } = databaseFinto();
    for (const dichiarato of [{}, { databaseDellaDemo: false }]) {
      await Promise.resolve(dati['seminaCrm']?.({ sql, adesso: new Date(), ...dichiarato })).catch(
        () => undefined,
      );
      expect(usi.transazioni, JSON.stringify(dichiarato)).toBe(0);
    }
    // La stessa connessione, dichiarata dalla demo, passa: è la dichiarazione a fare la differenza.
    await dati['seminaCrm']?.({ sql, adesso: new Date(), databaseDellaDemo: true });
    expect(usi.transazioni).toBe(1);
    // `db:seed:demo` prende il database dall'ambiente e lo dichiara estraneo.
    const seme = senzaCommenti(readFileSync(join(RADICE, 'demo/seed-dev.ts'), 'utf8'));
    expect(seme).toContain('databaseDellaDemo: false');
    // Primo livello: in quel caso la corsia B salta le aziende del CRM e carica il resto.
    const corsiaB = senzaCommenti(readFileSync(join(RADICE, 'demo/dati/corsia-b.ts'), 'utf8'));
    expect(corsiaB.match(/^.*\bseminaCrm\(.*$/gm)?.map((r) => r.trim())).toEqual([
      'if (ctx.databaseDellaDemo) await seminaCrm(ctx);',
    ]);
  });

  it('il codice che sospende i trigger sta solo in demo/ e nelle prove', () => {
    const trovati = ['apps', 'packages', 'demo', 'e2e']
      .flatMap((c) => sorgenti(join(RADICE, c)))
      .filter((f) => readFileSync(f, 'utf8').includes('session_replication_role'))
      .map((f) => relative(RADICE, f));
    expect(trovati).toEqual(['demo/dati/crm.ts']);
    const migrazioni = join(RADICE, 'packages/db/migrations');
    for (const f of readdirSync(migrazioni).filter((n) => n.endsWith('.sql'))) {
      expect(readFileSync(join(migrazioni, f), 'utf8'), f).not.toContain(
        'session_replication_role',
      );
    }
  });
});
