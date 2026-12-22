/**
 * F-343, L-20 e L-21: accesso e conferme quando qualcun altro tiene i blocchi o cambia le
 * credenziali nel frattempo. Il servizio usa sei connessioni vere, come in produzione.
 */
import { randomBytes } from 'node:crypto';
import { crm } from '@haccp/db';
import type postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { OpzioniApp } from '../app.js';
import { azzeraPassword } from '../comandi/operazioni.js';
import { creaPassword } from '../password.js';
import {
  creaOperatoreAttivato,
  creaOperatoreDaComando,
  creaServizioProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  tokenDa,
  urlAdminDbProva,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { codiceIn } from '../totp.js';
import { chiaveBlocco } from './blocco.js';

const CONNESSIONI = 6;
let s: ServizioProva;
let gruppo: postgres.Sql;
/** Eseguita dopo la verifica della password e prima della transazione. */
let dopoVerifica: (() => Promise<unknown>) | null = null;

beforeAll(async () => {
  const preparazione = await creaServizioProva();
  const credenziale = randomBytes(24).toString('hex');
  await preparazione.admin.unsafe(`alter role crm_app with login password '${credenziale}'`);
  await preparazione.chiudi();
  const u = new URL(urlAdminDbProva());
  u.username = 'crm_app';
  u.password = credenziale;
  gruppo = crm.creaConnessioneCrm(u.toString(), { max: CONNESSIONI });
  const vera = creaPassword();
  const password: typeof vera = {
    hash: (p) => vera.hash(p),
    verificaFinta: (p) => vera.verificaFinta(p),
    verifica: async (h, p) => {
      const esito = await vera.verifica(h, p);
      const fai = dopoVerifica;
      dopoVerifica = null;
      await fai?.();
      return esito;
    },
  };
  const app: Partial<OpzioniApp> = { sql: gruppo, password };
  s = await creaServizioProva({
    env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
    app,
  });
});
afterAll(async () => {
  await s.app.avvisi.finiti();
  await s.app.close();
  await gruppo.end({ timeout: 5 });
  await s.admin.unsafe('alter role crm_app with nologin password null');
  await s.chiudi();
});

const codice = (cookie: string, valore: string) =>
  s.chiedi('POST', '/api/accesso/codice', {
    cookie,
    ip: indirizzoProva(),
    corpo: { codice: valore },
  });
const sfida = async (op: OperatoreProva) =>
  (await primoPasso(s, op.email, op.password, { ip: indirizzoProva() })).cookie;
const cambiaPassword = async (op: OperatoreProva, cookie: string) => {
  const r = await s.chiedi('POST', '/api/profilo/password', {
    cookie,
    corpo: { passwordAttuale: op.password, passwordNuova: passwordProva(), codice: op.codice() },
  });
  expect(r.statusCode, r.body).toBe(204);
  s.orologio.prossimoCodice();
};

describe('L-20: una transazione ferma non blocca il servizio', () => {
  it.each(['accesso', 'conferma'])(
    '%s: chi aspetta riceve 503 in pochi secondi, gli altri operatori passano',
    async (caso) => {
      const fermo = await creaOperatoreAttivato(s);
      const altro = await creaOperatoreAttivato(s);
      const cookie = await entra(s, fermo);
      const cookieAltro = await entra(s, altro);
      const chiave = chiaveBlocco(s.config.segreto, fermo.email);
      let sciogli = (): void => undefined;
      const finito = new Promise<void>((r) => (sciogli = r));
      let presa = (): void => undefined;
      const preso = new Promise<void>((r) => (presa = r));
      const guasto = s.admin.begin(async (tx) => {
        if (caso === 'accesso') {
          await tx`select pg_advisory_xact_lock(hashtextextended(${chiave}, 0))`;
        } else {
          await tx`select 1 from crm.operatore where id = ${fermo.id} for update`;
        }
        presa();
        await finito;
      });
      await preso;
      try {
        const inizio = performance.now();
        const inFila = Array.from({ length: 12 }, () =>
          caso === 'accesso'
            ? s.chiedi('POST', '/api/accesso/password', {
                ip: indirizzoProva(),
                corpo: { email: fermo.email, password: fermo.password },
              })
            : s.chiedi('POST', '/api/aziende/esporta', { cookie, corpo: { codice: '000000' } }),
        );
        const libero = s.chiedi('GET', '/api/sessioni', { cookie: cookieAltro });
        expect((await libero).statusCode).toBe(200);
        const esiti = await Promise.all(inFila);
        expect(new Set(esiti.map((r) => r.statusCode))).toEqual(new Set([503]));
        expect(esiti[0]?.headers['retry-after']).toBe('2');
        expect(esiti[0]?.json()).toMatchObject({ errore: { codice: 'OCCUPATO' } });
        // Sei connessioni, dodici richieste: due turni. Ognuno dura al più 6 secondi (il limite di 3
        // vale per il turno sulla riga e poi per la riga). Senza limite erano due da 15.
        expect(performance.now() - inizio).toBeLessThan(15_000);
      } finally {
        sciogli();
        await guasto;
      }
      // Passato il guasto tutto riprende e l'attesa non è contata come errore.
      await expect(entra(s, fermo, { ip: indirizzoProva() })).resolves.toMatch(/^__Host-/);
    },
  );
});

describe('L-20 e L-42: istruzione annullata, uscite e rinnovo', () => {
  const occupato = (r: Awaited<ReturnType<typeof s.chiedi>>) => {
    expect(r.statusCode, r.body).toBe(503);
    expect(r.headers['retry-after']).toBe('2');
    expect(r.json()).toMatchObject({ errore: { codice: 'OCCUPATO' } });
  };

  it('una conferma in fila annullata dal database (57014): 503, e non conta come errore', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    await gruppo.begin(async (tx) => {
      await tx`select 1 from crm.operatore where id = ${op.id} for no key update`;
      const inFila = s.chiedi('POST', '/api/aziende/esporta', {
        cookie,
        corpo: { codice: '000000' },
      });
      // Annullata mentre aspetta: è ciò che succede, di rado, quando il tempo finisce fra due attese.
      await expect
        .poll(
          async () =>
            (
              await s.admin`select pg_cancel_backend(pid) from pg_stat_activity
                where wait_event_type = 'Lock' and pid <> pg_backend_pid()
                  and query like '%crm.operatore%for no key update%'`
            ).length,
          { timeout: 10_000 },
        )
        .toBe(1);
      occupato(await inFila);
    });
    const [x] = await s.admin`
      select max(conferme_fallite) as n from crm.sessione where operatore_id = ${op.id}`;
    expect(x?.n).toBe(0);
  });

  it.each([
    ['POST', '/api/uscita-ovunque', 'operatore'],
    ['POST', '/api/uscita', 'sessione'],
    ['POST', '/api/sessione/rinnova', 'sessione'],
    ['DELETE', '/api/sessioni/:id', 'sessione'],
  ] as const)(
    '%s %s con la riga bloccata: 503 in pochi secondi, si resta dentro, poi riesce (L-42)',
    async (metodo, percorso, riga) => {
      const op = await creaOperatoreAttivato(s);
      const cookie = await entra(s, op);
      const [aperta] = await s.admin<{ id: string }[]>`
        select id from crm.sessione where operatore_id = ${op.id} and chiusa_il is null`;
      const id = aperta?.id ?? '';
      const chiedi = () => s.chiedi(metodo, percorso.replace(':id', id), { cookie });
      await gruppo.begin(async (tx) => {
        if (riga === 'operatore') {
          await tx`select 1 from crm.operatore where id = ${op.id} for no key update`;
        } else {
          await tx`select 1 from crm.sessione where id = ${id} for no key update`;
        }
        const inizio = performance.now();
        const r = await chiedi();
        occupato(r);
        // Senza limite sarebbero i 15 secondi di `statement_timeout`.
        expect(performance.now() - inizio).toBeLessThan(10_000);
        // La pagina non deve credersi fuori: il cookie resta e la sessione è aperta.
        expect(r.cookies).toEqual([]);
        const [x] = await s.admin`select chiusa_il from crm.sessione where id = ${id}`;
        expect(x?.chiusa_il).toBeNull();
      });
      expect((await chiedi()).statusCode).toBe(204);
    },
  );
});

