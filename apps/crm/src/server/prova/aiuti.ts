/**
 * F-343: aiuti di prova del servizio del CRM, riusabili dalle prove di questo pacchetto e dai
 * `*.sicurezza.test.ts` di `crm-sicurezza`. Solo per le prove: usano il superutente del cluster
 * di prova (che il CRM in produzione non ha mai) per aprire connessioni «come» `crm_app` e
 * `crm_ops` e per ispezionare le tabelle.
 *
 * Uso tipico:
 *   const s = await creaServizioProva();
 *   const op = await creaOperatoreAttivato(s);
 *   const cookie = await entra(s, op);
 *   const r = await s.chiedi('GET', '/api/sessione', { cookie });
 *   await s.chiudi();
 */
import type {} from '@haccp/db/test/setup-globale';
import { randomBytes } from 'node:crypto';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import postgres from 'postgres';
import { inject } from 'vitest';
import { creaApp, INTESTAZIONE_ANTI_CSRF, type OpzioniApp } from '../app.js';
import type { Messaggio } from '../avvisi.js';
import { creaOperatore, type ContestoComando } from '../comandi/operazioni.js';
import { leggiConfigCrm, type ConfigCrm } from '../config.js';
import { COOKIE_SESSIONE, COOKIE_SFIDA } from '../sessioni.js';
import { codiceIn } from '../totp.js';

/** Origine e `Host` del CRM nelle prove. */
export const ORIGINE_PROVA = 'http://crm.localhost:3200';
export const HOST_PROVA = 'crm.localhost:3200';
/** Il browser «di sempre» delle prove: la sessione è legata a questo `User-Agent` (S-19). */
export const BROWSER_PROVA = 'Mozilla/5.0 (prova CRM)';

/** Ambiente valido del servizio nelle prove (nessun valore vero). */
export function envProva(
  extra: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CRM_URL_PUBBLICO: ORIGINE_PROVA,
    CRM_DATABASE_URL: 'postgres://crm_app@127.0.0.1:5432/haccp_test_crm',
    CRM_SEGRETO: 'segreto-delle-prove-del-crm-lungo-almeno-32',
    CRM_CHIAVE_SEGRETI: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    CRM_AVVISI_EMAIL: 'titolare.uno@example.test,titolare.due@example.test',
    ...extra,
  };
}

export function configProva(extra: Record<string, string | undefined> = {}): ConfigCrm {
  return leggiConfigCrm(envProva(extra));
}

/** Orologio comandato: parte da «adesso» e si sposta solo quando lo dice la prova. */
export interface OrologioProva {
  (): Date;
  avanza(ms: number): void;
  imposta(d: Date): void;
  /** Va all'inizio del prossimo intervallo TOTP di 30 secondi (+1 s): codice nuovo garantito. */
  prossimoCodice(): void;
}

export function orologioProva(inizio: Date = new Date()): OrologioProva {
  let t = inizio.getTime();
  const o = (() => new Date(t)) as OrologioProva;
  o.avanza = (ms) => {
    t += ms;
  };
  o.imposta = (d) => {
    t = d.getTime();
  };
  o.prossimoCodice = () => {
    t = (Math.floor(t / 30_000) + 1) * 30_000 + 1_000;
  };
  return o;
}

/** URL di amministrazione puntato sul database di prova del CRM. */
export function urlAdminDbProva(): string {
  const { url, urlAdmin } = inject('dbTest');
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  return u.toString();
}

/**
 * Connessione che il database vede aperta dal ruolo indicato (`session_user` compreso): valgono
 * i suoi permessi e il trigger del registro lo riconosce. Una sola connessione.
 */
export async function connessioneCome(
  ruolo: 'crm_app' | 'crm_ops' | 'app_user',
): Promise<postgres.Sql> {
  const sql = postgres(urlAdminDbProva(), {
    max: 1,
    idle_timeout: 0,
    max_lifetime: 0,
    onnotice: () => undefined,
  });
  await sql.unsafe(`SET SESSION AUTHORIZATION ${ruolo}`);
  return sql;
}

export interface OpzioniRichiestaProva {
  corpo?: unknown;
  /** Cookie da mandare, già nella forma `nome=valore; nome2=valore2`. */
  cookie?: string;
  browser?: string;
  /** Intestazioni in più o al posto di quelle predefinite (`undefined` le toglie). */
  intestazioni?: Record<string, string | undefined>;
  ip?: string;
}

