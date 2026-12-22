/**
 * F-340: registro del CRM su PostgreSQL reale. Catena di hash, attore fissato dal ruolo della
 * connessione, sola aggiunta, verifica dei tre tipi di manomissione.
 *
 * Ogni prova lavora in una transazione del superutente di prova che alla fine viene annullata:
 * il registro del database dei test resta com'era e le altre prove non vedono nulla. Dentro la
 * transazione l'identità passa ai ruoli del CRM con `SET LOCAL SESSION AUTHORIZATION`, che cambia
 * `session_user` come una connessione vera.
 */
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from '../amministrazione.js';
import { scriviRegistroCrm, verificaRegistroCrm, type VoceRegistroCrm } from './registro.js';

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

class Annulla extends Error {}

/** Esegue `fn` in una transazione che viene sempre annullata e ne restituisce il risultato. */
async function inProva<T>(fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  let esito: { valore: T } | undefined;
  try {
    await admin.begin(async (tx) => {
      // Lo stesso lock del trigger: nessun'altra prova aggiunge righe mentre questa lavora.
      await tx`select pg_advisory_xact_lock(hashtextextended('crm.registro', 0))`;
      esito = { valore: await fn(tx) };
      throw new Annulla();
    });
  } catch (e) {
    if (!(e instanceof Annulla)) throw e;
  }
  if (!esito) throw new Error('prova non eseguita');
  return esito.valore;
}

const come = (tx: postgres.TransactionSql, ruolo: string) =>
  tx.unsafe(`SET LOCAL SESSION AUTHORIZATION ${ruolo}`);
const comeAdmin = (tx: postgres.TransactionSql) => tx.unsafe('RESET SESSION AUTHORIZATION');

