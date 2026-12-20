/**
 * F-340: vincoli delle tabelle di accesso del CRM su PostgreSQL reale. Il database rifiuta ciò
 * che non deve mai esserci: segreti in chiaro, impronte che non sono impronte, due collegamenti
 * di attivazione aperti, campi provvisori rimasti dopo l'uso.
 * Ogni prova è una transazione del superutente di prova che viene annullata.
 */
import { createHash, randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from '../amministrazione.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
});

afterAll(async () => {
  await admin.end({ timeout: 5 });
});

type Tx = postgres.TransactionSql;
class Annulla extends Error {}

async function inProva<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  let esito: { valore: T } | undefined;
  try {
    await admin.begin(async (tx) => {
      esito = { valore: await fn(tx) };
      throw new Annulla();
    });
  } catch (e) {
    if (!(e instanceof Annulla)) throw e;
  }
  if (!esito) throw new Error('prova non eseguita');
  return esito.valore;
}

/** Nome del vincolo violato (o messaggio) di un'istruzione, dentro un savepoint. */
async function vincoloDi(tx: Tx, fn: (s: Tx) => Promise<unknown>): Promise<string> {
  try {
    await tx.savepoint((s) => fn(s as unknown as Tx));
  } catch (e) {
    const err = e as postgres.PostgresError;
    return err.constraint_name ?? err.message;
  }
  return 'ACCETTATO';
}

const impronta = () => createHash('sha256').update(randomBytes(32)).digest('hex');
const HASH_FINTO = '$argon2id$v=19$m=65536,t=3,p=1$c2FsZQ$aGFzaA';
const CIFRATO = 'v1.AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBA.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC';
const SEGRETO_IN_CHIARO = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

async function nuovoOperatore(tx: Tx): Promise<string> {
  const [o] = await tx<{ id: string }[]>`
    insert into crm.operatore (email, nome)
    values (${`op-${randomBytes(6).toString('hex')}@esempio.test`}, 'Operatore di prova')
    returning id`;
  if (!o) throw new Error('operatore non creato');
  return o.id;
}

const tra = (minuti: number) => new Date(Date.now() + minuti * 60_000);
const tra24Ore = () => tra(24 * 60);
const traUnOra = () => tra(60);
const traUnMinuto = () => tra(1);

describe('crm.operatore', () => {
  it('accetta un operatore senza credenziali e poi con hash e segreto cifrato', async () => {
    const r = await inProva(async (tx) => {
      const id = await nuovoOperatore(tx);
      return vincoloDi(
        tx,
        (s) => s`update crm.operatore set password_hash = ${HASH_FINTO}, totp_segreto = ${CIFRATO},
                 totp_attivato_il = now(), totp_ultimo_passo = 1 where id = ${id}`,
      );
    });
    expect(r).toBe('ACCETTATO');
  });

  it('rifiuta email non minuscola, email doppia e nome vuoto', async () => {
    const r = await inProva(async (tx) => {
      await tx`insert into crm.operatore (email, nome) values ('doppia@esempio.test', 'Uno')`;
      return [
        await vincoloDi(
          tx,
          (s) => s`insert into crm.operatore (email, nome) values ('Maiuscola@esempio.test', 'X')`,
        ),
        await vincoloDi(
          tx,
          (s) => s`insert into crm.operatore (email, nome) values ('doppia@esempio.test', 'Due')`,
        ),
        await vincoloDi(
          tx,
          (s) => s`insert into crm.operatore (email, nome) values ('vuoto@esempio.test', '  ')`,
        ),
      ];
    });
    expect(r).toEqual(['operatore_email_minuscola', 'operatore_email_unica', 'operatore_nome']);
  });

  it('rifiuta una credenziale che non è un hash argon2id e un segreto TOTP in chiaro', async () => {
    const r = await inProva(async (tx) => {
      const id = await nuovoOperatore(tx);
      return [
        await vincoloDi(
          tx,
          (s) =>
            s`update crm.operatore set password_hash = 'frase lunga in chiaro' where id = ${id}`,
        ),
        await vincoloDi(
          tx,
          (s) => s`update crm.operatore set password_hash = ${impronta()} where id = ${id}`,
        ),
        await vincoloDi(
          tx,
          (s) => s`update crm.operatore set totp_segreto = ${SEGRETO_IN_CHIARO} where id = ${id}`,
        ),
        await vincoloDi(
          tx,
          (s) => s`update crm.operatore set totp_attivato_il = now() where id = ${id}`,
        ),
      ];
    });
    expect(r).toEqual([
      'operatore_password_hash',
      'operatore_password_hash',
      'operatore_totp_cifrato',
      'operatore_totp_attivato',
    ]);
  });
});

