/**
 * F-343: attivazione da collegamento monouso (docs/12-crm.md §6.1, S-04, S-08). Il collegamento
 * lo crea solo un comando sul server; qui si usa. Tre scopi: primo ingresso (password e secondo
 * fattore), nuova password (confermata con il codice che l'operatore ha ancora), nuovo secondo
 * fattore (confermato con la password). Scaduto, usato, sostituito o inventato: stesso rifiuto.
 * L'attivazione non apre una sessione.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  consumaCodice,
  operatorePerId,
  riservaOperatore,
  sostituisciCodiciRecupero,
  type Operatore,
} from '../accesso/operatori.js';
import { limitaAttesa } from '../attesa.js';
import { cifra, decifra, sha256 } from '../cripto.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { ErroreCrm, troppiTentativi } from '../errori.js';
import { LIMITE_ATTIVAZIONE } from '../limiti.js';
import { passwordAccettabile } from '../password.js';
import { nuoviCodiciRecupero } from '../recupero.js';
import { registra } from '../registro.js';
import { codiceSeiCifre, leggi, tokenAttivazione } from '../schemi.js';
import { chiudiSessioniOperatore } from '../sessioni.js';
import { nuovoSegreto, secondoFattoreNuovo, verificaCodice } from '../totp.js';

export const ERRORI_PER_COLLEGAMENTO = 5;
export const SCOPI = ['attivazione', 'nuova_password', 'nuovo_secondo_fattore'] as const;
type Scopo = (typeof SCOPI)[number];

const schemaVerifica = z.strictObject({ token: tokenAttivazione });
const schemaPrepara = z.strictObject({
  token: tokenAttivazione,
  password: z.string().min(1).max(1024).optional(),
  codice: codiceSeiCifre.optional(),
});
const schemaCompleta = z.strictObject({ token: tokenAttivazione, codice: codiceSeiCifre });

interface Collegamento {
  id: string;
  operatore_id: string;
  scopo: Scopo;
  tentativi: number;
  password_hash_provvisorio: string | null;
  totp_segreto_provvisorio: string | null;
}

const nonValido = () =>
  new ErroreCrm(404, 'COLLEGAMENTO_NON_VALIDO', 'Collegamento non valido o scaduto');
const confermaErrata = () => new ErroreCrm(403, 'CONFERMA_ERRATA', 'Conferma non valida');
const passwordNonAccettata = () =>
  new ErroreCrm(400, 'PASSWORD_NON_ACCETTATA', 'Password non accettata');

/**
 * Il collegamento ancora buono, con il suo operatore. Con `blocca` restano riservati tutti e due,
 * prima l'operatore e poi il collegamento, come nei comandi sul server: nell'ordine opposto
 * un'attivazione e un comando insieme si aspetterebbero a vicenda.
 */
async function leggiCollegamento(
  sql: Sql,
  token: string,
  adesso: Date,
  blocca: boolean,
): Promise<{ c: Collegamento; operatore: Operatore } | null> {
  if (blocca) {
    const [di] = await sql<{ operatore_id: string }[]>`
      select operatore_id from crm.attivazione where token_hash = ${sha256(token)}`;
    if (!di) return null;
    await riservaOperatore(sql, di.operatore_id);
  }
  const [c] = await sql<Collegamento[]>`
    select id, operatore_id, scopo, tentativi, password_hash_provvisorio,
           totp_segreto_provvisorio
    from crm.attivazione
    where token_hash = ${sha256(token)} and usato_il is null and annullato_il is null
      and scade_il > ${adesso} and tentativi < ${ERRORI_PER_COLLEGAMENTO}
    ${blocca ? sql`for update` : sql``}`;
  if (!c) return null;
  const operatore = await operatorePerId(sql, c.operatore_id);
  if (!operatore || operatore.disattivato_il !== null) return null;
  return { c, operatore };
}

/** Un errore in più sul collegamento: al quinto è annullato, con i campi provvisori svuotati. */
async function contaErroreCollegamento(tx: Sql, c: Collegamento, adesso: Date): Promise<void> {
  const tentativi = c.tentativi + 1;
  if (tentativi >= ERRORI_PER_COLLEGAMENTO) {
    await tx`
      update crm.attivazione
      set tentativi = ${tentativi}, annullato_il = ${adesso},
          password_hash_provvisorio = null, totp_segreto_provvisorio = null
      where id = ${c.id}`;
  } else {
    await tx`update crm.attivazione set tentativi = ${tentativi} where id = ${c.id}`;
  }
}

