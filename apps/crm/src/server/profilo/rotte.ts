/**
 * F-343: azioni delicate sul proprio account (docs/12-crm.md §4, S-11). Tutte chiedono la
 * password attuale e un codice valido; il codice passa dall'anti-riuso come all'accesso (C-15):
 * tra due azioni bisogna aspettare il codice successivo. Conferma sbagliata ⇒ 403
 * `CONFERMA_ERRATA`; alla quinta la sessione si chiude. Ogni cambio chiude le altre sessioni e
 * avvisa tutti.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  consumaCodice,
  consumaCodiceRecupero,
  eAttivo,
  operatorePerId,
  sostituisciCodiciRecupero,
  type Operatore,
} from '../accesso/operatori.js';
import { cifra, decifra } from '../cripto.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { ErroreCrm, nonAutenticato } from '../errori.js';
import { MINUTO_MS } from '../orologio.js';
import { passwordAccettabile } from '../password.js';
import { nuoviCodiciRecupero } from '../recupero.js';
import { registra } from '../registro.js';
import { codiceRecuperoDigitato, codiceSeiCifre, leggi, passwordDigitata } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import {
  CONFERME_SBAGLIATE_MASSIME,
  chiudiSessione,
  chiudiSessioniOperatore,
  togliCookieSessione,
  type SessioneAttiva,
} from '../sessioni.js';
import { nuovoSegreto, secondoFattoreNuovo, verificaCodice } from '../totp.js';

/** Quanto resta valido il nuovo secondo fattore in attesa del suo primo codice. */
const ATTESA_NUOVO_FATTORE_MS = 10 * MINUTO_MS;

const schemaCambioPassword = z.strictObject({
  passwordAttuale: passwordDigitata,
  passwordNuova: z.string().min(1).max(1024),
  codice: codiceSeiCifre,
});
const schemaConferma = z.strictObject({
  passwordAttuale: passwordDigitata,
  codice: codiceSeiCifre,
});
const schemaConfermaORecupero = z.union([
  schemaConferma,
  z.strictObject({ passwordAttuale: passwordDigitata, codiceRecupero: codiceRecuperoDigitato }),
]);
const schemaNuovoCodice = z.strictObject({ codice: codiceSeiCifre });

const confermaErrata = () => new ErroreCrm(403, 'CONFERMA_ERRATA', 'Conferma non valida');
const nienteDaConfermare = () =>
  new ErroreCrm(409, 'NIENTE_DA_CONFERMARE', 'Nessun secondo fattore da confermare');

type OperatoreAttivo = Operatore & { password_hash: string; totp_segreto: string };