describe('crm.attivazione', () => {
  const apri = (s: Tx, operatore: string, token = impronta()) => s`
    insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il)
    values (${operatore}, 'attivazione', ${token}, ${tra24Ore()})`;

  it('un solo collegamento aperto per operatore: il nuovo vuole il vecchio annullato', async () => {
    const r = await inProva(async (tx) => {
      const op = await nuovoOperatore(tx);
      const altro = await nuovoOperatore(tx);
      await apri(tx, op);
      const secondo = await vincoloDi(tx, (s) => apri(s, op));
      const altroOperatore = await vincoloDi(tx, (s) => apri(s, altro));
      await tx`update crm.attivazione set annullato_il = now() where operatore_id = ${op}`;
      const dopoAnnullo = await vincoloDi(tx, (s) => apri(s, op));
      return { secondo, altroOperatore, dopoAnnullo };
    });
    expect(r).toEqual({
      secondo: 'attivazione_una_aperta',
      altroOperatore: 'ACCETTATO',
      dopoAnnullo: 'ACCETTATO',
    });
  });

  it('nel database va solo l’impronta del token, e non due volte', async () => {
    const r = await inProva(async (tx) => {
      const op = await nuovoOperatore(tx);
      const altro = await nuovoOperatore(tx);
      const token = impronta();
      await apri(tx, op, token);
      return [
        await vincoloDi(tx, (s) => apri(s, altro, randomBytes(32).toString('base64url'))),
        await vincoloDi(tx, (s) => apri(s, altro, token)),
        await vincoloDi(
          tx,
          (s) => s`insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il)
                   values (${altro}, 'altro_scopo', ${impronta()}, ${tra24Ore()})`,
        ),
      ];
    });
    expect(r).toEqual(['attivazione_token_hash', 'attivazione_token_unico', 'attivazione_scopo']);
  });

  it('i campi provvisori: cifrati, e svuotati quando il collegamento è usato o annullato', async () => {
    const r = await inProva(async (tx) => {
      const op = await nuovoOperatore(tx);
      await apri(tx, op);
      const dove = tx`operatore_id = ${op}`;
      const inChiaro = await vincoloDi(
        tx,
        (s) =>
          s`update crm.attivazione set totp_segreto_provvisorio = ${SEGRETO_IN_CHIARO} where ${dove}`,
      );
      await tx`update crm.attivazione set password_hash_provvisorio = ${HASH_FINTO},
               totp_segreto_provvisorio = ${CIFRATO} where ${dove}`;
      const usatoPieno = await vincoloDi(
        tx,
        (s) => s`update crm.attivazione set usato_il = now() where ${dove}`,
      );
      const annullatoPieno = await vincoloDi(
        tx,
        (s) =>
          s`update crm.attivazione set annullato_il = now(), password_hash_provvisorio = null where ${dove}`,
      );
      const usatoVuoto = await vincoloDi(
        tx,
        (s) => s`update crm.attivazione set usato_il = now(), password_hash_provvisorio = null,
                 totp_segreto_provvisorio = null where ${dove}`,
      );
      return { inChiaro, usatoPieno, annullatoPieno, usatoVuoto };
    });
    expect(r).toEqual({
      inChiaro: 'attivazione_totp_cifrato',
      usatoPieno: 'attivazione_provvisori_svuotati',
      annullatoPieno: 'attivazione_provvisori_svuotati',
      usatoVuoto: 'ACCETTATO',
    });
  });
});

