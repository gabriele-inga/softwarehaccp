/**
 * F-344: ricevitore SMTP locale della demo del CRM (docs/12-crm.md §7.5, punto 5). Il servizio
 * del CRM conosce solo `SMTP_URL`: qui arrivano le email di avviso, che si stampano nel terminale
 * e si salvano nella cartella della demo. Scritto con `node:net`, senza dipendenze (C-12): accetta
 * solo connessioni locali, non offre TLS né autenticazione, non inoltra nulla. Mai in produzione.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type Socket } from 'node:net';
import { join } from 'node:path';

export interface EmailRicevuta {
  ricevutaIl: string;
  a: string[];
  oggetto: string;
  testo: string;
}

export interface RicevitoreSmtp {
  porta: number;
  url: string;
  ricevute: EmailRicevuta[];
  ferma(): Promise<void>;
}

/** Testo `quoted-printable` (RFC 2045) in UTF-8. */
function daQuotedPrintable(s: string): string {
  const senzaACapoMorbidi = s.replace(/=\r?\n/g, '');
  const byte: number[] = [];
  for (let i = 0; i < senzaACapoMorbidi.length; i++) {
    const c = senzaACapoMorbidi[i] ?? '';
    const esa = senzaACapoMorbidi.slice(i + 1, i + 3);
    if (c === '=' && /^[0-9A-F]{2}$/i.test(esa)) {
      byte.push(parseInt(esa, 16));
      i += 2;
    } else {
      byte.push(...Buffer.from(c, 'utf8'));
    }
  }
  return Buffer.from(byte).toString('utf8');
}

/** Intestazione con parole codificate (`=?UTF-8?Q?…?=` o `=?UTF-8?B?…?=`, RFC 2047). */
function daIntestazione(v: string): string {
  return v
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?utf-8\?([QB])\?([^?]*)\?=/gi, (_t, tipo: string, dati: string) =>
      tipo.toUpperCase() === 'B'
        ? Buffer.from(dati, 'base64').toString('utf8')
        : daQuotedPrintable(dati.replace(/_/g, ' ')),
    );
}

function leggiMessaggio(grezzo: string): { oggetto: string; testo: string } {
  const separa = grezzo.search(/\r?\n\r?\n/);
  const intestazioni = separa >= 0 ? grezzo.slice(0, separa) : grezzo;
  let corpo = separa >= 0 ? grezzo.slice(separa).replace(/^\r?\n\r?\n/, '') : '';
  const righe = intestazioni.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/);
  const valore = (nome: string) =>
    righe
      .find((r) => r.toLowerCase().startsWith(`${nome}:`))
      ?.slice(nome.length + 1)
      .trim() ?? '';
  const codifica = valore('content-transfer-encoding').toLowerCase();
  if (codifica === 'quoted-printable') corpo = daQuotedPrintable(corpo);
  else if (codifica === 'base64') corpo = Buffer.from(corpo, 'base64').toString('utf8');
  return { oggetto: daIntestazione(valore('subject')), testo: corpo.trimEnd() };
}

export async function avviaRicevitoreSmtp(o: {
  cartella: string;
  /** Stampa ogni email nel terminale. */
  stampa: boolean;
}): Promise<RicevitoreSmtp> {
  mkdirSync(o.cartella, { recursive: true, mode: 0o700 });
  const ricevute: EmailRicevuta[] = [];
  const connessioni = new Set<Socket>();

  const server = createServer((sock) => {
    connessioni.add(sock);
    sock.once('close', () => connessioni.delete(sock));
    sock.setEncoding('utf8');
    const remoto = sock.remoteAddress ?? '';
    if (remoto !== '127.0.0.1' && remoto !== '::1' && remoto !== '::ffff:127.0.0.1') {
      sock.end('554 solo connessioni locali\r\n');
      return;
    }
    let buffer = '';
    let inDati = false;
    let dati: string[] = [];
    let destinatari: string[] = [];
    const rispondi = (r: string) => sock.write(`${r}\r\n`);
    rispondi('220 crm.localhost ESMTP ricevitore della demo');
    sock.on('data', (pezzo: string) => {
      buffer += pezzo;
      if (buffer.length > 2_000_000) {
        sock.destroy();
        return;
      }
      let a: number;
      while ((a = buffer.indexOf('\r\n')) >= 0) {
        const riga = buffer.slice(0, a);
        buffer = buffer.slice(a + 2);
        if (inDati) {
          if (riga === '.') {
            inDati = false;
            const { oggetto, testo } = leggiMessaggio(dati.join('\r\n'));
            const email: EmailRicevuta = {
              ricevutaIl: new Date().toISOString(),
              a: destinatari,
              oggetto,
              testo,
            };
            ricevute.push(email);
            const nome = `${email.ricevutaIl.replace(/[:.]/g, '-')}-${String(ricevute.length)}.json`;
            writeFileSync(join(o.cartella, nome), JSON.stringify(email, null, 2), { mode: 0o600 });
            if (o.stampa) {
              console.log(
                `\n[email del CRM] a: ${destinatari.join(', ')}\n  ${oggetto}\n  ${testo.replace(/\n/g, '\n  ')}\n`,
              );
            }
            dati = [];
            destinatari = [];
            rispondi('250 OK');
          } else {
            dati.push(riga.startsWith('..') ? riga.slice(1) : riga);
          }
          continue;
        }
        const comando = riga.slice(0, 4).toUpperCase();
        if (comando === 'EHLO') rispondi('250-crm.localhost\r\n250 8BITMIME');
        else if (comando === 'HELO') rispondi('250 crm.localhost');
        else if (comando === 'MAIL') {
          destinatari = [];
          rispondi('250 OK');
        } else if (comando === 'RCPT') {
          destinatari.push(/<([^>]*)>/.exec(riga)?.[1] ?? '');
          rispondi('250 OK');
        } else if (comando === 'DATA') {
          inDati = true;
          rispondi('354 fine con <CRLF>.<CRLF>');
        } else if (comando === 'RSET' || comando === 'NOOP') rispondi('250 OK');
        else if (comando === 'QUIT') {
          rispondi('221 arrivederci');
          sock.end();
        } else rispondi('502 comando non previsto');
      }
    });
  });

  const porta = await new Promise<number>((risolvi, rifiuta) => {
    server.once('error', rifiuta);
    server.listen(0, '127.0.0.1', () => {
      const a = server.address();
      risolvi(typeof a === 'object' && a ? a.port : 0);
    });
  });
  return {
    porta,
    url: `smtp://127.0.0.1:${String(porta)}`,
    ricevute,
    ferma: () =>
      new Promise((r) => {
        for (const s of connessioni) s.destroy();
        server.close(() => {
          r();
        });
      }),
  };
}