export function rotteAttivazione(app: FastifyInstance, d: Dipendenze): void {
  const frena = (req: FastifyRequest) => {
    const attesa = d.limitatore.consuma(`attivazione:${req.ip}`, LIMITE_ATTIVAZIONE);
    if (attesa !== null) throw troppiTentativi(attesa);
  };
  const rifiuta = async (req: FastifyRequest, passo: string): Promise<never> => {
    await registra(d.sql, req, {
      azione: 'attivazione.rifiutata',
      esito: 'negato',
      dettagli: { passo },
    });
    throw nonValido();
  };

  app.post('/api/attivazione/verifica', async (req) => {
    frena(req);
    const { token } = leggi(schemaVerifica, req.body);
    const trovato = await leggiCollegamento(d.sql, token, d.orologio(), false);
    if (!trovato) return rifiuta(req, 'verifica');
    await registra(d.sql, req, {
      azione: 'attivazione.aperta',
      operatoreId: trovato.operatore.id,
      dettagli: { scopo: trovato.c.scopo },
    });
    return { scopo: trovato.c.scopo, nome: trovato.operatore.nome };
  });

  app.post('/api/attivazione/prepara', async (req) => {
    frena(req);
    const corpo = leggi(schemaPrepara, req.body);
    const adesso = d.orologio();
    // Gli hash argon2 si calcolano fuori dalla transazione: sono lenti.
    const prima = await leggiCollegamento(d.sql, corpo.token, adesso, false);
    if (!prima) return rifiuta(req, 'prepara');
    const { scopo } = prima.c;
    const operatore = prima.operatore;

    let hashNuovo: string | null = null;
    let passwordGiusta = false;
    if (scopo === 'nuovo_secondo_fattore') {
      // Conferma con la password che l'operatore ha ancora.
      if (corpo.password === undefined || corpo.codice !== undefined) throw confermaErrata();
      if (operatore.password_hash) {
        passwordGiusta = await d.password.verifica(operatore.password_hash, corpo.password);
      } else {
        await d.password.verificaFinta(corpo.password);
      }
    } else {
      if (corpo.password === undefined) throw passwordNonAccettata();
      if (!passwordAccettabile(corpo.password, operatore)) throw passwordNonAccettata();
      if (scopo === 'nuova_password' && corpo.codice === undefined) throw confermaErrata();
      if (scopo === 'attivazione' && corpo.codice !== undefined) throw confermaErrata();
      hashNuovo = await d.password.hash(corpo.password);
    }

    type Esito =
      | { tipo: 'non_valido' }
      | { tipo: 'conferma_errata' }
      | { tipo: 'finito' }
      | { tipo: 'secondo_fattore'; segreto: string };

    const esito = await d.sql.begin(async (tx): Promise<Esito> => {
      await limitaAttesa(tx);
      const trovato = await leggiCollegamento(tx, corpo.token, adesso, true);
      if (!trovato || trovato.c.scopo !== scopo) return { tipo: 'non_valido' };
      const { c } = trovato;
      const op = trovato.operatore;

      if (scopo === 'nuova_password') {
        const codiceValido =
          op.totp_segreto !== null &&
          op.totp_attivato_il !== null &&
          corpo.codice !== undefined &&
          (await consumaCodice(
            tx,
            d,
            { id: op.id, totp_segreto: op.totp_segreto },
            corpo.codice,
            adesso,
          ));
        if (!codiceValido) {
          await contaErroreCollegamento(tx, c, adesso);
          await registra(tx, req, {
            azione: 'attivazione.conferma_errata',
            esito: 'negato',
            operatoreId: op.id,
            dettagli: { scopo },
          });
          return { tipo: 'conferma_errata' };
        }
        // Qui il lavoro è finito: la password nuova vale subito, il secondo fattore resta.
        const usato = await tx`
          update crm.attivazione
          set usato_il = ${adesso}, password_hash_provvisorio = null,
              totp_segreto_provvisorio = null
          where id = ${c.id} and usato_il is null and annullato_il is null returning id`;
        if (usato.length !== 1) return { tipo: 'non_valido' };
        await tx`
          update crm.operatore
          set password_hash = ${hashNuovo}, password_cambiata_il = ${adesso},
              aggiornato_il = ${adesso}
          where id = ${op.id}`;
        await chiudiSessioniOperatore(tx, op.id, 'credenziali_cambiate', adesso);
        await registra(tx, req, {
          azione: 'attivazione.completata',
          operatoreId: op.id,
          dettagli: { scopo },
        });
        return { tipo: 'finito' };
      }

      if (scopo === 'nuovo_secondo_fattore' && !passwordGiusta) {
        await contaErroreCollegamento(tx, c, adesso);
        await registra(tx, req, {
          azione: 'attivazione.conferma_errata',
          esito: 'negato',
          operatoreId: op.id,
          dettagli: { scopo },
        });
        return { tipo: 'conferma_errata' };
      }

      // Segreto provvisorio, cifrato come quello definitivo (C-4). Diventa vero solo a `completa`.
      const segreto = nuovoSegreto();
      await tx`
        update crm.attivazione
        set password_hash_provvisorio = ${hashNuovo},
            totp_segreto_provvisorio = ${cifra(d.config.chiaveSegreti, segreto, op.id)}
        where id = ${c.id}`;
      await registra(tx, req, {
        azione: 'attivazione.preparata',
        operatoreId: op.id,
        dettagli: { scopo },
      });
      return { tipo: 'secondo_fattore', segreto };
    });

    if (esito.tipo === 'non_valido') return rifiuta(req, 'prepara');
    if (esito.tipo === 'conferma_errata') throw confermaErrata();
    if (esito.tipo === 'finito') {
      d.avvisi.invia('password', { nome: operatore.nome, indirizzo: req.ip });
      return { secondoFattore: null };
    }
    return { secondoFattore: secondoFattoreNuovo(esito.segreto, operatore.email) };
  });

  app.post('/api/attivazione/completa', async (req) => {
    frena(req);
    const corpo = leggi(schemaCompleta, req.body);
    const adesso = d.orologio();

    type Esito =
      | { tipo: 'non_valido' }
      | { tipo: 'codice_errato' }
      | { tipo: 'fatto'; codici: string[]; nome: string; scopo: Scopo };

    const esito = await d.sql.begin(async (tx): Promise<Esito> => {
      await limitaAttesa(tx);
      const trovato = await leggiCollegamento(tx, corpo.token, adesso, true);
      if (!trovato) return { tipo: 'non_valido' };
      const { c, operatore } = trovato;
      // Senza il passo `prepara` non c'è niente da completare.
      if (
        c.totp_segreto_provvisorio === null ||
        (c.scopo === 'attivazione' && c.password_hash_provvisorio === null)
      ) {
        return { tipo: 'non_valido' };
      }
      let passo: number | null;
      try {
        const segreto = decifra(d.config.chiaveSegreti, c.totp_segreto_provvisorio, operatore.id);
        passo = verificaCodice(segreto, corpo.codice, adesso);
      } catch {
        passo = null;
      }
      if (passo === null) {
        await contaErroreCollegamento(tx, c, adesso);
        await registra(tx, req, {
          azione: 'attivazione.conferma_errata',
          esito: 'negato',
          operatoreId: operatore.id,
          dettagli: { scopo: c.scopo },
        });
        return { tipo: 'codice_errato' };
      }

      // Consumo atomico: il collegamento vale una volta sola e i campi provvisori si svuotano.
      const usato = await tx`
        update crm.attivazione
        set usato_il = ${adesso}, password_hash_provvisorio = null, totp_segreto_provvisorio = null
        where id = ${c.id} and usato_il is null and annullato_il is null returning id`;
      if (usato.length !== 1) return { tipo: 'non_valido' };

      // Il segreto è già cifrato per questo operatore: si sposta così com'è.
      if (c.scopo === 'attivazione') {
        await tx`
          update crm.operatore
          set password_hash = ${c.password_hash_provvisorio}, password_cambiata_il = ${adesso},
              totp_segreto = ${c.totp_segreto_provvisorio}, totp_attivato_il = ${adesso},
              totp_ultimo_passo = ${passo}, aggiornato_il = ${adesso}
          where id = ${operatore.id}`;
      } else {
        await tx`
          update crm.operatore
          set totp_segreto = ${c.totp_segreto_provvisorio}, totp_attivato_il = ${adesso},
              totp_ultimo_passo = ${passo}, aggiornato_il = ${adesso}
          where id = ${operatore.id}`;
      }
      const codici = nuoviCodiciRecupero();
      await sostituisciCodiciRecupero(tx, d, operatore.id, codici, adesso);
      await chiudiSessioniOperatore(tx, operatore.id, 'credenziali_cambiate', adesso);
      await registra(tx, req, {
        azione: 'attivazione.completata',
        operatoreId: operatore.id,
        dettagli: { scopo: c.scopo },
      });
      return { tipo: 'fatto', codici, nome: operatore.nome, scopo: c.scopo };
    });

    if (esito.tipo === 'non_valido') return rifiuta(req, 'completa');
    if (esito.tipo === 'codice_errato') throw confermaErrata();
    d.avvisi.invia(esito.scopo === 'attivazione' ? 'attivazione' : 'secondo_fattore', {
      nome: esito.nome,
      indirizzo: req.ip,
    });
    return { codiciRecupero: esito.codici };
  });
}