describe('crm: sessioni, sfide, codici e blocchi tengono solo impronte', () => {
  it('rifiuta valori che non sono impronte di 64 cifre esadecimali', async () => {
    const r = await inProva(async (tx) => {
      const op = await nuovoOperatore(tx);
      const chiaro = randomBytes(32).toString('base64url');
      return [
        await vincoloDi(
          tx,
          (s) => s`insert into crm.sessione (token_hash, operatore_id, scade_il, user_agent_hash)
                   values (${chiaro}, ${op}, ${traUnOra()}, ${impronta()})`,
        ),
        await vincoloDi(
          tx,
          (s) => s`insert into crm.sessione (token_hash, operatore_id, scade_il, user_agent_hash)
                   values (${impronta()}, ${op}, ${traUnOra()}, 'Mozilla/5.0')`,
        ),
        await vincoloDi(
          tx,
          (s) =>
            s`insert into crm.sfida (token_hash, scade_il) values (${chiaro}, ${traUnMinuto()})`,
        ),
        await vincoloDi(
          tx,
          (s) =>
            s`insert into crm.codice_recupero (operatore_id, codice_hash) values (${op}, 'ABCD-EFGH-IJKL-MNOP')`,
        ),
        await vincoloDi(
          tx,
          (s) => s`insert into crm.blocco_accesso (chiave) values ('qualcuno@esempio.test')`,
        ),
      ];
    });
    expect(r).toEqual([
      'sessione_token_hash',
      'sessione_user_agent_hash',
      'sfida_token_hash',
      'codice_recupero_hash',
      'blocco_accesso_chiave',
    ]);
  });

  it('una sessione si chiude con un motivo dell’elenco, e non senza', async () => {
    const r = await inProva(async (tx) => {
      const op = await nuovoOperatore(tx);
      const [s0] = await tx<{ id: string }[]>`
        insert into crm.sessione (token_hash, operatore_id, scade_il, user_agent_hash)
        values (${impronta()}, ${op}, ${traUnOra()}, ${impronta()}) returning id`;
      const id = s0?.id ?? '';
      return [
        await vincoloDi(tx, (s) => s`update crm.sessione set chiusa_il = now() where id = ${id}`),
        await vincoloDi(
          tx,
          (s) =>
            s`update crm.sessione set chiusa_il = now(), motivo_chiusura = 'boh' where id = ${id}`,
        ),
        await vincoloDi(
          tx,
          (s) =>
            s`update crm.sessione set chiusa_il = now(), motivo_chiusura = 'uscita' where id = ${id}`,
        ),
      ];
    });
    expect(r).toEqual(['sessione_chiusura', 'sessione_motivo_chiusura', 'ACCETTATO']);
  });

  it('una sfida può non avere un operatore (email inesistente o credenziale sbagliata)', async () => {
    const r = await inProva((tx) =>
      vincoloDi(
        tx,
        (s) =>
          s`insert into crm.sfida (token_hash, scade_il) values (${impronta()}, ${traUnMinuto()})`,
      ),
    );
    expect(r).toBe('ACCETTATO');
  });

  it('rete di sicurezza sulle durate: 24 ore il collegamento, 5 minuti la sfida, 12 ore la sessione', async () => {
    const r = await inProva(async (tx) => {
      const op = await nuovoOperatore(tx);
      const sessione = (s: Tx, scade: Date) => s`
        insert into crm.sessione (token_hash, operatore_id, scade_il, user_agent_hash)
        values (${impronta()}, ${op}, ${scade}, ${impronta()})`;
      const sfida = (s: Tx, scade: Date) =>
        s`insert into crm.sfida (token_hash, scade_il) values (${impronta()}, ${scade})`;
      const attivazione = (s: Tx, scade: Date) => s`
        insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il)
        values (${op}, 'attivazione', ${impronta()}, ${scade})`;
      return [
        await vincoloDi(tx, (s) => sessione(s, tra(12 * 60 - 1))),
        await vincoloDi(tx, (s) => sessione(s, tra(12 * 60 + 5))),
        await vincoloDi(tx, (s) => sfida(s, tra(4))),
        await vincoloDi(tx, (s) => sfida(s, tra(10))),
        await vincoloDi(tx, (s) => attivazione(s, tra(24 * 60 + 5))),
        await vincoloDi(tx, (s) => attivazione(s, tra(24 * 60 - 1))),
      ];
    });
    expect(r).toEqual([
      'ACCETTATO',
      'sessione_durata',
      'ACCETTATO',
      'sfida_durata',
      'attivazione_durata',
      'ACCETTATO',
    ]);
  });
});
