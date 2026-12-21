/**
 * F-341: tabelle di lavoro e pulizia del CRM su PostgreSQL reale. Il servizio (`crm_app`) scrive
 * la scheda di un'azienda vera senza poter leggere le tabelle del programma; i vincoli tengono
 * un solo referente principale e niente doppioni; la pulizia svuota i campi provvisori scaduti.
 * Ogni prova è una transazione del superutente di prova che viene annullata.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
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

async function esitoDi(tx: Tx, fn: (s: Tx) => Promise<unknown>): Promise<string> {
  try {
    await tx.savepoint((s) => fn(s as unknown as Tx));
  } catch (e) {
    const err = e as postgres.PostgresError;
    return err.constraint_name ?? err.message;
  }
  return 'ACCETTATO';
}

const come = (tx: Tx, ruolo: string) => tx.unsafe(`SET LOCAL SESSION AUTHORIZATION ${ruolo}`);
const comeAdmin = (tx: Tx) => tx.unsafe('RESET SESSION AUTHORIZATION');
const impronta = () => createHash('sha256').update(randomBytes(32)).digest('hex');
const HASH_FINTO = '$argon2id$v=19$m=65536,t=3,p=1$c2FsZQ$aGFzaA';
const CIFRATO = 'v1.AAAAAAAAAAAAAAAA.BBBBBBBBBBBBBBBBBBBBBA.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC';

/** Un'azienda del programma e un operatore del CRM, creati dal superutente di prova. */
async function scenario(tx: Tx): Promise<{ azienda: string; operatore: string }> {
  const azienda = randomUUID();
  await tx`insert into tenant (id, ragione_sociale) values (${azienda}, 'Azienda di prova CRM')`;
  const [o] = await tx<{ id: string }[]>`
    insert into crm.operatore (email, nome)
    values (${`op-${randomBytes(6).toString('hex')}@esempio.test`}, 'Operatore di prova')
    returning id`;
  return { azienda, operatore: o?.id ?? '' };
}

