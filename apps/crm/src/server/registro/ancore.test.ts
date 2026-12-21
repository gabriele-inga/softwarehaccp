/** F-346: ancore del registro su database e file veri (S-59). */
import { chmod, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connessioneCome, urlAdminDbProva } from '../prova/aiuti.js';
import { confrontaAncora, FILE_ANCORE, verificaEAncora, type Ancora } from './ancore.js';

let admin: postgres.Sql;
let app: postgres.Sql;
let ops: postgres.Sql;
let cartella: string;
const ORA = new Date('2026-12-21T10:00:00Z');

const riga = () => app`insert into crm.registro (attore, azione) values ('sistema', 'prova.riga')`;
const testo = () => readFile(join(cartella, FILE_ANCORE), 'utf8');
const ancore = async () =>
  (await testo())
    .trimEnd()
    .split('\n')
    .map((r) => JSON.parse(r) as Ancora);
const ancora = () => verificaEAncora(app, cartella, ORA);
const ultima = async () =>
  (
    await admin`select attore, azione, esito, dettagli from crm.registro
      order by progressivo desc limit 1`
  )[0];

/** Modifica il registro come farebbe chi ha in mano il database: senza i trigger. */
async function manometti(cambia: (tx: postgres.TransactionSql) => Promise<unknown>) {
  await admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica');
    await cambia(tx);
  });
}

/** Rifà tutta la catena dopo una modifica: da sola risulta di nuovo integra. */
async function rifaiCatena(tx: postgres.TransactionSql) {
  const righe = await tx<{ id: string }[]>`select id from crm.registro order by progressivo`;
  let prima: string | null = null;
  for (const { id } of righe) {
    await tx`update crm.registro set hash_prec = ${prima} where id = ${id}`;
    const [r]: { hash: string }[] = await tx<{ hash: string }[]>`
      update crm.registro r set hash = crm.registro_hash(r) where id = ${id} returning hash`;
    prima = r?.hash ?? null;
  }
  await tx`
    update crm.registro_testa t set (progressivo, hash) =
      (select progressivo, hash from crm.registro order by progressivo desc limit 1)`;
}

beforeAll(async () => {
  admin = postgres(urlAdminDbProva(), { max: 1, onnotice: () => undefined });
  app = await connessioneCome('crm_app');
  ops = await connessioneCome('crm_ops');
}, 120_000);

// Ogni prova parte da un registro vuoto, come appena installato, e da una cartella nuova.
beforeEach(async () => {
  cartella = await mkdtemp(join(tmpdir(), 'crm-ancore-'));
  await manometti(async (tx) => {
    await tx`delete from crm.registro`;
    await tx`delete from crm.registro_testa`;
  });
});
afterEach(() => rm(cartella, { recursive: true, force: true }));
afterAll(() => Promise.all([admin.end(), app.end(), ops.end()]));

describe('ancoraggio', () => {
  it('scrive la testa verificata, poi aggiunge senza toccare le righe di prima', async () => {
    await riga();
    await riga();
    expect(await ancora()).toEqual({ esito: 'ancorato', progressivo: 2 });
    const [testa] = await admin`select hash from crm.registro where progressivo = 2`;
    expect(await ancore()).toEqual([{ progressivo: 2, hash: testa?.hash, il: ORA.toISOString() }]);
    expect(await ultima()).toEqual({
      attore: 'sistema',
      azione: 'registro.ancorato',
      esito: 'ok',
      dettagli: { progressivo: 2, righe: 2 },
    });

    const prima = await testo();
    await riga();
    expect(await ancora()).toEqual({ esito: 'ancorato', progressivo: 4 });
    expect((await testo()).startsWith(prima)).toBe(true);
    expect((await ancore()).map((a) => a.progressivo)).toEqual([2, 4]);
  });

  it('file 640, leggibile dal gruppo e non scrivibile; nessun file provvisorio rimasto', async () => {
    await riga();
    const maschera = process.umask(0o077);
    try {
      await ancora();
    } finally {
      process.umask(maschera);
    }
    expect((await stat(join(cartella, FILE_ANCORE))).mode & 0o777).toBe(0o640);
    expect(await readdir(cartella)).toEqual([FILE_ANCORE]);
  });

  it('registro vuoto: niente da ancorare, nessun allarme', async () => {
    expect(await ancora()).toEqual({ esito: 'ancorato', progressivo: 0 });
    expect(await readdir(cartella)).toEqual([]);
  });

  it('se non si può scrivere lancia, e il file di prima resta intero', async () => {
    await riga();
    await ancora();
    const prima = await testo();
    await riga();
    await chmod(cartella, 0o550);
    try {
      await expect(ancora()).rejects.toThrow();
    } finally {
      await chmod(cartella, 0o750);
    }
    expect(await testo()).toBe(prima);
    expect(await readdir(cartella)).toEqual([FILE_ANCORE]);
  });
});