export interface ServizioProva {
  app: FastifyInstance;
  config: ConfigCrm;
  orologio: OrologioProva;
  /** Email «spedite» dal servizio (al posto di SMTP). */
  email: Messaggio[];
  /** Connessione del servizio (`crm_app`). */
  sql: postgres.Sql;
  /** Connessione dei comandi (`crm_ops`). */
  ops: postgres.Sql;
  /** Superutente sul database di prova: solo per preparare e ispezionare. */
  admin: postgres.Sql;
  /** Contesto per chiamare direttamente le operazioni dei comandi. */
  comando: ContestoComando;
  /** Richiesta come la farebbe la pagina: `Host`, `Origin`, anti-CSRF e JSON sulle modifiche. */
  chiedi(metodo: string, url: string, o?: OpzioniRichiestaProva): Promise<LightMyRequestResponse>;
  chiudi(): Promise<void>;
}

const MODIFICHE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function creaServizioProva(
  o: {
    env?: Record<string, string | undefined>;
    orologio?: OrologioProva;
    app?: Partial<Omit<OpzioniApp, 'config' | 'sql'>>;
  } = {},
): Promise<ServizioProva> {
  const config = configProva(o.env);
  const orologio = o.orologio ?? orologioProva();
  const email: Messaggio[] = [];
  const sql = await connessioneCome('crm_app');
  const ops = await connessioneCome('crm_ops');
  const admin = postgres(urlAdminDbProva(), { max: 1, onnotice: () => undefined });
  const app = creaApp({
    config,
    sql,
    orologio,
    postino: (m) => {
      email.push(m);
      return Promise.resolve();
    },
    atteseAvvisi: [0, 0],
    ...o.app,
  });
  await app.ready();
  const chiedi = (metodo: string, url: string, r: OpzioniRichiestaProva = {}) => {
    const headers: Record<string, string> = {
      host: HOST_PROVA,
      'user-agent': r.browser ?? BROWSER_PROVA,
    };
    if (MODIFICHE.has(metodo)) {
      headers.origin = ORIGINE_PROVA;
      headers[INTESTAZIONE_ANTI_CSRF.nome] = INTESTAZIONE_ANTI_CSRF.valore;
      headers['content-type'] = 'application/json';
    }
    if (r.cookie) headers.cookie = r.cookie;
    for (const [k, v] of Object.entries(r.intestazioni ?? {})) {
      if (v === undefined) Reflect.deleteProperty(headers, k);
      else headers[k] = v;
    }
    const conCorpo = MODIFICHE.has(metodo);
    return app.inject({
      method: metodo as 'GET',
      url,
      headers,
      ...(r.ip ? { remoteAddress: r.ip } : {}),
      ...(conCorpo
        ? { payload: typeof r.corpo === 'string' ? r.corpo : JSON.stringify(r.corpo ?? {}) }
        : {}),
    });
  };
  return {
    app,
    config,
    orologio,
    email,
    sql,
    ops,
    admin,
    comando: { sql: ops, origine: config.origine, lanciatoDa: 'prova', adesso: orologio },
    chiedi,
    chiudi: async () => {
      await app.close();
      await app.avvisi.finiti();
      await Promise.all([sql.end(), ops.end(), admin.end()]);
    },
  };
}

/** Email nuova per ogni prova: il registro non si svuota mai, quindi niente nomi ripetuti. */
export function emailProva(prefisso = 'operatore'): string {
  return `${prefisso}.${randomBytes(5).toString('hex')}@example.test`;
}

/** Indirizzo casuale della rete di documentazione (RFC 5737), per i limiti per indirizzo. */
export function indirizzoProva(): string {
  const b = randomBytes(2);
  return `198.51.${String(b[0] ?? 0)}.${String(((b[1] ?? 0) % 254) + 1)}`;
}

/** Password lunga e casuale, accettata dalle regole (≥ 15 caratteri, non comune). */
export function passwordProva(): string {
  return `cavallo batteria graffetta ${randomBytes(6).toString('hex')}`;
}

/** Token del collegamento di attivazione (la parte dopo `#`). */
export const tokenDa = (collegamento: string): string =>
  collegamento.slice(collegamento.indexOf('#') + 1);

/** Valore di un cookie emesso dalla risposta, se c'è. */
export function cookieDa(r: LightMyRequestResponse, nome: string): string | undefined {
  const c = r.cookies.find((x) => x.name === nome);
  return c?.value;
}

export interface OperatoreProva {
  id: string;
  nome: string;
  email: string;
  password: string;
  /** Segreto TOTP in chiaro (base32): solo le prove lo conoscono. */
  segreto: string;
  codiciRecupero: string[];
  /** Codice a 6 cifre valido nell'ora dell'orologio del servizio. */
  codice(): string;
}

/** Crea l'operatore con il comando (ruolo `crm_ops`), come in produzione. Restituisce il token. */
export async function creaOperatoreDaComando(
  s: ServizioProva,
  dati: { nome?: string; email?: string } = {},
): Promise<{ id: string; nome: string; email: string; token: string }> {
  const email = dati.email ?? emailProva();
  const nome = dati.nome ?? 'Operatore di prova';
  // Nelle prove si creano molti operatori: il tetto di produzione (2) si prova a parte.
  const e = await creaOperatore(s.comando, { nome, email, massimoOperatori: 10_000 });
  return { id: e.operatoreId, nome, email, token: tokenDa(e.collegamento) };
}

