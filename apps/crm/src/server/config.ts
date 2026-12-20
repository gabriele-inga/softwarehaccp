/**
 * F-343: configurazione del servizio del CRM, solo dall'ambiente (docs/12-crm.md §7.2).
 * Elenco chiuso: una variabile sconosciuta che inizia con `CRM_` ferma l'avvio. Non esiste
 * nessuna variabile che crea account, spegne il secondo fattore, i limiti o i controlli di
 * origine (S-71). Gli errori dicono il nome della variabile, mai il valore (S-67).
 */

/** Tutte e sole le variabili `CRM_` che il servizio accetta. */
export const VARIABILI_CRM = [
  'CRM_HOST',
  'CRM_PORT',
  'CRM_URL_PUBBLICO',
  'CRM_DATABASE_URL',
  'CRM_SEGRETO',
  'CRM_CHIAVE_SEGRETI',
  'CRM_AVVISI_EMAIL',
  'CRM_ANCORE_DIR',
  'CRM_LIMITE_ACCESSI_INDIRIZZO',
] as const;

/** Le altre variabili lette (comuni al programma, ma dal file d'ambiente del CRM). */
export const ALTRE_VARIABILI = ['NODE_ENV', 'LOG_LEVEL', 'SMTP_URL', 'EMAIL_MITTENTE'] as const;

/** Tentativi di accesso per indirizzo in 15 minuti (§6.6). */
export const LIMITE_ACCESSI_PREDEFINITO = 30;
const LIMITE_ACCESSI_MINIMO = 10;
const LIMITE_ACCESSI_MASSIMO = 300;

const INDIRIZZI_LOCALI = new Set(['127.0.0.1', '::1', 'localhost']);
const LIVELLI_LOG = new Set(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);
const SEGNAPOSTO = /DA_COMPILARE/i;

export interface ConfigCrm {
  produzione: boolean;
  host: string;
  porta: number;
  /** Origine scritta nel browser, senza barra finale: decide `Origin`, `Host` e HSTS. */
  origine: string;
  /** Valore ammesso dell'intestazione `Host`. */
  hostAmmesso: string;
  https: boolean;
  dbUrl: string;
  /** Per gli HMAC, sempre con un'etichetta di scopo. */
  segreto: string;
  /** 32 byte: cifra i segreti TOTP. */
  chiaveSegreti: Buffer;
  smtpUrl: string | null;
  mittente: string;
  destinatariAvvisi: string[];
  cartellaAncore: string | null;
  limiteAccessiIndirizzo: number;
  livelloLog: string;
}

class ErroreConfig extends Error {
  constructor(variabile: string, motivo: string) {
    super(`Configurazione del CRM non valida — ${variabile}: ${motivo}`);
    this.name = 'ErroreConfig';
  }
}

function leggiChiave(valore: string): Buffer | null {
  const v = valore.trim();
  if (/^[0-9a-f]{64}$/i.test(v)) return Buffer.from(v, 'hex');
  if (/^[A-Za-z0-9+/_-]{43}=?$/.test(v)) {
    const b = Buffer.from(v.replace(/=$/, ''), 'base64url');
    return b.length === 32 ? b : null;
  }
  return null;
}

