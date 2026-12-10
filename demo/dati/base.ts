/**
 * Dati demo locali (F-136): tipi, utenti di prova, client dell'api e funzioni di supporto
 * condivise da tutti i file di `demo/dati/`. Mai in produzione.
 */
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import type postgres from 'postgres';
import { codiceTotp } from '../totp.js';

/** Password di tutti gli utenti demo (solo in locale). */
export const PASSWORD_DEMO = 'demo-haccp-2026';

export interface UtenteDemo {
  nome: string;
  cognome: string;
  email: string;
  ruolo: 'admin' | 'responsabile_haccp' | 'consulente' | 'dipendente';
  /** Per chi ha la 2FA (Amministratore e Consulente): chiave per l'app e codici di backup. */
  dueFattori?: { segreto: string; codiciBackup: string[] };
}

export interface DatiDemo {
  tenantId: string;
  sedeId: string;
  password: string;
  utenti: UtenteDemo[];
}

export const UTENTI: Omit<UtenteDemo, 'dueFattori'>[] = [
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

export async function attivaDueFattori(api: Api, cookie: string) {
  const avvio = await api.chiama<{ segreto: string }>(
    'POST',
    '/auth/2fa/attiva',
    undefined,
    cookie,
  );
  const segreto = avvio.corpo.segreto;
  const conferma = await api.chiama<{ codiciBackup: string[] }>(
    'POST',
    '/auth/2fa/conferma',
    { codice: codiceTotp(segreto) },
    cookie,
  );
  return { segreto, codiciBackup: conferma.corpo.codiciBackup };
}

export type DueFattoriDemo = Awaited<ReturnType<typeof attivaDueFattori>>;

/**
 * Stato condiviso dopo il caricamento dei dati HACCP di base: i moduli delle corsie lo usano
 * per aggiungere i propri dati (stessa azienda, stessa sede, stessi utenti).
 */
export interface ContestoDemo {
  sql: postgres.Sql;
  api: Api;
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
  dueFattoriMarco: DueFattoriDemo;
  dueFattoriRossi: DueFattoriDemo;
}