/**
 * Operatore attivato come farebbe il browser: comando, poi `verifica`, `prepara` e `completa`.
 * Alla fine l'orologio passa al codice successivo, così il primo accesso ha un codice nuovo.
 */
export async function creaOperatoreAttivato(
  s: ServizioProva,
  dati: { nome?: string; email?: string; password?: string; ip?: string } = {},
): Promise<OperatoreProva> {
  const creato = await creaOperatoreDaComando(s, dati);
  const password = dati.password ?? passwordProva();
  // Le rotte di attivazione hanno un limite per indirizzo (10 all'ora): nelle prove ogni
  // attivazione arriva da un indirizzo suo, così il limite resta quello vero.
  const ip = dati.ip ?? indirizzoProva();
  const v = await s.chiedi('POST', '/api/attivazione/verifica', {
    ip,
    corpo: { token: creato.token },
  });
  if (v.statusCode !== 200) throw new Error(`verifica: ${String(v.statusCode)}`);
  const p = await s.chiedi('POST', '/api/attivazione/prepara', {
    ip,
    corpo: { token: creato.token, password },
  });
  if (p.statusCode !== 200) throw new Error(`prepara: ${String(p.statusCode)} ${p.body}`);
  const segreto = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
  const c = await s.chiedi('POST', '/api/attivazione/completa', {
    ip,
    corpo: { token: creato.token, codice: codiceIn(segreto, s.orologio()) },
  });
  if (c.statusCode !== 200) throw new Error(`completa: ${String(c.statusCode)} ${c.body}`);
  s.orologio.prossimoCodice();
  return {
    id: creato.id,
    nome: creato.nome,
    email: creato.email,
    password,
    segreto,
    codiciRecupero: c.json<{ codiciRecupero: string[] }>().codiciRecupero,
    codice: () => codiceIn(segreto, s.orologio()),
  };
}

/** Primo passo dell'accesso: restituisce il cookie della sfida (`nome=valore`). */
export async function primoPasso(
  s: ServizioProva,
  email: string,
  password: string,
  o: OpzioniRichiestaProva = {},
): Promise<{ risposta: LightMyRequestResponse; cookie: string }> {
  const risposta = await s.chiedi('POST', '/api/accesso/password', {
    ...o,
    corpo: { email, password },
  });
  const valore = cookieDa(risposta, COOKIE_SFIDA);
  return { risposta, cookie: valore ? `${COOKIE_SFIDA}=${valore}` : '' };
}

/**
 * Accesso completo con password e codice. Restituisce il cookie di sessione (`nome=valore`) da
 * passare a `chiedi`. Dopo, l'orologio passa al codice successivo (anti-riuso, S-07).
 */
export async function entra(
  s: ServizioProva,
  op: Pick<OperatoreProva, 'email' | 'password' | 'codice'>,
  o: OpzioniRichiestaProva = {},
): Promise<string> {
  const { cookie } = await primoPasso(s, op.email, op.password, o);
  const r = await s.chiedi('POST', '/api/accesso/codice', {
    ...o,
    cookie,
    corpo: { codice: op.codice() },
  });
  if (r.statusCode !== 204) throw new Error(`accesso: ${String(r.statusCode)} ${r.body}`);
  const valore = cookieDa(r, COOKIE_SESSIONE);
  if (!valore) throw new Error('accesso: nessun cookie di sessione');
  s.orologio.prossimoCodice();
  return `${COOKIE_SESSIONE}=${valore}`;
}

/** Righe del registro scritte dopo `dalProgressivo` (per controllare che cosa ha lasciato un'azione). */
export async function registroDopo(
  s: ServizioProva,
  dalProgressivo: number,
): Promise<
  {
    progressivo: number;
    attore: string;
    azione: string;
    esito: string;
    operatore_id: string | null;
    dettagli: Record<string, unknown>;
  }[]
> {
  const righe = await s.admin<
    {
      progressivo: string;
      attore: string;
      azione: string;
      esito: string;
      operatore_id: string | null;
      dettagli: Record<string, unknown>;
    }[]
  >`
    select progressivo, attore, azione, esito, operatore_id, dettagli
    from crm.registro where progressivo > ${dalProgressivo} order by progressivo`;
  return righe.map((r) => ({ ...r, progressivo: Number(r.progressivo) }));
}

/** Ultimo progressivo del registro (0 se vuoto). */
export async function ultimoProgressivo(s: ServizioProva): Promise<number> {
  const [r] = await s.admin<{ p: string | null }[]>`select max(progressivo) as p from crm.registro`;
  return Number(r?.p ?? 0);
}
