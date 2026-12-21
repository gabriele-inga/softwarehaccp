/**
 * F-343: accesso in due passi (docs/12-crm.md §6.4, S-06, S-10, S-12, S-21).
 * 1. `POST /api/accesso/password`: risponde sempre allo stesso modo. La password si verifica
 *    comunque (contro un hash finto se l'email non esiste); l'esito resta nella «sfida» sul
 *    server. Una password sbagliata si conta nel blocco e va nel registro già qui (C-2).
 * 2. `POST /api/accesso/codice`: con il cookie della sfida e un codice valido nasce la sessione.
 *    Altrimenti 401, sempre uguale.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { impronta, sha256, tokenCasuale } from '../cripto.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { ErroreCrm, troppiTentativi } from '../errori.js';
import { limiteAccesso } from '../limiti.js';
import { MINUTO_MS, piu, secondiA } from '../orologio.js';
import { registra } from '../registro.js';
import { leggi, passwordDigitata, schemaSecondoPasso } from '../schemi.js';
import { COOKIE_SFIDA, OPZIONI_COOKIE, creaSessione, mettiCookieSessione } from '../sessioni.js';
import {
  azzeraErrori,
  bloccatoFino,
  chiaveBlocco,
  contaErrore,
  normalizzaEmail,
  riservaAccount,
  type EsitoErrore,
} from './blocco.js';
import {
  consumaCodice,
  consumaCodiceRecupero,
  eAttivo,
  operatorePerEmail,
  riservaOperatore,
} from './operatori.js';

export const DURATA_SFIDA_MS = 5 * MINUTO_MS;
export const CODICI_SBAGLIATI_PER_SFIDA = 5;

const schemaPassword = z.strictObject({
  email: z.string().min(1).max(254),
  password: passwordDigitata,
});

/**
 * Valore del cookie della sfida: token casuale e chiave del blocco dell'email digitata. Nel
 * database c'è lo SHA-256 dell'intero valore: cambiare la chiave rende la sfida introvabile.
 */
const FORMA_SFIDA = /^[A-Za-z0-9_-]{43}\.([0-9a-f]{64})$/;

const credenzialiNonValide = () =>
  new ErroreCrm(401, 'CREDENZIALI_NON_VALIDE', 'Credenziali non valide');

