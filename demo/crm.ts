/**
 * F-344: demo locale del CRM interno (docs/12-crm.md §7.5, S-71, S-72, C-13).
 *
 *   pnpm crm:demo                 programma con le aziende di esempio + CRM collegato
 *   pnpm crm:demo -- --attiva     … e attiva subito i due operatori di prova (password casuali)
 *   pnpm crm:demo -- --sviluppo   pagine servite da Vite (si ricaricano da sole) invece che costruite
 *   pnpm crm:demo:codice          codice a 6 cifre valido adesso per il primo operatore attivato
 *   pnpm crm:demo:codice -- due   … e per il secondo
 *
 * Il servizio del CRM non contiene niente «da demo»: parte con le sue variabili normali, come in
 * produzione. Tutto ciò che è di prova sta qui:
 * - usa solo il PostgreSQL embedded che avvia `avviaAmbiente` (mai un indirizzo dall'ambiente) e
 *   rifiuta `NODE_ENV=production`;
 * - dà credenziali casuali, nuove a ogni avvio, ai ruoli `crm_app` e `crm_ops` di quel database;
 * - crea i due operatori di prova con lo stesso comando della produzione (`crm:operatore-crea`) e
 *   stampa i collegamenti di attivazione;
 * - riceve le email di avviso con un piccolo ricevitore SMTP locale che le stampa.
 * Segreti del servizio e credenziali degli operatori stanno nella cartella della demo (ignorata da
 * git, permessi 600). `pnpm demo:reset` cancella anche questi.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { join } from 'node:path';
import { setTimeout as attendi } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { codiceIn } from '../apps/crm/src/server/totp.js';
import { avviaAmbiente, portaOccupata, RADICE } from './ambiente.js';
import { caricaDatiDemo, descriviDatiDemo } from './dati.js';
import { seminaCrmCommerciale } from './dati/crm.js';
import { indirizzoCrm, porteCrmDemo, porteDemo } from './porte.js';
import { avviaRicevitoreSmtp, type RicevitoreSmtp } from './smtp-crm.js';

const CARTELLA_CRM = join(RADICE, 'apps/crm');
const PAGINA_COSTRUITA = join(CARTELLA_CRM, 'dist/web/index.html');
const VITE = join(CARTELLA_CRM, 'node_modules/vite/bin/vite.js');

/** Destinatari degli avvisi nella demo: domini riservati agli esempi, nessuna casella vera. */
export const AVVISI_DEMO = ['titolare.uno@example.test', 'titolare.due@example.test'];
/**
 * Due, come i titolari: così si vede dal vivo che cosa ha cambiato l'altro (F-356). Il nome del
 * secondo non contiene quello del primo: gli script delle schermate cercano per testo.
 */
export const OPERATORI_DEMO = {
  uno: { nome: 'Operatore di prova', email: 'operatore.demo@example.test' },
  due: { nome: 'Collega di prova', email: 'operatore.demo.due@example.test' },
} as const;
type QualeOperatore = keyof typeof OPERATORI_DEMO;

export interface CredenzialiCrm {
  url: string;
  nome: string;
  email: string;
  password: string;
  /** Chiave del secondo fattore (base32): solo per la demo e le prove. */
  chiave: string;
  codiciRecupero: string[];
}

export interface OpzioniCrm {
  /** URL superutente del database avviato da `avviaAmbiente`: l'unico che la demo usa. */
  urlAdminDb: string;
  /** Cartella della demo (segreti del servizio, email, ancore). */
  cartella: string;
  portaServizio: number;
  /** Porta di Vite per le pagine in sviluppo; `null` ⇒ pagina costruita servita dal servizio. */
  portaWeb: number | null;
  /** Ricostruisce comunque la pagina (`vite build`) prima di partire. */
  ricostruisci?: boolean;
  /** Soglia per indirizzo (10–300, solo fuori produzione sopra 30). */
  limiteAccessiIndirizzo?: number;
  /** Operatori non disattivati al massimo, per il comando di creazione. */
  massimoOperatori?: number;
  livelloLog?: string;
  stampaEmail: boolean;
}