describe('crm: lavoro commerciale scritto dal servizio', () => {
  it('crm_app scrive scheda, referente, nota, promemoria ed etichetta di un’azienda vera', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      await come(tx, 'crm_app');
      const esiti = [
        await esitoDi(
          tx,
          (
            s,
          ) => s`insert into crm.azienda_scheda (azienda_id, fine_prova, assegnatario_id, aggiornato_da)
                   values (${azienda}, '2027-01-15', ${operatore}, ${operatore})`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.referente (azienda_id, nome, principale, creato_da)
                   values (${azienda}, 'Referente di prova', true, ${operatore})`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.nota (azienda_id, tipo, testo, autore_id)
                   values (${azienda}, 'telefonata', 'Richiamare a gennaio', ${operatore})`,
        ),
        await esitoDi(
          tx,
          (
            s,
          ) => s`insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da)
                   values (${azienda}, 'Richiamare', '2027-01-10', ${operatore}, ${operatore})`,
        ),
        await esitoDi(
          tx,
          (
            s,
          ) => s`with e as (insert into crm.etichetta (nome, colore) values ('Da seguire', 'ambra') returning id)
                   insert into crm.azienda_etichetta (azienda_id, etichetta_id) select ${azienda}, id from e`,
        ),
      ];
      // La chiave esterna controlla che l'azienda esista senza dare al servizio la lettura.
      const inesistente = await esitoDi(
        tx,
        (s) => s`insert into crm.azienda_scheda (azienda_id) values (${randomUUID()})`,
      );
      const lettura = await esitoDi(
        tx,
        (s) => s`select id from public.tenant where id = ${azienda}`,
      );
      return { esiti, inesistente, lettura };
    });
    expect(r.esiti).toEqual(Array.from({ length: 5 }, () => 'ACCETTATO'));
    expect(r.inesistente).toBe('azienda_scheda_azienda_id_fkey');
    expect(r.lettura).toContain('permission denied for table tenant');
  });

  it('il servizio non cancella note, referenti, promemoria e schede', async () => {
    const r = await inProva(async (tx) => {
      await come(tx, 'crm_app');
      const esiti: string[] = [];
      for (const t of ['nota', 'referente', 'promemoria', 'azienda_scheda', 'riepilogo_azienda']) {
        esiti.push(await esitoDi(tx, (s) => s.unsafe(`delete from crm.${t}`)));
      }
      return esiti;
    });
    for (const e of r) expect(e).toContain('permission denied for table');
  });

  it('il servizio aggiorna contenuto e stato, mai autore, azienda o data di creazione (L-14)', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      await tx`insert into crm.referente (azienda_id, nome, creato_da)
               values (${azienda}, 'Referente', ${operatore})`;
      await tx`insert into crm.nota (azienda_id, tipo, testo, autore_id)
               values (${azienda}, 'altro', 'Testo', ${operatore})`;
      await tx`insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da)
               values (${azienda}, 'Titolo', '2027-02-01', ${operatore}, ${operatore})`;
      await come(tx, 'crm_app');
      const prova = (tabella: string, modifica: string) =>
        esitoDi(tx, (s) =>
          s.unsafe(`update crm.${tabella} set ${modifica} where azienda_id = '${azienda}'`),
        );
      const ammessi = [
        await prova(
          'nota',
          `tipo = 'email', testo = 'Nuovo', modificata_il = now(),
           modificata_da = '${operatore}'`,
        ),
        await prova('nota', `eliminata_il = now()`),
        await prova(
          'promemoria',
          `titolo = 'Nuovo', scadenza = '2027-03-01', assegnatario_id = '${operatore}'`,
        ),
        await prova(
          'promemoria',
          `stato = 'completato', completato_il = now(), completato_da = '${operatore}',
           nota_esito_id = (select id from crm.nota where azienda_id = '${azienda}')`,
        ),
        await prova(
          'referente',
          `nome = 'Nuovo', ruolo = 'Titolare', telefono = '000', email = 'a@esempio.test',
           principale = true, aggiornato_il = now()`,
        ),
        await prova('referente', `eliminato_il = now()`),
      ];
      const vietati: Record<string, string> = {};
      for (const [tabella, colonne] of Object.entries({
        nota: ['id', 'azienda_id', 'autore_id', 'creato_il', 'chiave_invio', 'versione'],
        promemoria: ['id', 'azienda_id', 'creato_da', 'creato_il', 'chiave_invio', 'versione'],
        referente: ['id', 'azienda_id', 'creato_da', 'creato_il', 'versione'],
      })) {
        for (const c of colonne) vietati[`${tabella}.${c}`] = await prova(tabella, `${c} = ${c}`);
      }
      return { ammessi, vietati };
    });
    expect(r.ammessi).toEqual(Array.from({ length: 6 }, () => 'ACCETTATO'));
    for (const [colonna, e] of Object.entries(r.vietati)) {
      expect(e, colonna).toContain('permission denied for table');
    }
  });

  it('la versione la mette il database: parte da 1 e cresce solo se cambia ciò che si vede (F-356)', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      await come(tx, 'crm_app');
      // Un valore scelto dal servizio non conta.
      await tx`insert into crm.nota (azienda_id, tipo, testo, autore_id, versione)
               values (${azienda}, 'altro', 'Testo', ${operatore}, 90)`;
      await tx`insert into crm.referente (azienda_id, nome, creato_da, versione)
               values (${azienda}, 'Referente', ${operatore}, 90)`;
      await tx`insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da, versione)
               values (${azienda}, 'Titolo', '2027-02-01', ${operatore}, ${operatore}, 90)`;
      const versioni = async () => {
        const [v] = await tx<{ n: number; r: number; p: number }[]>`
          select (select versione from crm.nota where azienda_id = ${azienda}) as n,
                 (select versione from crm.referente where azienda_id = ${azienda}) as r,
                 (select versione from crm.promemoria where azienda_id = ${azienda}) as p`;
        return v && [v.n, v.r, v.p];
      };
      const nate = await versioni();
      await tx`update crm.promemoria set stato = 'annullato' where azienda_id = ${azienda}`;
      await tx`update crm.referente set principale = true where azienda_id = ${azienda}`;
      await tx`update crm.nota set eliminata_il = now() where azienda_id = ${azienda}`;
      const cambiate = await versioni();
      // Come fa la pulizia: il collegamento alla nota non è una modifica di chi lavora.
      await tx`update crm.promemoria set nota_esito_id = null where azienda_id = ${azienda}`;
      const senzaAutore = await esitoDi(
        tx,
        (s) => s`update crm.nota set modificata_il = now() where azienda_id = ${azienda}`,
      );
      return { nate, cambiate, fine: await versioni(), senzaAutore };
    });
    expect(r).toEqual({
      nate: [1, 1, 1],
      cambiate: [2, 2, 2],
      fine: [2, 2, 2],
      senzaAutore: 'nota_modificata',
    });
  });

  it('i comandi sul server non vedono il lavoro commerciale', async () => {
    const r = await inProva(async (tx) => {
      await come(tx, 'crm_ops');
      return [
        await esitoDi(tx, (s) => s`select 1 from crm.nota`),
        await esitoDi(tx, (s) => s`select 1 from crm.referente`),
        await esitoDi(tx, (s) => s`select 1 from crm.riepilogo_azienda`),
        await esitoDi(tx, (s) => s`select * from crm.pulizia()`),
      ];
    });
    for (const e of r) expect(e).toContain('permission denied');
  });
});

