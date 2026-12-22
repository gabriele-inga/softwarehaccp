/**
 * F-343: servizio del CRM interno (docs/12-crm.md §4, §6). `creaApp()` costruisce l'istanza
 * Fastify senza metterla in ascolto: la usano `main.ts` e le prove (con `inject`).
 *
 * L'ordine dei controlli su ogni richiesta, prima di validazione e database dei dati:
 * 1. `Host` uguale a quello configurato (S-26), anche sulle rotte pubbliche;
 * 2. per le modifiche: `Origin` del CRM, intestazione anti-CSRF e corpo JSON (S-25, S-28);
 * 3. sessione valida, tranne che per l'elenco fisso `ROTTE_PUBBLICHE` (S-23, S-24);
 * 4. se la pagina dichiara una lettura automatica: rotta in elenco e limite per sessione (F-358).
 * Una rotta nuova nasce protetta: non deve dichiarare niente.
 */
import fastifyCookie from '@fastify/cookie';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type postgres from 'postgres';
import { rotteAccesso } from './accesso/rotte.js';
import { rotteAttivazione } from './attivazione/rotte.js';
import { Avvisi, postinoSmtp, type Postino } from './avvisi.js';
import { rotteAziende } from './aziende/rotte.js';
import { rotteCambi } from './cambi/rotte.js';
import type { ConfigCrm } from './config.js';
import type { Dipendenze } from './contesto.js';
import { rotteEtichette } from './etichette/rotte.js';
import { gestoreErrori, gestoreNonTrovato, inviaErrore, troppiTentativi } from './errori.js';
import { intestazioniSicurezza } from './intestazioni.js';
import { rotteCommerciale } from './lavoro/commerciale.js';
import { rotteNote } from './lavoro/note.js';
import { rottePromemoria } from './lavoro/promemoria.js';
import { Limitatore, LIMITE_LETTURE_AUTOMATICHE } from './limiti.js';
import { rotteNovita } from './novita/rotte.js';
import { orologioDiSistema, type Orologio } from './orologio.js';
import { creaPassword, type Password } from './password.js';
import { rotteProfilo } from './profilo/rotte.js';
import { rotteRegistro } from './registro/rotte.js';
import {
  ePubblica,
  eSottoApi,
  INTESTAZIONE_AUTOMATICA,
  LETTURE_AUTOMATICHE,
  ROTTE_AUTOMATICHE,
} from './rotte-pubbliche.js';
import { rotteSessione } from './sessione/rotte.js';
import { caricaSessione } from './sessioni.js';
import { CARTELLA_WEB, rotteStatiche } from './statici.js';
import { Pianificatore } from './utilizzo/pianificatore.js';
import { rotteRiepiloghi } from './utilizzo/rotte.js';

/** Richiesta su ogni modifica: un modulo di un altro sito non può impostarla. */
export const INTESTAZIONE_ANTI_CSRF = { nome: 'x-requested-with', valore: 'crm' } as const;
const MODIFICHE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** I corpi del CRM sono piccoli: note e moduli, mai file. */
const CORPO_MASSIMO = 64 * 1024;
/**
 * Quanto può durare l'arrivo di una richiesta, corpo compreso, e ogni quanto si controlla (L-44).
 * Una lasciata a metà si chiude quindi entro 35 secondi. Il tempo della risposta non conta.
 */
export const ARRIVO_RICHIESTA = { massimoMs: 30_000, controlloMs: 5_000 };

export interface OpzioniApp {
  config: ConfigCrm;
  /** Connessione aperta come `crm_app`. La chiude chi l'ha aperta. */
  sql: postgres.Sql;
  fastify?: FastifyServerOptions;
  /** Solo per le prove: orologio comandato. */
  orologio?: Orologio;
  /** Solo per le prove: al posto dell'invio SMTP. */
  postino?: Postino | null;
  /** Solo per le prove: attese tra i tentativi di invio. */
  atteseAvvisi?: number[];
  /** Solo per le prove: cartella delle pagine costruite. */
  cartellaWeb?: string;
  password?: Password;
  /** Solo per le prove: tempi corti per l'arrivo di una richiesta. */
  arrivoRichiesta?: typeof ARRIVO_RICHIESTA;
}

export interface RottaRegistrata {
  metodo: string;
  percorso: string;
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Tutte le rotte registrate, per le prove che le elencano da sole (S-01, S-23). */
    elencoRotte: RottaRegistrata[];
    /** Invii di avvisi ancora in corso (prove e chiusura). */
    avvisi: Avvisi;
    /** Lavoro periodico: costruito qui, avviato solo da `main.ts`. */
    pianificatore: Pianificatore;
  }
}