export interface Crm {
  /** Indirizzo da aprire nel browser (`http://crm.localhost:<porta>`). */
  url: string;
  smtp: RicevitoreSmtp;
  /** Crea un operatore con il comando di produzione: restituisce id e collegamento. */
  creaOperatore(nome: string, email: string): Promise<{ id: string; collegamento: string }>;
  /** Nuovo collegamento per un operatore non attivato (comando `crm:password-azzera`). */
  nuovoCollegamento(email: string): Promise<string>;
  /**
   * Attiva un operatore come farebbe il browser: password casuale, codice calcolato dalla chiave.
   * `indirizzo` sceglie l'indirizzo locale di partenza (127.0.0.x): il limite di 10 attivazioni
   * all'ora per indirizzo resta quello vero anche quando la demo ne attiva più d'uno.
   */
  attiva(collegamento: string, indirizzo?: string): Promise<CredenzialiCrm>;
  /** Rifà subito i riepiloghi con il comando di produzione (`crm:riepiloghi-ricalcola`). */
  ricalcola(): Promise<void>;
  terminato: Promise<void>;
  ferma(): Promise<void>;
}

/** Rifiuta ogni database che non sia quello locale avviato dalla demo (S-72, C-13). */
function soloDemoLocale(urlAdminDb: string): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('La demo del CRM non si avvia con NODE_ENV=production');
  }
  const u = new URL(urlAdminDb);
  if (u.hostname !== '127.0.0.1' || u.username !== 'postgres') {
    throw new Error('La demo del CRM usa solo il PostgreSQL embedded che avvia da sé');
  }
}

/** Segreti del servizio della demo: generati la prima volta, poi riletti (il TOTP è cifrato). */
function segretiDemo(cartella: string): { segreto: string; chiave: string } {
  const file = join(cartella, 'crm-segreti.json');
  if (existsSync(file))
    return JSON.parse(readFileSync(file, 'utf8')) as { segreto: string; chiave: string };
  const segreti = {
    segreto: randomBytes(48).toString('base64url'),
    chiave: randomBytes(32).toString('hex'),
  };
  writeFileSync(file, JSON.stringify(segreti), { mode: 0o600 });
  return segreti;
}