export function rotteAccesso(app: FastifyInstance, d: Dipendenze): void {
  const perIndirizzo = limiteAccesso(d.config.limiteAccessiIndirizzo);
  /** I due passi condividono lo stesso contatore per indirizzo. */
  const frena = (ip: string) => {
    const attesa = d.limitatore.consuma(`accesso:${ip}`, perIndirizzo);
    if (attesa !== null) throw troppiTentativi(attesa);
  };

  app.post('/api/accesso/password', async (req, reply) => {
    frena(req.ip);
    const corpo = leggi(schemaPassword, req.body);
    const email = normalizzaEmail(corpo.email);
    const adesso = d.orologio();
    const chiave = chiaveBlocco(d.config.segreto, email);
    const improntaEmail = impronta(d.config.segreto, 'improntaRegistro', email);

    const registraBloccato = (sql: Sql) =>
      registra(sql, req, {
        azione: 'accesso.fallito',
        esito: 'negato',
        dettagli: { passo: 'password', motivo: 'bloccato', impronta: improntaEmail },
      });
    const fino = await bloccatoFino(d.sql, chiave, adesso);
    if (fino) {
      await registraBloccato(d.sql);
      throw troppiTentativi(secondiA(fino, adesso));
    }

    const operatore = await operatorePerEmail(d.sql, email);
    let giusta = false;
    if (operatore && eAttivo(operatore)) {
      giusta = await d.password.verifica(operatore.password_hash, corpo.password);
    } else {
      // Stesso lavoro anche quando l'email non esiste, non è attivata o è disattivata.
      await d.password.verificaFinta(corpo.password);
    }

    const valore = `${tokenCasuale()}.${chiave}`;
    const precedente = req.cookies[COOKIE_SFIDA];
    const errore = await d.sql.begin(async (tx): Promise<EsitoErrore | Date | null> => {
      const bloccato = await riservaAccount(tx, chiave, adesso);
      if (bloccato) {
        await registraBloccato(tx);
        return bloccato;
      }
      // La password può essere cambiata mentre la si verificava: vale solo se è ancora quella
      // (L-21). Chi la cambia aspetta questa transazione e poi toglie anche questa sfida.
      const attuale = giusta && operatore ? await riservaOperatore(tx, operatore.id) : null;
      const valida = attuale !== null && attuale.password_hash === operatore?.password_hash;
      if (typeof precedente === 'string' && FORMA_SFIDA.test(precedente)) {
        await tx`delete from crm.sfida where token_hash = ${sha256(precedente)}`;
      }
      await tx`
        insert into crm.sfida (token_hash, operatore_id, scade_il, creato_il)
        values (${sha256(valore)}, ${valida ? attuale.id : null},
                ${piu(adesso, DURATA_SFIDA_MS)}, ${adesso})`;
      if (valida) return null;
      const esito = await contaErrore(tx, chiave, adesso);
      await registra(tx, req, {
        azione: 'accesso.fallito',
        esito: 'negato',
        operatoreId: operatore?.id ?? null,
        dettagli: { passo: 'password', impronta: improntaEmail, esiste: operatore !== null },
      });
      if (esito.bloccatoOra) {
        await registra(tx, req, {
          azione: 'accesso.bloccato',
          esito: 'negato',
          operatoreId: operatore?.id ?? null,
          dettagli: { impronta: improntaEmail, esiste: operatore !== null },
        });
      }
      return esito;
    });
    if (errore instanceof Date) throw troppiTentativi(secondiA(errore, adesso));
    if (errore?.daAvvisare) d.avvisi.invia('blocco', { nome: operatore?.nome, indirizzo: req.ip });

    void reply.setCookie(COOKIE_SFIDA, valore, OPZIONI_COOKIE);
    return reply.code(200).send({ prossimoPasso: 'codice' });
  });

  app.post('/api/accesso/codice', async (req, reply) => {
    frena(req.ip);
    const corpo = leggi(schemaSecondoPasso, req.body);
    const valore = req.cookies[COOKIE_SFIDA];
    const forma = typeof valore === 'string' ? FORMA_SFIDA.exec(valore) : null;
    const chiave = forma?.[1];
    if (typeof valore !== 'string' || !chiave) throw credenzialiNonValide();
    const adesso = d.orologio();

    const registraBloccato = (sql: Sql) =>
      registra(sql, req, {
        azione: 'accesso.fallito',
        esito: 'negato',
        dettagli: { passo: 'codice', motivo: 'bloccato' },
      });
    const fino = await bloccatoFino(d.sql, chiave, adesso);
    if (fino) {
      await registraBloccato(d.sql);
      throw troppiTentativi(secondiA(fino, adesso));
    }

    type Esito =
      | { tipo: 'senza_sfida' }
      | { tipo: 'bloccato'; fino: Date }
      | { tipo: 'sbagliato'; errore: EsitoErrore | null; nome?: string }
      | { tipo: 'dentro'; token: string; sessioneId: string; nome: string; conRecupero: boolean };

    const esito = await d.sql.begin(async (tx): Promise<Esito> => {
      const bloccato = await riservaAccount(tx, chiave, adesso);
      if (bloccato) {
        await registraBloccato(tx);
        return { tipo: 'bloccato', fino: bloccato };
      }
      // Prima l'operatore e poi la sfida, come chi cambia la password e toglie le sfide.
      const [aperta] = await tx<{ operatore_id: string | null }[]>`
        select operatore_id from crm.sfida where token_hash = ${sha256(valore)}`;
      const operatore = aperta?.operatore_id
        ? await riservaOperatore(tx, aperta.operatore_id)
        : null;
      const [sfida] = await tx<
        { id: string; operatore_id: string | null; tentativi: number; creato_il: Date }[]
      >`
        select id, operatore_id, tentativi, creato_il from crm.sfida
        where token_hash = ${sha256(valore)} and scade_il > ${adesso}
          and tentativi < ${CODICI_SBAGLIATI_PER_SFIDA}
        for update`;
      if (!sfida) return { tipo: 'senza_sfida' };

      const conRecupero = 'codiceRecupero' in corpo;
      let valido = false;
      // Una sfida nata con la password di prima vale come un codice sbagliato (L-21).
      const superata =
        operatore?.password_cambiata_il != null &&
        sfida.creato_il.getTime() < operatore.password_cambiata_il.getTime();
      if (operatore && eAttivo(operatore) && !superata) {
        valido = conRecupero
          ? await consumaCodiceRecupero(tx, d, operatore.id, corpo.codiceRecupero, adesso)
          : await consumaCodice(tx, d, operatore, corpo.codice, adesso);
      }

      if (valido && operatore) {
        await tx`delete from crm.sfida where id = ${sfida.id}`;
        // Un cookie di sessione presentato prima dell'accesso non diventa mai la sessione nuova.
        const sessione = await creaSessione(tx, req, operatore.id, adesso);
        await azzeraErrori(tx, chiave);
        await registra(tx, req, {
          azione: 'accesso.riuscito',
          operatoreId: operatore.id,
          dettagli: { sessione: sessione.id, conRecupero },
        });
        if (conRecupero) {
          await registra(tx, req, {
            azione: 'accesso.codice_recupero_usato',
            operatoreId: operatore.id,
            dettagli: { sessione: sessione.id },
          });
        }
        return {
          tipo: 'dentro',
          token: sessione.token,
          sessioneId: sessione.id,
          nome: operatore.nome,
          conRecupero,
        };
      }

      const tentativi = sfida.tentativi + 1;
      if (tentativi >= CODICI_SBAGLIATI_PER_SFIDA) {
        await tx`delete from crm.sfida where id = ${sfida.id}`;
      } else {
        await tx`update crm.sfida set tentativi = ${tentativi} where id = ${sfida.id}`;
      }
      // Se la password era sbagliata, quel tentativo è già stato contato al primo passo: qui il
      // primo codice non si conta di nuovo, i successivi sì. Così gli errori crescono allo stesso
      // modo con la password giusta e con quella sbagliata, e il blocco non rivela quale delle due.
      const giaContato = sfida.operatore_id === null && sfida.tentativi === 0;
      const errore = giaContato ? null : await contaErrore(tx, chiave, adesso);
      await registra(tx, req, {
        azione: 'accesso.fallito',
        esito: 'negato',
        operatoreId: operatore?.id ?? null,
        dettagli: { passo: 'codice', conRecupero },
      });
      if (errore?.bloccatoOra) {
        await registra(tx, req, {
          azione: 'accesso.bloccato',
          esito: 'negato',
          operatoreId: operatore?.id ?? null,
          dettagli: { passo: 'codice' },
        });
      }
      return { tipo: 'sbagliato', errore, ...(operatore ? { nome: operatore.nome } : {}) };
    });

    if (esito.tipo === 'bloccato') throw troppiTentativi(secondiA(esito.fino, adesso));
    if (esito.tipo === 'senza_sfida') {
      void reply.clearCookie(COOKIE_SFIDA, OPZIONI_COOKIE);
      throw credenzialiNonValide();
    }
    if (esito.tipo === 'sbagliato') {
      if (esito.errore?.daAvvisare)
        d.avvisi.invia('blocco', { nome: esito.nome, indirizzo: req.ip });
      throw credenzialiNonValide();
    }

    void reply.clearCookie(COOKIE_SFIDA, OPZIONI_COOKIE);
    mettiCookieSessione(reply, esito.token);
    d.avvisi.invia('accesso', {
      nome: esito.nome,
      sessioneId: esito.sessioneId,
      indirizzo: req.ip,
    });
    if (esito.conRecupero) d.avvisi.invia('recupero', { nome: esito.nome, indirizzo: req.ip });
    return reply.code(204).send();
  });
}