/** Legge e valida la configurazione. Lancia `Error` con il nome della variabile sbagliata. */
export function leggiConfigCrm(env: Record<string, string | undefined> = process.env): ConfigCrm {
  const ammesse = new Set<string>(VARIABILI_CRM);
  for (const nome of Object.keys(env)) {
    if (nome.startsWith('CRM_') && !ammesse.has(nome)) {
      throw new ErroreConfig(nome, 'variabile non prevista');
    }
  }
  const produzione = env.NODE_ENV === 'production';
  for (const nome of [...VARIABILI_CRM, ...ALTRE_VARIABILI]) {
    if (SEGNAPOSTO.test(env[nome] ?? '')) throw new ErroreConfig(nome, 'valore segnaposto');
  }
  const obbligatoria = (nome: (typeof VARIABILI_CRM)[number]): string => {
    const v = env[nome]?.trim();
    if (!v) throw new ErroreConfig(nome, 'mancante');
    return v;
  };

  const host = env.CRM_HOST?.trim() || '127.0.0.1';
  if (!INDIRIZZI_LOCALI.has(host)) {
    throw new ErroreConfig('CRM_HOST', 'il servizio ascolta solo su un indirizzo locale');
  }
  const porta = Number(env.CRM_PORT?.trim() || '3200');
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
    throw new ErroreConfig('CRM_PORT', 'porta non valida');
  }

  let url: URL;
  try {
    url = new URL(obbligatoria('CRM_URL_PUBBLICO'));
  } catch (e) {
    if (e instanceof ErroreConfig) throw e;
    throw new ErroreConfig('CRM_URL_PUBBLICO', 'indirizzo non valido');
  }
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.pathname !== '/' ||
    url.search !== '' ||
    url.hash !== '' ||
    url.username !== '' ||
    url.password !== ''
  ) {
    throw new ErroreConfig('CRM_URL_PUBBLICO', 'serve solo protocollo, nome e porta');
  }

  let db: URL;
  try {
    db = new URL(obbligatoria('CRM_DATABASE_URL'));
  } catch (e) {
    if (e instanceof ErroreConfig) throw e;
    throw new ErroreConfig('CRM_DATABASE_URL', 'indirizzo non valido');
  }
  if (!/^postgres(ql)?:$/.test(db.protocol) || decodeURIComponent(db.username) !== 'crm_app') {
    throw new ErroreConfig('CRM_DATABASE_URL', 'deve usare il ruolo crm_app');
  }

  const segreto = obbligatoria('CRM_SEGRETO');
  if (segreto.length < 32) throw new ErroreConfig('CRM_SEGRETO', 'servono almeno 32 caratteri');
  const chiaveSegreti = leggiChiave(obbligatoria('CRM_CHIAVE_SEGRETI'));
  if (!chiaveSegreti) {
    throw new ErroreConfig('CRM_CHIAVE_SEGRETI', 'servono 32 byte in base64 o esadecimale');
  }
  if (segreto === env.CRM_CHIAVE_SEGRETI?.trim()) {
    throw new ErroreConfig('CRM_CHIAVE_SEGRETI', 'deve essere diversa da CRM_SEGRETO');
  }

  const destinatariAvvisi = (env.CRM_AVVISI_EMAIL ?? '')
    .split(',')
    .map((e) => e.trim())
    .filter((e) => e !== '');
  if (destinatariAvvisi.some((e) => !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(e))) {
    throw new ErroreConfig('CRM_AVVISI_EMAIL', 'indirizzi separati da virgola');
  }
  const smtpUrl = env.SMTP_URL?.trim() || null;
  if (smtpUrl && !/^smtps?:\/\//.test(smtpUrl)) {
    throw new ErroreConfig('SMTP_URL', 'deve iniziare con smtp:// o smtps://');
  }
  if (produzione && !smtpUrl) throw new ErroreConfig('SMTP_URL', 'mancante');
  if (produzione && destinatariAvvisi.length === 0) {
    throw new ErroreConfig('CRM_AVVISI_EMAIL', 'mancante');
  }

  const grezzoLimite = env.CRM_LIMITE_ACCESSI_INDIRIZZO?.trim();
  const limite = grezzoLimite ? Number(grezzoLimite) : LIMITE_ACCESSI_PREDEFINITO;
  if (
    !Number.isInteger(limite) ||
    limite < LIMITE_ACCESSI_MINIMO ||
    limite > LIMITE_ACCESSI_MASSIMO
  ) {
    throw new ErroreConfig(
      'CRM_LIMITE_ACCESSI_INDIRIZZO',
      `serve un numero intero tra ${String(LIMITE_ACCESSI_MINIMO)} e ${String(LIMITE_ACCESSI_MASSIMO)}`,
    );
  }
  // In produzione la soglia si può solo stringere (S-20, S-71).
  if (produzione && limite > LIMITE_ACCESSI_PREDEFINITO) {
    throw new ErroreConfig(
      'CRM_LIMITE_ACCESSI_INDIRIZZO',
      `in produzione non può superare ${String(LIMITE_ACCESSI_PREDEFINITO)}`,
    );
  }

  const livelloLog = env.LOG_LEVEL?.trim() || 'info';
  if (!LIVELLI_LOG.has(livelloLog)) throw new ErroreConfig('LOG_LEVEL', 'livello non previsto');

  const cartellaAncore = env.CRM_ANCORE_DIR?.trim() || null;
  if (cartellaAncore && !cartellaAncore.startsWith('/')) {
    throw new ErroreConfig('CRM_ANCORE_DIR', 'serve un percorso assoluto');
  }

  return {
    produzione,
    host,
    porta,
    origine: url.origin,
    hostAmmesso: url.host,
    https: url.protocol === 'https:',
    dbUrl: db.toString(),
    segreto,
    chiaveSegreti,
    smtpUrl,
    mittente: env.EMAIL_MITTENTE?.trim() || 'CRM <noreply@localhost>',
    destinatariAvvisi,
    cartellaAncore,
    limiteAccessiIndirizzo: limite,
    livelloLog,
  };
}