/** Credenziali casuali, nuove a ogni avvio, ai due ruoli con accesso del CRM. Solo via SQL. */
async function credenzialiRuoli(urlAdminDb: string): Promise<{ app: string; ops: string }> {
  const sql = postgres(urlAdminDb, { max: 1, onnotice: () => undefined });
  try {
    const credenziali = {
      app: randomBytes(24).toString('base64url'),
      ops: randomBytes(24).toString('base64url'),
    };
    for (const [ruolo, valore] of [
      ['crm_app', credenziali.app],
      ['crm_ops', credenziali.ops],
    ] as const) {
      const [r] = await sql<{ q: string }[]>`
        select format('ALTER ROLE %I WITH LOGIN PASSWORD %L', ${ruolo}::text, ${valore}::text) as q`;
      if (!r) throw new Error('ruolo del CRM non aggiornato');
      await sql.unsafe(r.q);
    }
    return credenziali;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function costruisciPagina(): void {
  console.log('[crm] costruisco le pagine del CRM (vite build)…');
  const r = spawnSync(process.execPath, [VITE, 'build', '--logLevel', 'warn'], {
    cwd: CARTELLA_CRM,
    stdio: 'inherit',
  });
  if (r.status !== 0) throw new Error('Costruzione delle pagine del CRM non riuscita');
}

/** Richiesta HTTP al servizio come la farebbe la pagina (`Host`, `Origin`, anti-CSRF, JSON). */
function chiamaServizio(
  porta: number,
  origine: string,
  percorso: string,
  corpo: unknown,
  indirizzo?: string,
): Promise<{ stato: number; corpo: unknown }> {
  const dati = JSON.stringify(corpo);
  return new Promise((risolvi, rifiuta) => {
    const req = request(
      {
        host: '127.0.0.1',
        port: porta,
        path: percorso,
        method: corpo === undefined ? 'GET' : 'POST',
        ...(indirizzo ? { localAddress: indirizzo } : {}),
        headers: {
          host: new URL(origine).host,
          'user-agent': 'demo del CRM',
          ...(corpo === undefined
            ? {}
            : {
                origin: origine,
                'x-requested-with': 'crm',
                'content-type': 'application/json',
                'content-length': Buffer.byteLength(dati),
              }),
        },
      },
      (res) => {
        let testo = '';
        res.setEncoding('utf8');
        res.on('data', (p: string) => (testo += p));
        res.on('end', () => {
          let letto: unknown;
          try {
            letto = testo ? JSON.parse(testo) : null;
          } catch {
            letto = null;
          }
          risolvi({ stato: res.statusCode ?? 0, corpo: letto });
        });
      },
    );
    req.on('error', rifiuta);
    if (corpo !== undefined) req.write(dati);
    req.end();
  });
}

/** Esegue un comando `crm:*` di produzione, con la conferma digitata. Restituisce l'uscita. */
async function comando(nome: string, argomenti: string[], env: NodeJS.ProcessEnv): Promise<string> {
  const figlio = spawn(process.execPath, ['--import', 'tsx', `scripts/${nome}.ts`, ...argomenti], {
    cwd: CARTELLA_CRM,
    env,
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  let uscita = '';
  figlio.stdout.setEncoding('utf8');
  figlio.stdout.on('data', (p: string) => (uscita += p));
  figlio.stdin.end('CONFERMA\n');
  const codice = await new Promise<number | null>((r) => figlio.once('exit', r));
  if (codice !== 0) {
    throw new Error(`crm:${nome} non riuscito: ${uscita.trim().split('\n').at(-1) ?? ''}`);
  }
  return uscita;
}

const COLLEGAMENTO = /https?:\/\/\S+\/attiva#[A-Za-z0-9_-]{43}/;

export async function avviaCrm(o: OpzioniCrm): Promise<Crm> {
  soloDemoLocale(o.urlAdminDb);
  for (const porta of [o.portaServizio, ...(o.portaWeb === null ? [] : [o.portaWeb])]) {
    if (await portaOccupata(porta)) throw new Error(`La porta ${String(porta)} è già in uso`);
  }
  if (o.portaWeb === null && (o.ricostruisci === true || !existsSync(PAGINA_COSTRUITA))) {
    costruisciPagina();
  }
  mkdirSync(o.cartella, { recursive: true });
  const cartellaAncore = join(o.cartella, 'crm-ancore');
  mkdirSync(cartellaAncore, { recursive: true, mode: 0o750 });
  const segreti = segretiDemo(o.cartella);
  const ruoli = await credenzialiRuoli(o.urlAdminDb);
  const smtp = await avviaRicevitoreSmtp({
    cartella: join(o.cartella, 'crm-email'),
    stampa: o.stampaEmail,
  });

  const db = new URL(o.urlAdminDb);
  const urlRuolo = (ruolo: string, credenziale: string) => {
    const u = new URL(db.toString());
    u.username = ruolo;
    u.password = credenziale;
    return u.toString();
  };
  // L'origine scritta nel browser: il servizio accetta solo quel nome (`Host`, `Origin`).
  const origine = indirizzoCrm(o.portaWeb ?? o.portaServizio);
  const comune: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    ...(process.env.NODE_OPTIONS ? { NODE_OPTIONS: process.env.NODE_OPTIONS } : {}),
    NODE_ENV: 'development',
    CRM_URL_PUBBLICO: origine,
    SMTP_URL: smtp.url,
    EMAIL_MITTENTE: 'CRM veloCCP (demo) <crm@example.test>',
    CRM_AVVISI_EMAIL: AVVISI_DEMO.join(','),
  };
  const envServizio: NodeJS.ProcessEnv = {
    ...comune,
    LOG_LEVEL: o.livelloLog ?? 'warn',
    CRM_HOST: '127.0.0.1',
    CRM_PORT: String(o.portaServizio),
    CRM_DATABASE_URL: urlRuolo('crm_app', ruoli.app),
    CRM_SEGRETO: segreti.segreto,
    CRM_CHIAVE_SEGRETI: segreti.chiave,
    CRM_ANCORE_DIR: cartellaAncore,
    ...(o.limiteAccessiIndirizzo
      ? { CRM_LIMITE_ACCESSI_INDIRIZZO: String(o.limiteAccessiIndirizzo) }
      : {}),
  };
  const envComandi: NodeJS.ProcessEnv = {
    ...comune,
    CRM_OPS_DATABASE_URL: urlRuolo('crm_ops', ruoli.ops),
    CRM_MAX_OPERATORI: String(o.massimoOperatori ?? 2),
    CRM_ANCORE_DIR: cartellaAncore,
  };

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
      await smtp.ferma();
    })();
    return chiusura;
  };
  const avvia = (nome: string, argomenti: string[], env: NodeJS.ProcessEnv) => {
    const figlio = spawn(process.execPath, argomenti, { cwd: CARTELLA_CRM, env, stdio: 'inherit' });
    figli.push(figlio);
    figlio.once('exit', (codice) => {
      if (chiusura) return;
      console.error(`[crm] ${nome} terminato (codice ${String(codice)}): chiudo il CRM`);
      void ferma().then(segnalaTerminato);
    });
  };

  try {
    avvia('servizio del CRM', ['--import', 'tsx', 'src/server/main.ts'], envServizio);
    // Pronto quando risponde: senza sessione `GET /api/sessione` dà 401.
    for (let i = 0; ; i++) {
      try {
        if (
          (await chiamaServizio(o.portaServizio, origine, '/api/sessione', undefined)).stato === 401
        )
          break;
      } catch {
        // non ancora in ascolto
      }
      if (i > 240 || chiusura) throw new Error('Il servizio del CRM non è partito');
      await attendi(250);
    }
    if (o.portaWeb !== null) {
      avvia('pagine del CRM (Vite)', [VITE, '--port', String(o.portaWeb), '--strictPort'], {
        ...process.env,
        CRM_PORTA_WEB: String(o.portaWeb),
        CRM_PROXY_API: `http://127.0.0.1:${String(o.portaServizio)}`,
      });
    }

    const crm: Crm = {
      url: origine,
      smtp,
      terminato,
      ferma,
      ricalcola: async () => {
        await comando('riepiloghi-ricalcola', [], envServizio);
      },
      creaOperatore: async (nome, email) => {
        const uscita = await comando(
          'operatore-crea',
          ['--nome', nome, '--email', email],
          envComandi,
        );
        const collegamento = COLLEGAMENTO.exec(uscita)?.[0];
        if (!collegamento) throw new Error('crm:operatore-crea non ha restituito il collegamento');
        const sql = postgres(o.urlAdminDb, { max: 1, onnotice: () => undefined });
        try {
          const [r] = await sql<
            { id: string }[]
          >`select id from crm.operatore where email = ${email}`;
          if (!r) throw new Error('Operatore non trovato dopo la creazione');
          return { id: r.id, collegamento };
        } finally {
          await sql.end({ timeout: 5 });
        }
      },
      nuovoCollegamento: async (email) => {
        const uscita = await comando('password-azzera', ['--email', email], envComandi);
        const collegamento = COLLEGAMENTO.exec(uscita)?.[0];
        if (!collegamento) throw new Error('crm:password-azzera non ha restituito il collegamento');
        return collegamento;
      },
      attiva: async (collegamento, indirizzo) => {
        const token = collegamento.slice(collegamento.indexOf('#') + 1);
        const passo = (percorso: string, corpo: unknown) =>
          chiamaServizio(o.portaServizio, origine, percorso, corpo, indirizzo);
        const v = await passo('/api/attivazione/verifica', { token });
        if (v.stato !== 200) throw new Error(`Attivazione: verifica ${String(v.stato)}`);
        const { nome } = v.corpo as { nome: string };
        const password = `demo ${randomBytes(12).toString('base64url')} crm`;
        const p = await passo('/api/attivazione/prepara', { token, password });
        if (p.stato !== 200) throw new Error(`Attivazione: prepara ${String(p.stato)}`);
        const sf = (p.corpo as { secondoFattore: { chiave: string; otpauth: string } })
          .secondoFattore;
        const c = await passo('/api/attivazione/completa', {
          token,
          codice: codiceIn(sf.chiave, new Date()),
        });
        if (c.stato !== 200) throw new Error(`Attivazione: completa ${String(c.stato)}`);
        const email = decodeURIComponent(new URL(sf.otpauth).pathname.split(':').at(-1) ?? '');
        return {
          url: origine,
          nome,
          email,
          password,
          chiave: sf.chiave,
          codiciRecupero: (c.corpo as { codiciRecupero: string[] }).codiciRecupero,
        };
      },
    };
    return crm;
  } catch (e) {
    await ferma();
    throw e;
  }
}

