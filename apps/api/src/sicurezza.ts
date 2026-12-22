/**
 * F-082: limiti di frequenza sulle rotte di accesso, blocco temporaneo dell'account dopo troppi
 * login falliti, header di sicurezza su tutte le risposte dell'api.
 *
 * I contatori sono in memoria del processo (una sola istanza dell'api, docs/04): un riavvio li
 * azzera. Tutti i numeri sono parametri tecnici di sicurezza, non valori HACCP.
 */
import { BLOCCO_ACCESSI_ACCOUNT } from '@haccp/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { inviaErrore } from './errori.js';

export interface Limite {
  massimo: number;
  finestraSecondi: number;
}

/** Contatori a finestra fissa per chiave, con pulizia delle finestre scadute. */
export class Limitatore {
  private readonly finestre = new Map<string, { conteggio: number; scadeIl: number }>();

  constructor(private readonly adesso: () => number = Date.now) {}

  private finestra(chiave: string, limite: Limite) {
    const ora = this.adesso();
    let f = this.finestre.get(chiave);
    if (!f || f.scadeIl <= ora) {
      if (this.finestre.size > 50_000) this.pulisci(ora);
      f = { conteggio: 0, scadeIl: ora + limite.finestraSecondi * 1000 };
      this.finestre.set(chiave, f);
    }
    return f;
  }

  /** Conta un evento; se il limite è superato restituisce i secondi da attendere. */
  consuma(chiave: string, limite: Limite): number | null {
    const f = this.finestra(chiave, limite);
    f.conteggio++;
    return f.conteggio > limite.massimo ? this.attesa(f.scadeIl) : null;
  }

  /** Secondi da attendere se il limite è già raggiunto (senza contare). */
  bloccato(chiave: string, limite: Limite): number | null {
    const f = this.finestre.get(chiave);
    if (!f || f.scadeIl <= this.adesso()) return null;
    return f.conteggio >= limite.massimo ? this.attesa(f.scadeIl) : null;
  }

  azzera(chiave: string): void {
    this.finestre.delete(chiave);
  }

  private attesa(scadeIl: number): number {
    return Math.max(1, Math.ceil((scadeIl - this.adesso()) / 1000));
  }

  private pulisci(ora: number) {
    for (const [k, f] of this.finestre) if (f.scadeIl <= ora) this.finestre.delete(k);
  }
}

// Parametri tecnici di sicurezza (non HACCP): tentativi per indirizzo IP in una finestra.
const QUINDICI_MINUTI = 15 * 60;
const UN_ORA = 60 * 60;
export const LIMITI_PER_IP: Record<string, Limite> = {
  '/api/v1/auth/login': { massimo: 30, finestraSecondi: QUINDICI_MINUTI },
  // F-236: seconda fase del login (codice via email). Il blocco per account è nelle rotte.
  '/api/v1/auth/codice/verifica': { massimo: 30, finestraSecondi: QUINDICI_MINUTI },
  '/api/v1/auth/codice/reinvia': { massimo: 10, finestraSecondi: UN_ORA },
  '/api/v1/auth/registrazione': { massimo: 10, finestraSecondi: UN_ORA },
  '/api/v1/auth/password/recupero': { massimo: 10, finestraSecondi: UN_ORA },
  '/api/v1/auth/password/reimposta': { massimo: 10, finestraSecondi: UN_ORA },
  // F-264: password attuale richiesta per cambiarla dal profilo.
  '/api/v1/auth/password/cambia': { massimo: 10, finestraSecondi: QUINDICI_MINUTI },
  '/api/v1/auth/email/reinvia': { massimo: 10, finestraSecondi: UN_ORA },
  '/api/v1/dispositivi/login-pin': { massimo: 60, finestraSecondi: QUINDICI_MINUTI },
};
/** Login falliti per email prima del blocco temporaneo dell'account (anche se inesistente). */
export const BLOCCO_ACCOUNT: Limite = {
  massimo: BLOCCO_ACCESSI_ACCOUNT.tentativi,
  finestraSecondi: BLOCCO_ACCESSI_ACCOUNT.minuti * 60,
};
/** Email di recupero per indirizzo (evita di inondare una casella). */
export const RECUPERO_PER_EMAIL: Limite = { massimo: 3, finestraSecondi: UN_ORA };