export function rotteProfilo(app: FastifyInstance, d: Dipendenze): void {
  /** Nuovo secondo fattore in attesa di conferma, per sessione. Cifrato anche in memoria. */
  const inAttesa = new Map<string, { segretoCifrato: string; scadeIl: number }>();

  const operatoreDellaSessione = async (s: SessioneAttiva): Promise<OperatoreAttivo> => {
    const o = await operatorePerId(d.sql, s.operatoreId);
    if (!o || !eAttivo(o)) throw nonAutenticato();
    return o;
  };

  /**
   * Conta una conferma sbagliata e la registra; alla quinta chiude la sessione. Restituisce
   * `true` se la sessione è stata chiusa.
   */
  const contaConfermaErrata = async (
    tx: Sql,
    req: FastifyRequest,
    s: SessioneAttiva,
    azione: string,
  ): Promise<boolean> => {
    const [r] = await tx<{ conferme_fallite: number }[]>`
      update crm.sessione set conferme_fallite = conferme_fallite + 1
      where id = ${s.id} returning conferme_fallite`;
    const chiudi = (r?.conferme_fallite ?? 0) >= CONFERME_SBAGLIATE_MASSIME;
    if (chiudi) await chiudiSessione(tx, s.id, 'conferme_fallite', d.orologio());
    await registra(tx, req, {
      azione: 'profilo.conferma_errata',
      esito: 'negato',
      operatoreId: s.operatoreId,
      dettagli: { azione, sessioneChiusa: chiudi },
    });
    return chiudi;
  };

  /**
   * Esegue `azione` solo se password e codice sono giusti, nella stessa transazione del consumo
   * del codice e della riga di registro. La password si verifica prima (argon2 è lento).
   */
  async function conConferma<T>(
    req: FastifyRequest,
    nomeAzione: string,
    prova: { passwordAttuale: string; codice?: string; codiceRecupero?: string },
    azione: (tx: Sql, operatore: OperatoreAttivo, adesso: Date) => Promise<T>,
  ): Promise<{ esito: T; operatore: OperatoreAttivo } | { sessioneChiusa: boolean }> {
    const s = sessioneDi(req);
    const operatore = await operatoreDellaSessione(s);
    const passwordGiusta = await d.password.verifica(
      operatore.password_hash,
      prova.passwordAttuale,
    );
    const adesso = d.orologio();
    return d.sql.begin(async (tx) => {
      let codiceGiusto = false;
      if (passwordGiusta) {
        codiceGiusto =
          prova.codiceRecupero !== undefined
            ? await consumaCodiceRecupero(tx, d, operatore.id, prova.codiceRecupero, adesso)
            : await consumaCodice(tx, d, operatore, prova.codice ?? '', adesso);
      }
      if (!passwordGiusta || !codiceGiusto) {
        return { sessioneChiusa: await contaConfermaErrata(tx, req, s, nomeAzione) };
      }
      await tx`update crm.sessione set conferme_fallite = 0 where id = ${s.id}`;
      return { esito: await azione(tx, operatore, adesso), operatore };
    });
  }

  app.post('/api/profilo/password', async (req, reply) => {
    const s = sessioneDi(req);
    const corpo = leggi(schemaCambioPassword, req.body);
    if (
      corpo.passwordNuova === corpo.passwordAttuale ||
      !passwordAccettabile(corpo.passwordNuova, { email: s.email, nome: s.nome })
    ) {
      throw new ErroreCrm(400, 'PASSWORD_NON_ACCETTATA', 'Password non accettata');
    }
    const hashNuovo = await d.password.hash(corpo.passwordNuova);
    const r = await conConferma(req, 'password', corpo, async (tx, operatore, adesso) => {
      await tx`
        update crm.operatore
        set password_hash = ${hashNuovo}, password_cambiata_il = ${adesso}, aggiornato_il = ${adesso}
        where id = ${operatore.id}`;
      const chiuse = await chiudiSessioniOperatore(
        tx,
        operatore.id,
        'credenziali_cambiate',
        adesso,
        s.id,
      );
      await registra(tx, req, {
        azione: 'profilo.password_cambiata',
        operatoreId: operatore.id,
        dettagli: { altreSessioniChiuse: chiuse },
      });
    });
    if ('sessioneChiusa' in r) {
      if (r.sessioneChiusa) togliCookieSessione(reply);
      throw confermaErrata();
    }
    d.avvisi.invia('password', { nome: r.operatore.nome, indirizzo: req.ip });
    return reply.code(204).send();
  });

  app.post('/api/profilo/secondo-fattore/prepara', async (req, reply) => {
    const s = sessioneDi(req);
    const corpo = leggi(schemaConfermaORecupero, req.body);
    const segreto = nuovoSegreto();
    const r = await conConferma(req, 'secondo_fattore', corpo, async (tx, operatore) => {
      await registra(tx, req, {
        azione: 'profilo.secondo_fattore_preparato',
        operatoreId: operatore.id,
        dettagli: { conRecupero: 'codiceRecupero' in corpo },
      });
    });
    if ('sessioneChiusa' in r) {
      if (r.sessioneChiusa) togliCookieSessione(reply);
      throw confermaErrata();
    }
    inAttesa.set(s.id, {
      segretoCifrato: cifra(d.config.chiaveSegreti, segreto, r.operatore.id),
      scadeIl: d.orologio().getTime() + ATTESA_NUOVO_FATTORE_MS,
    });
    if ('codiceRecupero' in corpo)
      d.avvisi.invia('recupero', { nome: r.operatore.nome, indirizzo: req.ip });
    return secondoFattoreNuovo(segreto, r.operatore.email);
  });

  app.post('/api/profilo/secondo-fattore/conferma', async (req, reply) => {
    const s = sessioneDi(req);
    const corpo = leggi(schemaNuovoCodice, req.body);
    const adesso = d.orologio();
    const attesa = inAttesa.get(s.id);
    if (!attesa || attesa.scadeIl <= adesso.getTime()) {
      inAttesa.delete(s.id);
      throw nienteDaConfermare();
    }
    const operatore = await operatoreDellaSessione(s);
    const passo = verificaCodice(
      decifra(d.config.chiaveSegreti, attesa.segretoCifrato, operatore.id),
      corpo.codice,
      adesso,
    );
    if (passo === null) {
      const chiusa = await d.sql.begin((tx) =>
        contaConfermaErrata(tx, req, s, 'secondo_fattore_conferma'),
      );
      if (chiusa) {
        inAttesa.delete(s.id);
        togliCookieSessione(reply);
      }
      throw confermaErrata();
    }
    const codici = nuoviCodiciRecupero();
    const cambiato = await d.sql.begin(async (tx) => {
      // Vale una volta sola (L-10): riesce solo se il segreto è ancora quello letto prima e non è
      // già quello nuovo. Una seconda conferma insieme, o un azzeramento dal server, aspetta il
      // blocco di riga e poi non trova più la condizione.
      const r = await tx`
        update crm.operatore
        set totp_segreto = ${attesa.segretoCifrato}, totp_attivato_il = ${adesso},
            totp_ultimo_passo = ${passo}, aggiornato_il = ${adesso}
        where id = ${operatore.id} and disattivato_il is null
          and totp_segreto = ${operatore.totp_segreto}
          and totp_segreto <> ${attesa.segretoCifrato}
        returning id`;
      if (r.length !== 1) return false;
      await sostituisciCodiciRecupero(tx, d, operatore.id, codici, adesso);
      const chiuse = await chiudiSessioniOperatore(
        tx,
        operatore.id,
        'credenziali_cambiate',
        adesso,
        s.id,
      );
      await tx`update crm.sessione set conferme_fallite = 0 where id = ${s.id}`;
      await registra(tx, req, {
        azione: 'profilo.secondo_fattore_cambiato',
        operatoreId: operatore.id,
        dettagli: { altreSessioniChiuse: chiuse },
      });
      return true;
    });
    inAttesa.delete(s.id);
    if (!cambiato) throw nienteDaConfermare();
    d.avvisi.invia('secondo_fattore', { nome: operatore.nome, indirizzo: req.ip });
    return { codiciRecupero: codici };
  });

  app.post('/api/profilo/codici-recupero', async (req, reply) => {
    const s = sessioneDi(req);
    const corpo = leggi(schemaConferma, req.body);
    const codici = nuoviCodiciRecupero();
    const r = await conConferma(req, 'codici_recupero', corpo, async (tx, operatore, adesso) => {
      await sostituisciCodiciRecupero(tx, d, operatore.id, codici, adesso);
      const chiuse = await chiudiSessioniOperatore(
        tx,
        operatore.id,
        'credenziali_cambiate',
        adesso,
        s.id,
      );
      await registra(tx, req, {
        azione: 'profilo.codici_rigenerati',
        operatoreId: operatore.id,
        dettagli: { altreSessioniChiuse: chiuse },
      });
    });
    if ('sessioneChiusa' in r) {
      if (r.sessioneChiusa) togliCookieSessione(reply);
      throw confermaErrata();
    }
    d.avvisi.invia('codici', { nome: r.operatore.nome, indirizzo: req.ip });
    return { codiciRecupero: codici };
  });
}