/**
 * Operatori di prova della demo: al primo avvio li crea con il comando di produzione e carica i
 * dati commerciali di esempio (che hanno bisogno di un autore). Per ognuno restituisce il
 * collegamento da aprire, oppure `null` se è già attivo.
 */
export async function preparaOperatoriDemo(
  crm: Crm,
  urlAdminDb: string,
): Promise<Record<QualeOperatore, string | null>> {
  const sql = postgres(urlAdminDb, { max: 1, onnotice: () => undefined });
  const prepara = async (quale: QualeOperatore) => {
    const { nome, email } = OPERATORI_DEMO[quale];
    const [o] = await sql<{ id: string; attivo: boolean }[]>`
      select id, (password_hash is not null and totp_attivato_il is not null) as attivo
      from crm.operatore where email = ${email}`;
    if (!o) return crm.creaOperatore(nome, email);
    return { id: o.id, collegamento: o.attivo ? null : await crm.nuovoCollegamento(email) };
  };
  try {
    const uno = await prepara('uno');
    const due = await prepara('due');
    await seminaCrmCommerciale(sql, uno.id);
    return { uno: uno.collegamento, due: due.collegamento };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function descriviCredenziali(quale: QualeOperatore, c: CredenzialiCrm): string {
  return [
    `  Operatore: ${c.nome} <${c.email}>`,
    `  Password:  ${c.password}`,
    `  Chiave dell'app di autenticazione: ${c.chiave}`,
    `  (oppure il codice di adesso con: pnpm crm:demo:codice${quale === 'due' ? ' -- due' : ''})`,
    `  Codici di recupero: ${c.codiciRecupero.join('  ')}`,
  ].join('\n');
}

const FILE_CREDENZIALI = 'crm-credenziali.json';

/** Il primo operatore sta in cima al file, come quando era uno solo; il secondo sotto `due`. */
type FileCredenziali = Partial<CredenzialiCrm> & { due?: CredenzialiCrm };

function leggiCredenziali(cartella: string): Partial<Record<QualeOperatore, CredenzialiCrm>> {
  const file = join(cartella, FILE_CREDENZIALI);
  if (!existsSync(file)) return {};
  const { due, ...uno } = JSON.parse(readFileSync(file, 'utf8')) as FileCredenziali;
  return { ...(uno.chiave ? { uno: uno as CredenzialiCrm } : {}), ...(due ? { due } : {}) };
}

function salvaCredenziali(
  cartella: string,
  c: Partial<Record<QualeOperatore, CredenzialiCrm>>,
): void {
  const contenuto: FileCredenziali = { ...c.uno, ...(c.due ? { due: c.due } : {}) };
  writeFileSync(join(cartella, FILE_CREDENZIALI), JSON.stringify(contenuto, null, 2), {
    mode: 0o600,
  });
}

/** Il codice valido adesso, dal file delle credenziali della demo. */
function stampaCodice(cartella: string, scelta: string[]): void {
  const quale = scelta[0] ?? 'uno';
  if (scelta.length > 1 || (quale !== 'uno' && quale !== 'due')) {
    console.error('Uso: pnpm crm:demo:codice [-- uno | due]');
    process.exit(1);
  }
  const c = leggiCredenziali(cartella)[quale];
  if (!c) {
    console.error('Operatore non attivato dalla demo: avvia `pnpm crm:demo -- --attiva`.');
    process.exit(1);
  }
  const adesso = new Date();
  const mancano = 30 - (Math.floor(adesso.getTime() / 1000) % 30);
  console.log(
    `${codiceIn(c.chiave, adesso)}  (vale ancora ${String(mancano)} s; ogni codice si usa una volta)`,
  );
}

async function principale(argv: string[]): Promise<void> {
  const porte = porteDemo();
  const porteCrm = porteCrmDemo();
  const cartella = join(RADICE, porte.cartella);
  if (argv[0] === 'codice') {
    stampaCodice(
      cartella,
      argv.slice(1).filter((a) => a !== '--'),
    );
    return;
  }
  const attivaSubito = argv.includes('--attiva');
  const sviluppo = argv.includes('--sviluppo');

  const ambiente = await avviaAmbiente({
    cartella,
    ricreaDb: false,
    portaApi: porte.api,
    portaWeb: porte.web,
    worker: true,
    logApi: 'warn',
  });
  writeFileSync(join(cartella, 'stato.json'), JSON.stringify({ urlAdminDb: ambiente.urlAdminDb }));
  let crm: Crm | null = null;
  let chiuso = false;
  // Con Ctrl+C anche i processi figli ricevono il segnale ed escono: vale la prima chiusura.
  const chiudi = (codice: number) => {
    if (chiuso) return;
    chiuso = true;
    void (crm?.ferma() ?? Promise.resolve())
      .then(() => ambiente.ferma())
      .then(() => process.exit(codice));
  };
  process.once('SIGINT', () => chiudi(0));
  process.once('SIGTERM', () => chiudi(0));
  try {
    const dati = await caricaDatiDemo({
      urlApi: `http://127.0.0.1:${String(porte.api)}`,
      urlWeb: ambiente.urlWeb,
      urlAdminDb: ambiente.urlAdminDb,
      databaseDellaDemo: true,
      file: join(cartella, 'credenziali.json'),
    });
    crm = await avviaCrm({
      urlAdminDb: ambiente.urlAdminDb,
      cartella,
      portaServizio: porteCrm.servizio,
      portaWeb: sviluppo ? porteCrm.web : null,
      ricostruisci: argv.includes('--ricostruisci'),
      stampaEmail: true,
    });
    const collegamenti = await preparaOperatoriDemo(crm, ambiente.urlAdminDb);
    const credenziali = leggiCredenziali(cartella);
    const descrizioni: string[] = [];
    for (const quale of ['uno', 'due'] as const) {
      const collegamento = collegamenti[quale];
      const { nome, email } = OPERATORI_DEMO[quale];
      if (collegamento && !attivaSubito) {
        descrizioni.push(
          `  ${nome}: ${email} — da attivare (vale 24 ore, una volta):\n  ${collegamento}`,
        );
        continue;
      }
      if (collegamento) {
        credenziali[quale] = await crm.attiva(collegamento);
        salvaCredenziali(cartella, credenziali);
      }
      const c = credenziali[quale];
      descrizioni.push(c ? descriviCredenziali(quale, c) : `  ${nome} già attivato: ${email}`);
    }
    if (!attivaSubito && (collegamenti.uno ?? collegamenti.due)) {
      descrizioni.push(
        '  Scegli una password di almeno 15 caratteri e collega l’app di autenticazione.',
      );
    }
    if (credenziali.uno ?? credenziali.due) {
      descrizioni.push(`  (credenziali salvate in ${join(porte.cartella, FILE_CREDENZIALI)})`);
    }
    descrizioni.push(
      '  Per usarli insieme: due browser diversi, oppure una finestra normale e una in incognito.',
    );
    console.log(`
══════════════════════════════════════════════════════════════════════
  CRM interno — demo locale pronta
  Apri ${crm.url}  (Chrome, Edge o Firefox: il nome crm.localhost è voluto)
${descrizioni.join('\n\n')}

  Programma: ${ambiente.urlWeb}
${descriviDatiDemo(dati)}

  Le email di avviso del CRM non partono: le trovi stampate qui sotto.
  Ctrl+C per fermare · pnpm demo:reset per cancellare tutti i dati demo
══════════════════════════════════════════════════════════════════════
`);
  } catch (e) {
    console.error(`[crm] demo non avviata: ${e instanceof Error ? e.message : String(e)}`);
    chiudi(1);
    return;
  }
  await Promise.race([ambiente.terminato, crm.terminato]);
  chiudi(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await principale(process.argv.slice(2));
}