function troppi(reply: FastifyReply, secondi: number, codice = 'TROPPI_TENTATIVI') {
  reply.header('retry-after', String(secondi));
  return inviaErrore(reply, 429, codice, 'Troppi tentativi: riprova tra qualche minuto', {
    riprovaTraSecondi: secondi,
  });
}

const emailDi = (corpo: unknown): string | null => {
  const e = (corpo as { email?: unknown } | null)?.email;
  return typeof e === 'string' ? e.trim().toLowerCase().slice(0, 254) : null;
};

/**
 * Limiti sulle rotte di accesso: per IP prima di tutto; il login conta i fallimenti per email
 * (blocco temporaneo, stesso esito con o senza account) e si azzera all'accesso riuscito; il
 * recupero password ha anche un limite per email.
 */
export function registraLimitiAccesso(app: FastifyInstance, limitatore = new Limitatore()) {
  app.addHook('preHandler', async (req: FastifyRequest, reply) => {
    const percorso = req.routeOptions.url;
    if (req.method !== 'POST' || !percorso) return;
    const limite = LIMITI_PER_IP[percorso];
    if (!limite) return;
    const attesa = limitatore.consuma(`ip:${percorso}:${req.ip}`, limite);
    if (attesa !== null) {
      req.log.warn({ percorso }, 'limite di frequenza superato');
      return troppi(reply, attesa);
    }
    const email = emailDi(req.body);
    if (percorso === '/api/v1/auth/login' && email) {
      const blocco = limitatore.bloccato(`login:${email}`, BLOCCO_ACCOUNT);
      if (blocco !== null) {
        req.log.warn('account bloccato temporaneamente per troppi login falliti');
        return troppi(reply, blocco, 'ACCOUNT_BLOCCATO');
      }
    }
    if (percorso === '/api/v1/auth/password/recupero' && email) {
      const attesaEmail = limitatore.consuma(`recupero:${email}`, RECUPERO_PER_EMAIL);
      if (attesaEmail !== null) return troppi(reply, attesaEmail);
    }
  });
  app.addHook('onResponse', async (req, reply) => {
    if (req.method !== 'POST' || req.routeOptions.url !== '/api/v1/auth/login') return;
    const email = emailDi(req.body);
    if (!email) return;
    if (reply.statusCode === 401) limitatore.consuma(`login:${email}`, BLOCCO_ACCOUNT);
    else if (reply.statusCode === 200) limitatore.azzera(`login:${email}`);
  });
}

/** Header di sicurezza delle risposte dell'api (JSON e file scaricati). */
export function intestazioniApi(o: { hsts: boolean }): Record<string, string> {
  return {
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-resource-policy': 'same-origin',
    ...(o.hsts ? { 'strict-transport-security': 'max-age=31536000; includeSubDomains' } : {}),
  };
}

/** La documentazione OpenAPI (solo sviluppo/staging) ha bisogno dei suoi script e stili. */
const DOCUMENTAZIONE = /^\/api\/docs(\/|$)/;

export function registraIntestazioni(app: FastifyInstance, o: { hsts: boolean }) {
  const intestazioni = intestazioniApi(o);
  app.addHook('onSend', async (req, reply) => {
    const docs = DOCUMENTAZIONE.test(req.url);
    // F-210: l'unica rotta che serve HTML (anteprima del manuale) imposta la sua CSP, sempre senza
    // script e con `frame-ancestors 'none'`: non si sovrascrive. Le altre restano quelle sopra.
    const propria = reply.hasHeader('content-security-policy');
    for (const [k, v] of Object.entries(intestazioni)) {
      if ((docs || propria) && k === 'content-security-policy') continue;
      reply.header(k, v);
    }
  });
}