describe('L-21: con le credenziali cambiate la vecchia password non serve più', () => {
  it('la sfida aperta prima del cambio password non vale più', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const vecchia = await sfida(op);
    await cambiaPassword(op, cookie);
    expect((await codice(vecchia, op.codice())).statusCode).toBe(401);
  });

  it('nemmeno quella aperta prima di «Esci ovunque»', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const vecchia = await sfida(op);
    expect((await s.chiedi('POST', '/api/uscita-ovunque', { cookie })).statusCode).toBe(204);
    expect((await codice(vecchia, op.codice())).statusCode).toBe(401);
  });

  it('password cambiata mentre il primo passo la sta verificando: la sfida non vale', async () => {
    const op = await creaOperatoreAttivato(s);
    dopoVerifica = () =>
      s.admin`update crm.operatore set password_hash = password_hash || 'x' where id = ${op.id}`;
    const nata = await sfida(op);
    expect(dopoVerifica).toBeNull();
    expect(nata).not.toBe('');
    expect((await codice(nata, op.codice())).statusCode).toBe(401);
  });

  it('una sfida rimasta da prima del cambio è rifiutata anche se nessuno l’ha cancellata', async () => {
    const op = await creaOperatoreAttivato(s);
    const vecchia = await sfida(op);
    await s.admin`update crm.operatore
      set password_cambiata_il = ${new Date(s.orologio().getTime() + 1_000)} where id = ${op.id}`;
    expect((await codice(vecchia, op.codice())).statusCode).toBe(401);
  });

  it('secondo passo e cambio password insieme: nessun blocco a vicenda', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const vecchia = await sfida(op);
    // Come il cambio password: prima l'operatore, poi le sue sfide.
    let secondo: ReturnType<typeof codice> | undefined;
    await gruppo.begin(async (tx) => {
      await tx`select 1 from crm.operatore where id = ${op.id} for no key update`;
      secondo = codice(vecchia, op.codice());
      await expect
        .poll(
          async () =>
            (
              await s.admin`select 1 from pg_stat_activity
                where wait_event_type = 'Lock' and query like '%crm.operatore%'`
            ).length,
        )
        .toBeGreaterThan(0);
      await tx`delete from crm.sfida where operatore_id = ${op.id}`;
    });
    expect((await secondo)?.statusCode).toBe(401);
    expect((await s.chiedi('GET', '/api/sessioni', { cookie })).statusCode).toBe(200);
  });
});

