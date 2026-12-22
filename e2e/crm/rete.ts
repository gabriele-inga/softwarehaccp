/**
 * Il browser delle prove passa da qui per arrivare al CRM. Serve a due cose:
 * - ogni prova parte da un indirizzo locale suo (127.x.y.z): i limiti per indirizzo del servizio
 *   (10 attivazioni all'ora, accessi in 15 minuti) restano quelli veri e le prove non si
 *   intralciano;
 * - si vede tutto ciò che il servizio risponde, anche quando la pagina è già cambiata: lo usa il
 *   controllo automatico di `fixture.ts` (errori 5xx, dati che non devono uscire).
 * Le richieste verso qualunque altro indirizzo sono rifiutate e segnate in `estranee`.
 */
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomInt } from 'node:crypto';
import { PORTA_CRM, URL_CRM } from './ambiente.js';

export interface RispostaVista {
  metodo: string;
  percorso: string;
  stato: number;
  corpo: string;
}

export interface Rete {
  /** Indirizzo da dare a Playwright come `proxy.server`. */
  server: string;
  /** Indirizzo da cui il servizio vede arrivare questa prova. */
  indirizzo: string;
  risposte: RispostaVista[];
  estranee: string[];
  /**
   * Percorsi di cui si perde la risposta: il servizio riceve la richiesta e fa il suo lavoro, al
   * browser arriva la pagina d'errore di un intermediario.
   */
  senzaRisposta: string[];
  ferma(): Promise<void>;
}

/** Le letture che la pagina rifà da sola lo dichiarano con questa intestazione (F-358). */
export const eAutomatica = (r: { headers(): Record<string, string> }): boolean =>
  r.headers()['x-crm-automatica'] !== undefined;

/** Una richiesta nata da un gesto: non un controllo, né una lettura rifatta dalla pagina. */
export function eGesto(r: { url(): string; headers(): Record<string, string> }): boolean {
  const { pathname } = new URL(r.url());
  return (
    pathname.startsWith('/api/') &&
    !['/api/novita', '/api/sessione'].includes(pathname) &&
    !eAutomatica(r)
  );
}

/** Un indirizzo locale a caso, lontano da quelli che usa `e2e/server.ts` (127.0.0.x). */
export const indirizzoLocale = (): string =>
  `127.${String(randomInt(20, 250))}.${String(randomInt(0, 256))}.${String(randomInt(1, 255))}`;

export async function avviaRete(): Promise<Rete> {
  const indirizzo = indirizzoLocale();
  const risposte: RispostaVista[] = [];
  const estranee: string[] = [];
  const senzaRisposta: string[] = [];

  const inoltra = (req: IncomingMessage, res: ServerResponse): void => {
    const destinazione = URL.canParse(req.url ?? '') ? new URL(req.url ?? '') : null;
    if (destinazione?.origin !== URL_CRM) {
      estranee.push(req.url ?? '');
      res.writeHead(502).end();
      return;
    }
    const headers = { ...req.headers };
    delete headers['proxy-connection'];
    const percorso = destinazione.pathname + destinazione.search;
    const su = request(
      {
        host: '127.0.0.1',
        port: PORTA_CRM,
        localAddress: indirizzo,
        agent: false,
        method: req.method,
        path: percorso,
        headers,
      },
      (da) => {
        const pezzi: Buffer[] = [];
        da.on('data', (p: Buffer) => pezzi.push(p));
        da.on('end', () => {
          risposte.push({
            metodo: req.method ?? '',
            percorso,
            stato: da.statusCode ?? 0,
            corpo: Buffer.concat(pezzi).toString('utf8'),
          });
        });
        if (senzaRisposta.includes(percorso)) {
          da.on('end', () => {
            res.writeHead(502, { 'content-type': 'text/html' }).end('<h1>Bad Gateway</h1>');
          });
          return;
        }
        res.writeHead(da.statusCode ?? 502, da.rawHeaders);
        da.pipe(res);
      },
    );
    su.on('error', () => res.destroy());
    // Il browser ha rinunciato (pagina cambiata): si chiude anche verso il servizio.
    res.on('close', () => {
      if (!res.writableFinished) su.destroy();
    });
    req.pipe(su);
  };

  const server = createServer(inoltra);
  server.on('connect', (req, sock) => {
    estranee.push(req.url ?? '');
    sock.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
  });
  const porta = await new Promise<number>((risolvi, rifiuta) => {
    server.once('error', rifiuta);
    server.listen(0, '127.0.0.1', () => {
      const a = server.address();
      risolvi(typeof a === 'object' && a ? a.port : 0);
    });
  });
  return {
    server: `http://127.0.0.1:${String(porta)}`,
    indirizzo,
    risposte,
    estranee,
    senzaRisposta,
    ferma: () =>
      new Promise((r) => {
        server.close(() => {
          r();
        });
        server.closeAllConnections();
      }),
  };
}

/** Chiamata diretta al servizio, come la farebbe la pagina: per preparare i dati di una prova. */
export function chiamaCrm(
  percorso: string,
  corpo: unknown,
  indirizzo: string,
): Promise<{ stato: number; corpo: unknown }> {
  const dati = JSON.stringify(corpo);
  return new Promise((risolvi, rifiuta) => {
    const req = request(
      {
        host: '127.0.0.1',
        port: PORTA_CRM,
        localAddress: indirizzo,
        agent: false,
        method: 'POST',
        path: percorso,
        headers: {
          host: new URL(URL_CRM).host,
          origin: URL_CRM,
          'user-agent': 'prove end-to-end del CRM',
          'x-requested-with': 'crm',
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(dati),
        },
      },
      (res) => {
        let testo = '';
        res.setEncoding('utf8');
        res.on('data', (p: string) => (testo += p));
        res.on('end', () => {
          risolvi({ stato: res.statusCode ?? 0, corpo: testo ? JSON.parse(testo) : null });
        });
      },
    );
    req.on('error', rifiuta);
    req.end(dati);
  });
}