describe('crm: vincoli del lavoro commerciale', () => {
  it('un solo referente principale per azienda, tra quelli non eliminati', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      const nuovo = (s: Tx, principale: boolean) => s`
        insert into crm.referente (azienda_id, nome, principale, creato_da)
        values (${azienda}, 'Referente', ${principale}, ${operatore})`;
      await nuovo(tx, true);
      const secondo = await esitoDi(tx, (s) => nuovo(s, true));
      const nonPrincipale = await esitoDi(tx, (s) => nuovo(s, false));
      await tx`update crm.referente set eliminato_il = now() where azienda_id = ${azienda} and principale`;
      const dopoEliminazione = await esitoDi(tx, (s) => nuovo(s, true));
      return { secondo, nonPrincipale, dopoEliminazione };
    });
    expect(r).toEqual({
      secondo: 'referente_un_principale',
      nonPrincipale: 'ACCETTATO',
      dopoEliminazione: 'ACCETTATO',
    });
  });

  it('la stessa chiave di invio non crea due note né due promemoria', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      const nota = (s: Tx, chiave: string | null) => s`
        insert into crm.nota (azienda_id, tipo, testo, autore_id, chiave_invio)
        values (${azienda}, 'altro', 'Testo', ${operatore}, ${chiave})`;
      const promemoria = (s: Tx, chiave: string) => s`
        insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da, chiave_invio)
        values (${azienda}, 'Titolo', '2027-02-01', ${operatore}, ${operatore}, ${chiave})`;
      await nota(tx, 'chiave-uno-1234');
      await promemoria(tx, 'chiave-uno-1234');
      return [
        await esitoDi(tx, (s) => nota(s, 'chiave-uno-1234')),
        await esitoDi(tx, (s) => nota(s, 'chiave-due-1234')),
        await esitoDi(tx, (s) => nota(s, null)),
        await esitoDi(tx, (s) => nota(s, null)),
        await esitoDi(tx, (s) => promemoria(s, 'chiave-uno-1234')),
      ];
    });
    expect(r).toEqual([
      'nota_chiave_invio_unica',
      'ACCETTATO',
      'ACCETTATO',
      'ACCETTATO',
      'promemoria_chiave_invio_unica',
    ]);
  });

  it('valori fuori elenco, testi vuoti o troppo lunghi, etichette doppie', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      await tx`insert into crm.etichetta (nome, colore) values ('Catena', 'blu')`;
      return [
        await esitoDi(
          tx,
          (s) =>
            s`insert into crm.azienda_scheda (azienda_id, stato_commerciale) values (${azienda}, 'boh')`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.nota (azienda_id, tipo, testo, autore_id)
                   values (${azienda}, 'fax', 'Testo', ${operatore})`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.nota (azienda_id, tipo, testo, autore_id)
                   values (${azienda}, 'altro', ${'x'.repeat(5001)}, ${operatore})`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.nota (azienda_id, tipo, testo, autore_id)
                   values (${azienda}, 'altro', '   ', ${operatore})`,
        ),
        await esitoDi(
          tx,
          (
            s,
          ) => s`insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id, creato_da, stato)
                   values (${azienda}, 'Titolo', '2027-02-01', ${operatore}, ${operatore}, 'completato')`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.etichetta (nome, colore) values ('  catena ', 'verde')`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.etichetta (nome, colore) values ('Altra', '#ff0000')`,
        ),
        await esitoDi(
          tx,
          (s) => s`insert into crm.riepilogo_azienda
                     (azienda_id, ragione_sociale, stato, piano, iscritta_il, calcolato_il, indicatore_regola)
                   values (${azienda}, 'X', 'prova', 'base', '2026-12-01', now(), 9)`,
        ),
      ];
    });
    expect(r).toEqual([
      'azienda_scheda_stato_commerciale',
      'nota_tipo',
      'nota_testo',
      'nota_testo',
      'promemoria_completato',
      'etichetta_nome_unico',
      'etichetta_colore',
      'riepilogo_indicatore_regola',
    ]);
  });

  it('i riepiloghi spariscono con l’azienda; il lavoro commerciale la trattiene', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      await tx`insert into crm.riepilogo_azienda
                 (azienda_id, ragione_sociale, stato, piano, iscritta_il, calcolato_il)
               values (${azienda}, 'X', 'prova', 'base', '2026-12-01', now())`;
      await tx`insert into crm.utilizzo_giornaliero (azienda_id, giorno, modulo, operazioni)
               values (${azienda}, '2026-12-19', 'registri', 4)`;
      await tx`insert into crm.nota (azienda_id, tipo, testo, autore_id)
               values (${azienda}, 'altro', 'Testo', ${operatore})`;
      const conNota = await esitoDi(tx, (s) => s`delete from tenant where id = ${azienda}`);
      await tx`delete from crm.nota where azienda_id = ${azienda}`;
      const senzaNota = await esitoDi(tx, (s) => s`delete from tenant where id = ${azienda}`);
      const [resto] = await tx<{ n: number }[]>`
        select (select count(*) from crm.riepilogo_azienda where azienda_id = ${azienda})::int
             + (select count(*) from crm.utilizzo_giornaliero where azienda_id = ${azienda})::int as n`;
      return { conNota, senzaNota, resto: resto?.n };
    });
    expect(r).toEqual({ conNota: 'nota_azienda_id_fkey', senzaNota: 'ACCETTATO', resto: 0 });
  });
});

describe('crm.pulizia', () => {
  it('svuota i campi provvisori scaduti e cancella solo ciò che è finito da più di 30 giorni', async () => {
    const r = await inProva(async (tx) => {
      const ops: string[] = [];
      for (let i = 0; i < 3; i += 1) ops.push((await scenario(tx)).operatore);
      const [scaduto, vecchio, valido] = ops as [string, string, string];
      const attivazione = (operatore: string, scade: string, pieno: boolean) => tx`
        insert into crm.attivazione
          (operatore_id, scopo, token_hash, scade_il, password_hash_provvisorio, totp_segreto_provvisorio)
        values (${operatore}, 'attivazione', ${impronta()}, now() + ${scade}::interval,
                ${pieno ? HASH_FINTO : null}, ${pieno ? CIFRATO : null})`;
      await attivazione(scaduto, '-1 hour', true);
      await attivazione(vecchio, '-31 days', true);
      await attivazione(valido, '23 hours', true);
      const sessione = (scade: string, chiusa: string | null) => tx`
        insert into crm.sessione (token_hash, operatore_id, scade_il, user_agent_hash, chiusa_il, motivo_chiusura)
        values (${impronta()}, ${valido}, now() + ${scade}::interval, ${impronta()},
                ${chiusa === null ? null : tx`now() + ${chiusa}::interval`}, ${chiusa === null ? null : 'uscita'})`;
      await sessione('11 hours', null); // aperta
      await sessione('-1 day', '-2 days'); // chiusa da poco
      await sessione('-40 days', '-41 days'); // chiusa da più di 30 giorni
      await sessione('-35 days', null); // scaduta da più di 30 giorni, mai chiusa
      // Il servizio può scrivere `chiusa_il`, anche nel passato: non basta a far sparire una
      // sessione appena usata (L-13).
      await sessione('10 hours', '-60 days');
      await tx`insert into crm.sfida (token_hash, scade_il) values
        (${impronta()}, now() - interval '1 hour'), (${impronta()}, now() - interval '31 days')`;
      const [registroPrima] = await tx<
        { n: number }[]
      >`select count(*)::int as n from crm.registro`;
      await come(tx, 'crm_app');
      const [esito] = await tx<
        { provvisori_svuotati: string; sessioni: string; sfide: string; attivazioni: string }[]
      >`select * from crm.pulizia()`;
      const [seconda] = await tx<{ provvisori_svuotati: string; sessioni: string }[]>`
        select * from crm.pulizia()`;
      await comeAdmin(tx);
      const attivazioni = await tx<{ operatore_id: string; pieno: boolean }[]>`
        select operatore_id, password_hash_provvisorio is not null
                             or totp_segreto_provvisorio is not null as pieno
        from crm.attivazione where operatore_id in ${tx(ops)}`;
      const [conta] = await tx<{ sessioni: number; sfide: number; registro: number }[]>`
        select (select count(*) from crm.sessione where operatore_id = ${valido})::int as sessioni,
               (select count(*) from crm.sfida where scade_il < now())::int as sfide,
               (select count(*) from crm.registro)::int as registro`;
      return { esito, seconda, attivazioni, conta, registroPrima, scaduto, vecchio, valido };
    });
    expect(r.esito).toMatchObject({ provvisori_svuotati: '2', sessioni: '2', attivazioni: '1' });
    expect(Number(r.esito?.sfide)).toBeGreaterThanOrEqual(1);
    expect(r.seconda).toMatchObject({ provvisori_svuotati: '0', sessioni: '0' });
    const stato = Object.fromEntries(r.attivazioni.map((a) => [a.operatore_id, a.pieno]));
    expect(stato).toEqual({ [r.scaduto]: false, [r.valido]: true });
    expect(r.conta?.sessioni).toBe(3);
    expect(r.conta?.registro).toBe(r.registroPrima?.n);
  });

  it('note e referenti: 29 giorni restano, 31 spariscono; il promemoria resta, scollegato', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      // Date vecchie solo per la prova: di norma le mette il database.
      await tx`set local session_replication_role = replica`;
      const giorni = { viva: null, recente: 29, vecchia: 31 };
      const note: Record<string, string> = {};
      for (const [nome, n] of Object.entries(giorni)) {
        const quando = n === null ? null : tx`now() - ${n}::int * interval '1 day'`;
        const [x] = await tx<{ id: string }[]>`
          insert into crm.nota (azienda_id, tipo, testo, autore_id, creato_il, eliminata_il)
          values (${azienda}, 'altro', ${nome}, ${operatore}, now() - interval '90 days', ${quando})
          returning id`;
        note[nome] = x?.id ?? '';
        await tx`insert into crm.referente (azienda_id, nome, creato_da, creato_il, eliminato_il)
          values (${azienda}, ${nome}, ${operatore}, now() - interval '90 days', ${quando})`;
        await tx`insert into crm.promemoria (azienda_id, titolo, scadenza, assegnatario_id,
            creato_da, stato, completato_il, completato_da, nota_esito_id)
          values (${azienda}, ${nome}, '2026-01-01', ${operatore}, ${operatore}, 'completato',
            now(), ${operatore}, ${note[nome]})`;
      }
      await tx`set local session_replication_role = origin`;
      await come(tx, 'crm_app');
      const [esito] = await tx`select note::int, referenti::int from crm.pulizia()`;
      await comeAdmin(tx);
      const nomi = async (q: postgres.PendingQuery<{ v: string }[]>) => (await q).map((x) => x.v);
      return {
        esito,
        note: await nomi(
          tx`select testo as v from crm.nota where azienda_id = ${azienda} order by 1`,
        ),
        referenti: await nomi(
          tx`select nome as v from crm.referente where azienda_id = ${azienda} order by 1`,
        ),
        collegati: await nomi(tx`select titolo || ':' || (nota_esito_id is not null)::text as v
          from crm.promemoria where azienda_id = ${azienda} order by 1`),
      };
    });
    expect(r.esito?.note).toBeGreaterThanOrEqual(1);
    expect(r.esito?.referenti).toBeGreaterThanOrEqual(1);
    expect(r.note).toEqual(['recente', 'viva']);
    expect(r.referenti).toEqual(['recente', 'viva']);
    expect(r.collegati).toEqual(['recente:true', 'vecchia:false', 'viva:true']);
  });

  it('il servizio non anticipa la cancellazione: la data la mette il database e non si sposta', async () => {
    const r = await inProva(async (tx) => {
      const { azienda, operatore } = await scenario(tx);
      await come(tx, 'crm_app');
      const falsa = tx`now() - interval '60 days'`;
      await tx`insert into crm.nota (azienda_id, tipo, testo, autore_id, eliminata_il) values
        (${azienda}, 'altro', 'modificata', ${operatore}, null),
        (${azienda}, 'altro', 'inserita', ${operatore}, ${falsa})`;
      await tx`insert into crm.referente (azienda_id, nome, creato_da, eliminato_il) values
        (${azienda}, 'modificato', ${operatore}, null), (${azienda}, 'inserito', ${operatore}, ${falsa})`;
      // Due volte: la seconda prova a spostare una data già messa; la terza a toglierla.
      for (const v of [falsa, falsa, null]) {
        await tx`update crm.nota set eliminata_il = ${v} where azienda_id = ${azienda}`;
        await tx`update crm.referente set eliminato_il = ${v} where azienda_id = ${azienda}`;
      }
      const vietata = await esitoDi(
        tx,
        (s) => s`delete from crm.nota where azienda_id = ${azienda}`,
      );
      await tx`select * from crm.pulizia()`;
      const date = await tx<{ adesso: boolean }[]>`
        select eliminata_il = now() as adesso from crm.nota where azienda_id = ${azienda}
        union all
        select eliminato_il = now() from crm.referente where azienda_id = ${azienda}`;
      return { vietata, date: date.map((x) => x.adesso) };
    });
    expect(r.vietata).toContain('permission denied');
    expect(r.date).toEqual([true, true, true, true]);
  });
});
