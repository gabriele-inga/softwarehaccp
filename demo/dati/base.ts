/**
 * Dati demo locali (F-136): tipi, utenti di prova, client dell'api e funzioni di supporto
 * condivise da tutti i file di `demo/dati/`. Mai in produzione.
 */
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import type postgres from 'postgres';

/** Password di tutti gli utenti demo (solo in locale). */
export const PASSWORD_DEMO = 'demo-haccp-2026';

/**
 * F-257: fuso della demo, lo stesso dell'app (`FUSO_ORARIO` di `@haccp/shared`) e del browser
 * degli E2E. Ogni «oggi», «ieri» o «tra n giorni» dei dati demo si calcola qui, mai in UTC
 * (`toISOString().slice(0, 10)`): tra le 23 e mezzanotte UTC a Roma è già il giorno dopo.
 */
export const FUSO_DEMO = 'Europe/Rome';

/** Data `YYYY-MM-DD` di un istante nel fuso della demo. */
export function dataDemo(istante: Date = new Date()): string {
  return istante.toLocaleDateString('sv-SE', { timeZone: FUSO_DEMO });
}

/** Giorno di calendario nel fuso della demo, `delta` giorni dopo oggi (prima se negativo). */
export function giornoDemo(delta = 0, adesso: Date = new Date()): string {
  const [anno, mese, giorno] = dataDemo(adesso).split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(anno, mese - 1, giorno + delta)).toISOString().slice(0, 10);
}

/** Minuti di cui il fuso della demo è avanti rispetto a UTC in un istante (60 o 120 a Roma). */
function scartoMinuti(istante: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: FUSO_DEMO,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(istante)
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<'year' | 'month' | 'day' | 'hour' | 'minute', number>;
  const locale = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((locale - Math.floor(istante.getTime() / 60_000) * 60_000) / 60_000);
}

/** Un'ora di orologio (`ora:minuto`, di giorno) del giorno `delta` rispetto a oggi, come istante. */
export function orarioDemo(delta: number, ora: number, minuto = 0, adesso = new Date()): Date {
  const [anno, mese, giorno] = giornoDemo(delta, adesso).split('-').map(Number) as [
    number,
    number,
    number,
  ];
  const utc = Date.UTC(anno, mese - 1, giorno, ora, minuto);
  // Il cambio d'ora a Roma avviene alle 2–3: a mezzanotte e di giorno lo scarto è questo.
  return new Date(utc - scartoMinuti(new Date(utc)) * 60_000);
}

/** Mezzanotte nel fuso della demo del giorno `delta` rispetto a oggi, come istante. */
export const mezzanotteDemo = (delta = 0, adesso: Date = new Date()): Date =>
  orarioDemo(delta, 0, 0, adesso);

/**
 * Istante `ore` ore fa, ma non prima della mezzanotte di oggi nel fuso della demo: per i dati
 * che devono cadere «oggi» (es. una preparazione di poco fa) anche subito dopo mezzanotte.
 */
export function oreFaOggi(ore: number, adesso: Date = new Date()): string {
  const istante = Math.max(adesso.getTime() - ore * 3_600_000, mezzanotteDemo(0, adesso).getTime());
  return new Date(istante).toISOString();
}

export interface UtenteDemo {
  nome: string;
  cognome: string;
  email: string;
  ruolo: 'admin' | 'responsabile_haccp' | 'consulente' | 'dipendente';
}

export interface DatiDemo {
  tenantId: string;
  sedeId: string;
  password: string;
  utenti: UtenteDemo[];
  /** Inizio del caricamento: il giorno a cui si riferisce lo storico (manca nei file più vecchi). */
  caricatiIl?: string;
}

export const UTENTI: UtenteDemo[] = [
  { nome: 'Marco', cognome: 'Bianchi', email: 'marco@esempio.it', ruolo: 'admin' },
  { nome: 'Giulia', cognome: 'Verdi', email: 'giulia@esempio.it', ruolo: 'responsabile_haccp' },
  { nome: 'Anna', cognome: 'Rossi', email: 'rossi@esempio.it', ruolo: 'consulente' },
  { nome: 'Ahmed', cognome: 'Karim', email: 'ahmed@esempio.it', ruolo: 'dipendente' },
];

export interface OpzioniDatiDemo {
  /** Api in ascolto (es. `http://127.0.0.1:3000`). */
  urlApi: string;
  /** Origine pubblica (AUTH_BASE_URL), inviata come `Origin`. */
  urlWeb: string;
  /** URL superutente del database. */
  urlAdminDb: string;
  /**
   * Vero solo se `urlAdminDb` è il PostgreSQL che la demo ha avviato da sé. `pnpm db:seed:demo` usa
   * un database configurato da fuori: lì non si caricano i dati che sospendono i trigger dell'audit.
   */
  databaseDellaDemo: boolean;
  /** File dove salvare le credenziali (in `.demo/`, ignorato da git). */
  file: string;
}

export class Api {
  constructor(private readonly o: OpzioniDatiDemo) {}