/** Errore di un'istruzione dentro un savepoint: la transazione della prova resta usabile. */
async function erroreDi(
  tx: postgres.TransactionSql,
  fn: (s: postgres.TransactionSql) => Promise<unknown>,
) {
  try {
    await tx.savepoint((s) => fn(s as unknown as postgres.TransactionSql));
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('l’istruzione doveva fallire');
}

async function testa(tx: postgres.TransactionSql): Promise<number> {
  const [t] = await tx<{ progressivo: string }[]>`select progressivo from crm.registro_testa`;
  return t ? Number(t.progressivo) : 0;
}

const voce = (attore: VoceRegistroCrm['attore'], azione: string): VoceRegistroCrm => ({
  attore,
  azione,
  dettagli: { prova: true },
  ip: '127.0.0.1',
  userAgent: 'prova',
  requestId: 'req-prova',
});

/** Tre righe valide: due del servizio, una di un comando. Restituisce i progressivi. */
async function treRighe(tx: postgres.TransactionSql): Promise<number[]> {
  await come(tx, 'crm_app');
  const a = await scriviRegistroCrm(tx, voce('operatore', 'accesso.riuscito'));
  const b = await scriviRegistroCrm(tx, voce('sistema', 'riepiloghi.calcolati'));
  await come(tx, 'crm_ops');
  const c = await scriviRegistroCrm(tx, voce('comando', 'operatore.creato'));
  await comeAdmin(tx);
  return [a, b, c];
}

describe('crm.registro: catena', () => {
  it('progressivo, ora e hash li mette il database, e la catena torna', async () => {
    const r = await inProva(async (tx) => {
      const base = await testa(tx);
      const prima = await verificaRegistroCrm(tx);
      const progressivi = await treRighe(tx);
      const righe = await tx<
        {
          progressivo: string;
          il: Date;
          hash: string;
          hash_prec: string | null;
          ricalcolato: string;
        }[]
      >`select r.progressivo, r.il, r.hash, r.hash_prec, crm.registro_hash(r) as ricalcolato
        from crm.registro r where r.progressivo > ${base} order by r.progressivo`;
      const [ora] = await tx<{ adesso: Date }[]>`select now() as adesso`;
      return {
        base,
        prima,
        progressivi,
        righe,
        ora,
        dopo: await verificaRegistroCrm(tx),
        testa: await testa(tx),
      };
    });
    expect(r.prima.integra).toBe(true);
    expect(r.progressivi).toEqual([r.base + 1, r.base + 2, r.base + 3]);
    expect(r.testa).toBe(r.base + 3);
    expect(r.righe).toHaveLength(3);
    for (const [i, riga] of r.righe.entries()) {
      expect(riga.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(riga.hash).toBe(riga.ricalcolato);
      expect(riga.il.getTime()).toBe(r.ora?.adesso.getTime());
      if (i > 0) expect(riga.hash_prec).toBe(r.righe[i - 1]?.hash);
    }
    expect(r.dopo).toMatchObject({ integra: true, righe: r.prima.righe + 3, motivo: null });
  });

  it('chi scrive non sceglie numero, progressivo, ora e hash: non sono colonne inseribili', async () => {
    const msg = await inProva(async (tx) => {
      const esiti: string[] = [];
      for (const ruolo of ['crm_app', 'crm_ops']) {
        await come(tx, ruolo);
        const attore = ruolo === 'crm_app' ? 'operatore' : 'comando';
        for (const [colonna, valore] of [
          ['id', '999999'],
          ['progressivo', '999999'],
          ['il', '2001-01-01T00:00:00Z'],
          ['hash', 'falso'],
          ['hash_prec', 'falso'],
        ] as const) {
          esiti.push(
            await erroreDi(tx, (s) =>
              s.unsafe(
                `insert into crm.registro (attore, azione, ${colonna}) values ($1, 'prova.scritta', $2)`,
                [attore, valore],
              ),
            ),
          );
        }
      }
      return esiti;
    });
    expect(msg).toHaveLength(10);
    for (const m of msg) expect(m).toContain('permission denied for table registro');
  });
});

describe('crm.registro: attore fissato dal ruolo della connessione', () => {
  it('il servizio non scrive righe «da comando»', async () => {
    const msg = await inProva(async (tx) => {
      await come(tx, 'crm_app');
      return erroreDi(tx, (s) => scriviRegistroCrm(s, voce('comando', 'operatore.creato')));
    });
    expect(msg).toContain('il servizio non può scrivere righe con attore comando');
  });

  it('i comandi non scrivono righe «da operatore» né «di sistema»', async () => {
    const msg = await inProva(async (tx) => {
      await come(tx, 'crm_ops');
      return [
        await erroreDi(tx, (s) => scriviRegistroCrm(s, voce('operatore', 'accesso.riuscito'))),
        await erroreDi(tx, (s) => scriviRegistroCrm(s, voce('sistema', 'riepiloghi.calcolati'))),
      ];
    });
    expect(msg[0]).toContain('i comandi non possono scrivere righe con attore operatore');
    expect(msg[1]).toContain('i comandi non possono scrivere righe con attore sistema');
  });

  it('nessun’altra connessione scrive, nemmeno il superutente o il proprietario', async () => {
    const msg = await inProva(async (tx) => {
      const superutente = await erroreDi(tx, (s) =>
        scriviRegistroCrm(s, voce('sistema', 'prova.scritta')),
      );
      await tx.unsafe('SET LOCAL ROLE app_owner');
      const proprietario = await erroreDi(tx, (s) =>
        scriviRegistroCrm(s, voce('comando', 'prova.scritta')),
      );
      return [superutente, proprietario];
    });
    for (const m of msg) expect(m).toContain('scrittura riservata alle connessioni del CRM');
  });
});

describe('crm.registro: solo aggiunte', () => {
  it('UPDATE, DELETE e TRUNCATE sono rifiutati anche al superutente e al proprietario', async () => {
    const msg = await inProva(async (tx) => {
      const [, secondo] = await treRighe(tx);
      const esiti: string[] = [];
      for (const ruolo of [null, 'app_owner']) {
        if (ruolo) await tx.unsafe(`SET LOCAL ROLE ${ruolo}`);
        esiti.push(
          await erroreDi(
            tx,
            (s) => s`update crm.registro set azione = 'altra' where progressivo = ${secondo ?? 0}`,
          ),
          await erroreDi(
            tx,
            (s) => s`delete from crm.registro where progressivo = ${secondo ?? 0}`,
          ),
          await erroreDi(tx, (s) => s`truncate crm.registro`),
        );
      }
      return esiti;
    });
    expect(msg).toHaveLength(6);
    for (const m of msg) expect(m).toContain('crm.registro è solo in aggiunta');
  });
});

describe('crm.registro_verifica: manomissioni', () => {
  /** Il superutente di prova spegne i trigger per la sola transazione e manomette. */
  async function manomessa(azione: (tx: postgres.TransactionSql, p: number[]) => Promise<unknown>) {
    return inProva(async (tx) => {
      const progressivi = await treRighe(tx);
      await tx.unsafe('SET LOCAL session_replication_role = replica');
      await azione(tx, progressivi);
      await tx.unsafe('SET LOCAL session_replication_role = origin');
      await come(tx, 'crm_ops');
      return { progressivi, esito: await verificaRegistroCrm(tx) };
    });
  }

  it('riga alterata', async () => {
    const r = await manomessa(
      (tx, p) =>
        tx`update crm.registro set azione = 'accesso.fallito' where progressivo = ${p[1] ?? 0}`,
    );
    expect(r.esito).toMatchObject({
      integra: false,
      primoAnelloRotto: r.progressivi[1],
      motivo: 'riga_alterata',
    });
  });

  it('dettagli alterati', async () => {
    const r = await manomessa(
      (tx, p) =>
        tx`update crm.registro set dettagli = '{"prova": false}'::jsonb where progressivo = ${p[0] ?? 0}`,
    );
    expect(r.esito).toMatchObject({ primoAnelloRotto: r.progressivi[0], motivo: 'riga_alterata' });
  });

  it('riga tolta in mezzo', async () => {
    const r = await manomessa(
      (tx, p) => tx`delete from crm.registro where progressivo = ${p[1] ?? 0}`,
    );
    expect(r.esito).toMatchObject({
      integra: false,
      primoAnelloRotto: r.progressivi[2],
      motivo: 'catena_interrotta',
    });
  });

  it('ultima riga tolta', async () => {
    const r = await manomessa(
      (tx, p) => tx`delete from crm.registro where progressivo = ${p[2] ?? 0}`,
    );
    expect(r.esito).toMatchObject({
      integra: false,
      primoAnelloRotto: r.progressivi[2],
      motivo: 'coda_mancante',
    });
  });
});

describe('crm.registro: ricerca dell’avviso non partito', () => {
  it('usa il suo indice e non scorre il registro, che cresce sempre', async () => {
    const sessione = '00000000-0000-4000-8000-00000000abcd';
    const r = await inProva(async (tx) => {
      await come(tx, 'crm_app');
      // Righe di altro, prima e dopo: anche con la stessa sessione non devono entrare nell'indice.
      const altre = () => tx`
        insert into crm.registro (attore, azione, dettagli)
        select 'sistema', 'azienda.aperta', ${tx.json({ sessione })} from generate_series(1, 1500)`;
      await altre();
      for (const azione of ['accesso.riuscito', 'avviso.fallito']) {
        await scriviRegistroCrm(tx, { ...voce('sistema', azione), dettagli: { sessione } });
      }
      await altre();
      await comeAdmin(tx);
      await tx`analyze crm.registro`;
      // La stessa ricerca di GET /api/sessione, senza il filtro sull'operatore.
      const cerca = () => tx`
        select 1 from crm.registro
        where azione = 'avviso.fallito' and dettagli->>'sessione' = ${sessione}
          and progressivo > (
            select progressivo from crm.registro
            where azione = 'accesso.riuscito' and dettagli->>'sessione' = ${sessione}
            order by il desc limit 1)
        limit 1`;
      const piano = await tx<{ 'QUERY PLAN': string }[]>`explain ${cerca()}`;
      return {
        trovate: (await cerca()).length,
        piano: piano.map((x) => x['QUERY PLAN']).join('\n'),
      };
    });
    expect(r.trovate).toBe(1);
    expect(r.piano.match(/registro_accesso_sessione_idx/g)).toHaveLength(2);
    expect(r.piano).not.toContain('Seq Scan');
  });
});