describe('attivazione e comando sullo stesso operatore nello stesso istante', () => {
  const attivazione = (passo: string, corpo: Record<string, unknown>) =>
    s.chiedi('POST', `/api/attivazione/${passo}`, { ip: indirizzoProva(), corpo });

  it.each(['completa', 'nuova password'])(
    '%s: nessuno dei due si ferma, e il collegamento annullato non vale più',
    async (caso) => {
      let id: string;
      let richiesta: () => ReturnType<typeof attivazione>;
      if (caso === 'completa') {
        const nuovo = await creaOperatoreDaComando(s);
        id = nuovo.id;
        const p = await attivazione('prepara', { token: nuovo.token, password: passwordProva() });
        const { chiave } = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore;
        richiesta = () =>
          attivazione('completa', { token: nuovo.token, codice: codiceIn(chiave, s.orologio()) });
      } else {
        const op = await creaOperatoreAttivato(s);
        id = op.id;
        const token = tokenDa((await azzeraPassword(s.comando, op.email)).collegamento);
        richiesta = () =>
          attivazione('prepara', { token, password: passwordProva(), codice: op.codice() });
      }
      let inCorso: ReturnType<typeof attivazione> | undefined;
      // Come i comandi: prima l'operatore, poi i suoi collegamenti.
      await gruppo.begin(async (tx) => {
        await tx`select 1 from crm.operatore where id = ${id} for no key update`;
        inCorso = richiesta();
        await expect
          .poll(
            async () =>
              (
                await s.admin`select 1 from pg_stat_activity
                  where wait_event_type = 'Lock' and query like '%crm.operatore%'`
              ).length,
          )
          .toBeGreaterThan(0);
        await tx`update crm.attivazione set annullato_il = ${s.orologio()},
            password_hash_provvisorio = null, totp_segreto_provvisorio = null
          where operatore_id = ${id} and usato_il is null and annullato_il is null`;
      });
      expect((await inCorso)?.statusCode).toBe(404);
      const [o] = await s.admin`select password_hash from crm.operatore where id = ${id}`;
      expect(o?.password_hash).toBeNull();
    },
  );
});