describe('allarmi', () => {
  beforeEach(async () => {
    for (let i = 0; i < 4; i++) await riga();
    await ancora(); // ancora alla riga 4; la riga 5 dice che c'è
    await riga();
  });

  /** L'allarme va nel registro e il file resta com'era, da esaminare. */
  async function atteso(motivo: string, dettagli: object = {}) {
    const prima = await testo().catch(() => null);
    expect(await ancora()).toEqual({ esito: 'allarme', motivo });
    expect(await testo().catch(() => null)).toBe(prima);
    expect(await ultima()).toMatchObject({
      attore: 'sistema',
      azione: 'registro.allarme',
      esito: 'errore',
      dettagli: { motivo, ...dettagli },
    });
  }

  it('riga alterata', async () => {
    await manometti((tx) => tx`update crm.registro set azione = 'altro' where progressivo = 3`);
    await atteso('catena_rotta', { primoAnelloRotto: 3 });
  });

  it('riga alterata e catena rifatta tutta: solo l’ancora se ne accorge', async () => {
    await manometti(async (tx) => {
      await tx`update crm.registro set azione = 'altro' where progressivo = 3`;
      await rifaiCatena(tx);
    });
    const [v] = await app`select primo_anello_rotto from crm.registro_verifica()`;
    expect(v?.primo_anello_rotto).toBeNull();
    await atteso('non_torna', { ancora: 4 });
    expect(await confrontaAncora(ops, cartella)).toMatchObject({ stato: 'non_torna' });
  });

  it('coda tolta e testa rimessa a posto', async () => {
    await manometti(async (tx) => {
      await tx`delete from crm.registro where progressivo > 2`;
      await rifaiCatena(tx);
    });
    await atteso('non_torna', { ancora: 4 });
  });

  it('file scomparso: allarme, non un file nuovo', async () => {
    await rm(join(cartella, FILE_ANCORE));
    await atteso('scomparsa');
    expect(await readdir(cartella)).toEqual([]);
  });

  it('file rovinato: illeggibile in ogni caso, mai «torna»', async () => {
    const buono = await testo();
    const riga4 = buono.trimEnd();
    for (const rovinato of [
      '',
      '\n',
      'non json\n',
      riga4, // manca la fine riga: scrittura interrotta
      `${buono}{"progressivo":9`,
      `${buono}${buono}`, // progressivo che non cresce
      `${riga4.replace('}', ',"altro":1}')}\n`,
      buono.replace(/"hash":"./, '"hash":"Z'),
    ]) {
      await writeFile(join(cartella, FILE_ANCORE), rovinato);
      expect(await confrontaAncora(ops, cartella), rovinato).toEqual({ stato: 'illeggibile' });
    }
    await atteso('illeggibile');
  });
});

describe('confronto dei comandi (crm_ops, sola lettura)', () => {
  it('torna, assente, senza permesso di lettura; non scrive niente', async () => {
    await riga();
    expect(await confrontaAncora(ops, cartella)).toEqual({ stato: 'assente' });
    await ancora();
    const righe = async () => (await admin`select 1 from crm.registro`).length;
    const [prima, quante] = [await testo(), await righe()];
    expect(await confrontaAncora(ops, cartella)).toMatchObject({
      stato: 'torna',
      ancora: { progressivo: 1 },
    });
    expect(await testo()).toBe(prima);
    expect(await righe()).toBe(quante);
    await chmod(join(cartella, FILE_ANCORE), 0o000);
    expect(await confrontaAncora(ops, cartella)).toEqual({ stato: 'illeggibile' });
  });
});