  async chiama<T>(metodo: string, percorso: string, corpo?: unknown, cookie?: string) {
    const res = await fetch(`${this.o.urlApi}/api/v1${percorso}`, {
      method: metodo,
      headers: {
        'x-requested-with': 'haccp',
        origin: this.o.urlWeb,
        ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}),
      },
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    });
    if (!res.ok) {
      throw new Error(`${metodo} ${percorso}: ${String(res.status)} ${await res.text()}`);
    }
    const cookieRisposta = res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0] ?? '')
      .filter((c) => !c.endsWith('='))
      .join('; ');
    const testo = await res.text();
    return { corpo: (testo ? JSON.parse(testo) : undefined) as T, cookie: cookieRisposta };
  }

  /** F-055: caricamento di un file in due fasi (URL firmato, PUT, conferma). */
  async carica(
    t: string,
    cookie: string,
    f: {
      nome: string;
      mime: string;
      contenuto: Buffer;
      funzionalita: string;
      sedeId: string | null;
    },
  ): Promise<string> {
    const avvio = await this.chiama<{
      fileId: string;
      url: string;
      headers: Record<string, string>;
    }>(
      'POST',
      `${t}/file/upload-url`,
      {
        nome: f.nome,
        mime: f.mime,
        dimensione: f.contenuto.length,
        sha256: createHash('sha256').update(f.contenuto).digest('hex'),
        funzionalita: f.funzionalita,
        sedeId: f.sedeId,
      },
      cookie,
    );
    // L'URL punta all'origine pubblica: si passa direttamente all'api.
    const url = new URL(avvio.corpo.url);
    const put = await fetch(`${this.o.urlApi}${url.pathname}${url.search}`, {
      method: 'PUT',
      headers: avvio.corpo.headers,
      body: new Uint8Array(f.contenuto),
    });
    if (!put.ok) throw new Error(`PUT file: ${String(put.status)}`);
    await this.chiama('POST', `${t}/file/${avvio.corpo.fileId}/conferma`, undefined, cookie);
    return avvio.corpo.fileId;
  }
}

/** Un PDF minimo con una riga di testo (solo per la demo). */
export function pdfDemo(testo: string): Buffer {
  const flusso = `BT /F1 14 Tf 60 780 Td (${testo.replace(/[()\\]/g, '')}) Tj ET`;
  const oggetti = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${String(flusso.length)} >>\nstream\n${flusso}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let corpo = '%PDF-1.4\n';
  const posizioni: number[] = [];
  oggetti.forEach((o, i) => {
    posizioni.push(corpo.length);
    corpo += `${String(i + 1)} 0 obj\n${o}\nendobj\n`;
  });
  const xref = corpo.length;
  corpo += `xref\n0 ${String(oggetti.length + 1)}\n0000000000 65535 f \n`;
  for (const p of posizioni) corpo += `${String(p).padStart(10, '0')} 00000 n \n`;
  corpo += `trailer\n<< /Size ${String(oggetti.length + 1)} /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`;
  return Buffer.from(corpo, 'latin1');
}

/**
 * Una planimetria schematica PNG (solo per la demo): pianta grigia con quattro locali e le
 * tre postazioni in rosso. Disegnata pixel per pixel, senza dipendenze.
 */
export function planimetriaDemo(): Buffer {
  const larghezza = 320;
  const altezza = 200;
  const pixel = (x: number, y: number): [number, number, number] => {
    const bordo = x < 4 || y < 4 || x >= larghezza - 4 || y >= altezza - 4;
    const muro = (x >= 158 && x < 162) || (y >= 98 && y < 102 && x < 250);
    if (bordo || muro) return [60, 60, 60];
    for (const [px, py] of [
      [30, 30],
      [30, 170],
      [280, 170],
    ] as const) {
      if ((x - px) ** 2 + (y - py) ** 2 < 64) return [200, 30, 30];
    }
    return [235, 235, 230];
  };
  const righe = Buffer.alloc((larghezza * 3 + 1) * altezza);
  for (let y = 0; y < altezza; y++) {
    const inizio = y * (larghezza * 3 + 1);
    righe[inizio] = 0;
    for (let x = 0; x < larghezza; x++) {
      const [r, g, b] = pixel(x, y);
      righe.set([r, g, b], inizio + 1 + x * 3);
    }
  }
  const crc = (dati: Buffer) => {
    let c = ~0;
    for (const byte of dati) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  };
  const blocco = (tipo: string, dati: Buffer) => {
    const lunghezza = Buffer.alloc(4);
    lunghezza.writeUInt32BE(dati.length);
    const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dati]);
    const controllo = Buffer.alloc(4);
    controllo.writeUInt32BE(crc(corpo));
    return Buffer.concat([lunghezza, corpo, controllo]);
  };
  const intestazione = Buffer.alloc(13);
  intestazione.writeUInt32BE(larghezza, 0);
  intestazione.writeUInt32BE(altezza, 4);
  intestazione.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocco('IHDR', intestazione),
    blocco('IDAT', deflateSync(righe)),
    blocco('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Stato condiviso dopo il caricamento dei dati HACCP di base: i moduli delle corsie lo usano
 * per aggiungere i propri dati (stessa azienda, stessa sede, stessi utenti).
 */
export interface ContestoDemo {
  sql: postgres.Sql;
  /** Vedi `OpzioniDatiDemo.databaseDellaDemo`. */
  databaseDellaDemo: boolean;
  api: Api;
  /** Inizio del caricamento: «oggi» per lo storico, anche se intanto passa la mezzanotte. */
  adesso: Date;
  /** Cookie di sessione per email (marco@, giulia@, rossi@, ahmed@esempio.it). */
  cookie: Map<string, string>;
  /** Id utente per email. */
  id: Map<string, string>;
  tenantId: string;
  /** Prefisso delle rotte dell'azienda: `/t/<tenantId>`. */
  t: string;
  sedeId: string;
  /** Locali della sede per nome (Cucina, Magazzino, Sala, Bar). */
  locali: Map<string, string>;
  /** Fornitori per nome. */
  fornitori: Map<string, string>;
  /** Materie prime per nome. */
  materie: Map<string, string>;
  /** Addetti per nome. */
  addetti: Map<string, string>;
}