export function creaApp(o: OpzioniApp): FastifyInstance {
  const { config } = o;
  const arrivo = o.arrivoRichiesta ?? ARRIVO_RICHIESTA;
  const app = Fastify({
    ...o.fastify,
    requestTimeout: arrivo.massimoMs,
    // Tutti e due i limiti: se quello delle intestazioni resta più lungo (60 secondi predefiniti),
    // Node li scambia e il corpo a metà aspetta lui.
    http: {
      requestTimeout: arrivo.massimoMs,
      headersTimeout: arrivo.massimoMs,
      connectionsCheckingInterval: arrivo.controlloMs,
    },
    bodyLimit: CORPO_MASSIMO,
    // L'indirizzo è quello della connessione: nessuna intestazione inoltrata è creduta (S-20).
    trustProxy: false,
  });
  const orologio = o.orologio ?? orologioDiSistema;
  const limitatore = new Limitatore(orologio);
  const avvisi = new Avvisi({
    sql: o.sql,
    attore: 'sistema',
    postino:
      o.postino !== undefined
        ? o.postino
        : config.smtpUrl
          ? postinoSmtp(config.smtpUrl, config.mittente)
          : null,
    destinatari: config.destinatariAvvisi,
    orologio,
    limitatore,
    ...(o.atteseAvvisi ? { attese: o.atteseAvvisi } : {}),
    suErrore: (e) => {
      app.log.warn({ err: e }, 'avviso email non inviato');
    },
  });
  const d: Dipendenze = {
    config,
    sql: o.sql,
    orologio,
    password: o.password ?? creaPassword(),
    avvisi,
    limitatore,
  };

  const pianificatore = new Pianificatore({
    sql: o.sql,
    orologio,
    cartellaAncore: config.cartellaAncore,
    suErrore: (e, frase) => {
      app.log.error({ err: e }, frase);
    },
    suAllarme: (cosa) => {
      app.log.error(`registro del CRM: ${cosa}`);
      avvisi.invia('registro', { cosa });
    },
  });
  // Prima che si chiuda la connessione: un giro a metà la sta usando.
  app.addHook('onClose', () => pianificatore.ferma());

  const elencoRotte: RottaRegistrata[] = [];
  app.decorate('elencoRotte', elencoRotte);
  app.decorate('avvisi', avvisi);
  app.decorate('pianificatore', pianificatore);
  app.decorateRequest('sessione', null);
  app.decorateRequest('automatica', false);
  app.addHook('onRoute', (rotta) => {
    for (const metodo of [rotta.method].flat()) {
      elencoRotte.push({ metodo, percorso: rotta.url });
    }
  });

  app.setErrorHandler(gestoreErrori);
  app.setNotFoundHandler(gestoreNonTrovato);
  // Solo JSON: niente testo semplice, niente moduli, niente `multipart` (S-28).
  app.removeContentTypeParser('text/plain');

  const perDati = intestazioniSicurezza({ https: config.https, pagina: false });
  const perPagina = intestazioniSicurezza({ https: config.https, pagina: true });
  app.addHook('onSend', async (req, reply) => {
    const percorso = req.url.split('?')[0] ?? '';
    const pagina = (req.method === 'GET' || req.method === 'HEAD') && !eSottoApi(percorso);
    for (const [k, v] of Object.entries(pagina ? perPagina : perDati)) reply.header(k, v);
    reply.header('x-request-id', req.id);
  });

  void app.register(fastifyCookie);

  // Registrato sull'istanza principale (non in un ambito suo), dopo il lettore dei cookie: i
  // controlli valgono per ogni rotta, anche per quelle che non esistono.
  const servizio = (a: FastifyInstance, _opzioni: unknown, fatto: () => void): void => {
    a.addHook('onRequest', async (req, reply) => {
      const host = req.headers.host;
      if (typeof host !== 'string' || host.toLowerCase() !== config.hostAmmesso.toLowerCase()) {
        return inviaErrore(reply, 400, 'HOST_NON_AMMESSO', 'Richiesta non ammessa');
      }
      if (MODIFICHE.has(req.method)) {
        const tipo = req.headers['content-type'];
        if (
          req.headers.origin !== config.origine ||
          req.headers[INTESTAZIONE_ANTI_CSRF.nome] !== INTESTAZIONE_ANTI_CSRF.valore ||
          typeof tipo !== 'string' ||
          !/^application\/json\s*(;|$)/i.test(tipo)
        ) {
          return inviaErrore(reply, 403, 'RICHIESTA_NON_AMMESSA', 'Richiesta non ammessa');
        }
      }
      const percorso = req.url.split('?')[0] ?? '';
      const chiave = `${req.method} ${req.routeOptions.url ?? ''}`;
      const dichiarata = req.headers[INTESTAZIONE_AUTOMATICA.nome];
      const nonAmmessa =
        dichiarata !== undefined &&
        (dichiarata !== INTESTAZIONE_AUTOMATICA.valore || !LETTURE_AUTOMATICHE.includes(chiave));
      const rifiuta = () =>
        inviaErrore(reply, 400, 'AUTOMATICA_NON_AMMESSA', 'Richiesta non ammessa');
      if (ePubblica(req.method, req.routeOptions.url, percorso)) {
        return nonAmmessa ? rifiuta() : undefined;
      }
      // Con l'intestazione, anche sbagliata, la richiesta non è un gesto: non rinnova (C-1).
      req.sessione = await caricaSessione(d, req, {
        rinnova: dichiarata === undefined && !ROTTE_AUTOMATICHE.includes(chiave),
      });
      if (!req.sessione) {
        return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      }
      if (nonAmmessa) return rifiuta();
      if (dichiarata !== undefined) {
        const attesa = limitatore.consuma(
          `automatiche:${req.sessione.id}`,
          LIMITE_LETTURE_AUTOMATICHE,
        );
        if (attesa !== null) throw troppiTentativi(attesa);
        req.automatica = true;
      }
    });

    rotteAccesso(a, d);
    rotteAttivazione(a, d);
    rotteSessione(a, d);
    rotteNovita(a, d);
    rotteProfilo(a, d);
    rotteAziende(a, d);
    rotteEtichette(a, d);
    rotteRegistro(a, d);
    rotteCommerciale(a, d);
    rotteNote(a, d);
    rottePromemoria(a, d);
    rotteCambi(a, d);
    rotteRiepiloghi(a, d, pianificatore);
    rotteStatiche(a, o.cartellaWeb ?? CARTELLA_WEB);
    fatto();
  };
  (servizio as unknown as Record<symbol, boolean>)[Symbol.for('skip-override')] = true;
  void app.register(servizio);

  return app;
}
