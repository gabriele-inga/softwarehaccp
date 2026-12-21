/**
 * crm-sicurezza, F-352: cambio di stato, piano ed eccezioni (docs/security/threat-crm.md, S-50…S-55),
 * con un operatore e una sessione veri del servizio. Le prove di `azioni.test.ts` in `packages/db`
 * controllano ogni passaggio; qui si provano i casi di chi cerca di aggirare le funzioni e, in
 * fondo, le rotte (F-353): sessione, tentativi e dove finisce il motivo.
 */
import { randomUUID } from 'node:crypto';
import { crm } from '@haccp/db';
import type postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  connessioneCome,
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';

const MOTIVO = 'Motivo riservato: non paga da mesi';
const FLAG = { sso: true, interna_nostra: 'valore interno' };

let s: ServizioProva;
/** Una seconda connessione del servizio: quella di `s` è una sola. */
let altra: postgres.Sql;
let op: OperatoreProva;
let cookie: string;
let sessioneId: string;
let azienda: string;

const chi = () => ({
  aziendaId: azienda,
  motivo: MOTIVO,
  operatoreId: op.id,
  sessioneId,
  ip: '203.0.113.7',
  userAgent: 'Browser riservato',
  requestId: randomUUID(),
});
const sospendi = (sql: postgres.Sql = s.sql) =>
  crm.cambiaStatoCrm(sql, { ...chi(), atteso: 'attivo', nuovo: 'sospeso', causale: 'sospensione' });
const eccezioni = (modifiche: Record<string, unknown>, atteso: Record<string, unknown> = FLAG) =>
  crm.cambiaEccezioniCrm(s.sql, {
    ...chi(),
    atteso,
    modifiche: modifiche as Record<string, boolean | null>,
    causale: 'cambio_funzioni',
  });
const comE = async () => {
  const [r] = await s.admin`select stato, piano, feature_flags as flag from tenant
    where id = ${azienda}`;
  return r;
};
const delCliente = () => s.admin`select to_jsonb(a) as riga from audit_log a
  where tenant_id = ${azienda}`;
const nostre = () => s.admin`select to_jsonb(r) as riga from crm.registro r
  where azienda_id = ${azienda}`;
const intatta = async () => {
  expect(await comE()).toEqual({ stato: 'attivo', piano: 'base', flag: FLAG });
  expect([...(await delCliente()), ...(await nostre())]).toEqual([]);
};

beforeAll(async () => {
  s = await creaServizioProva();
  altra = await connessioneCome('crm_app');
});
afterAll(async () => {
  await altra.end({ timeout: 5 });
  await s.chiudi();
});
beforeEach(async () => {
  op = await creaOperatoreAttivato(s);
  cookie = await entra(s, op);
  const [r] = await s.admin<{ id: string }[]>`select id from crm.sessione
    where operatore_id = ${op.id} and chiusa_il is null order by creato_il desc limit 1`;
  sessioneId = r?.id ?? '';
  azienda = randomUUID();
  await s.admin`insert into tenant (id, ragione_sociale, stato, piano, feature_flags)
    values (${azienda}, 'Azienda di prova', 'attivo', 'base', ${JSON.stringify(FLAG)}::text::jsonb)`;
});

describe('S-50: solo attraverso le funzioni', () => {
  it('il servizio non tocca né l’azienda né il suo registro da sé', async () => {
    for (const comando of [
      `update tenant set stato = 'sospeso' where id = '${azienda}'`,
      `update tenant set piano = 'pro' where id = '${azienda}'`,
      `insert into audit_log (tenant_id, attore, azione, entita_tipo, entita_id, motivo,
         progressivo, hash)
       values ('${azienda}', 'piattaforma', 'cambia_stato', 'azienda', '${azienda}', 'x', 0, '')`,
      'set role crm_scrittore',
    ]) {
      await expect(s.sql.unsafe(comando), comando).rejects.toMatchObject({ code: '42501' });
    }
    await intatta();
  });
});

describe('S-51, S-55: eccezioni', () => {
  it('una chiave che non è vero/falso è nostra: non si cambia e non arriva al cliente', async () => {
    for (const modifiche of [{ interna_nostra: null }, { interna_nostra: true, sso: false }]) {
      await expect(eccezioni(modifiche), JSON.stringify(modifiche)).rejects.toMatchObject({
        rifiuto: 'non_ammesso',
      });
    }
    await intatta();
  });

  it('un valore annidato e un atteso incompleto non passano', async () => {
    await expect(eccezioni({ sso: { a: true } })).rejects.toMatchObject({ rifiuto: 'non_ammesso' });
    await expect(eccezioni({ sso: false }, { sso: true })).rejects.toMatchObject({
      rifiuto: 'cambiato_nel_frattempo',
    });
    await intatta();
  });
});

describe('S-52: la sessione vale nel momento del cambio', () => {
  const chiudi = () => s.admin`update crm.sessione set chiusa_il = now(), motivo_chiusura = 'uscita'
    where id = ${sessioneId}`;
  const disattiva = () =>
    s.admin`update crm.operatore set disattivato_il = now() where id = ${op.id}`;
  const riga = (tx: postgres.TransactionSql) =>
    tx`select 1 from tenant where id = ${azienda} for update`;
  // Il turno del registro dell'azienda: lo tiene ogni salvataggio del cliente fino alla sua fine.
  const turno = (tx: postgres.TransactionSql) =>
    tx`select pg_advisory_xact_lock(hashtextextended(${`audit_log:${azienda}`}, 0))`;

  it.each([
    ['sessione chiusa', 'la riga dell’azienda', chiudi, riga],
    ['operatore disattivato', 'la riga dell’azienda', disattiva, riga],
    ['sessione chiusa', 'il turno del registro', chiudi, turno],
    ['operatore disattivato', 'il turno del registro', disattiva, turno],
  ])('%s mentre il cambio aspetta %s: non passa', async (_, __, togli, occupa) => {
    let cambio: Promise<unknown> = Promise.resolve();
    await s.app.avvisi.finiti();
    const blocco = await connessioneCome('crm_ops');
    try {
      await blocco.unsafe('reset session authorization');
      await blocco.begin(async (tx) => {
        await occupa(tx);
        cambio = sospendi(altra);
        cambio.catch(() => undefined);
        await expect
          .poll(
            async () =>
              (
                await s.admin`select 1 from pg_stat_activity where datname = current_database()
                  and wait_event_type = 'Lock' and query like '%crm_azioni.cambia_stato%'`
              ).length,
          )
          .toBe(1);
        await togli();
      });
    } finally {
      await blocco.end({ timeout: 5 });
    }
    await expect(cambio).rejects.toMatchObject({ rifiuto: 'sessione_non_valida' });
    await intatta();
  });
});

describe('S-53, S-55: due registri', () => {
  it('al cliente il cambio, a noi chi e perché', async () => {
    await sospendi();
    const [cliente, ...altre] = await delCliente();
    expect(altre).toEqual([]);
    expect(cliente?.riga).toMatchObject({
      attore: 'piattaforma',
      utente_id: null,
      ip: null,
      user_agent: null,
      prima: { stato: 'attivo' },
      dopo: { stato: 'sospeso' },
    });
    const testo = JSON.stringify(cliente);
    for (const segreto of [MOTIVO, op.id, op.nome, op.email, sessioneId, '203.0.113.7']) {
      expect(testo).not.toContain(segreto);
    }
    const mie = await nostre();
    expect(mie).toHaveLength(1);
    expect(JSON.stringify(mie)).toContain(MOTIVO);
    const [catena] = await s.sql`select * from crm.registro_verifica()`;
    expect(JSON.stringify(catena)).not.toContain('false');
  });
});

describe('F-353: le rotte', () => {
  const NOME = 'Azienda di prova';
  const corpi = (): Record<string, Record<string, unknown>> => ({
    stato: { statoAttuale: 'attivo', nuovoStato: 'sospeso', causale: 'sospensione' },
    piano: { pianoAttuale: 'base', piano: 'pro', causale: 'cambio_piano' },
    eccezioni: {
      eccezioniAttuali: { sso: true },
      modifiche: { sso: false },
      causale: 'cambio_funzioni',
    },
  });
  const manda = (parte: string, altro: Record<string, unknown> = {}, con = cookie) =>
    s.chiedi('POST', `/api/aziende/${azienda}/${parte}`, {
      cookie: con,
      corpo: {
        ...corpi()[parte],
        motivo: MOTIVO,
        confermaNome: NOME,
        codice: op.codice(),
        ...altro,
      },
    });
  const sbagliato = () => (op.codice() === '000000' ? '111111' : '000000');

  it('S-52: con la sessione chiusa, anche con nome e codice giusti: 401 e nulla cambia', async () => {
    expect((await s.chiedi('POST', '/api/uscita', { cookie })).statusCode).toBeLessThan(300);
    for (const parte of Object.keys(corpi())) {
      expect((await manda(parte)).statusCode, parte).toBe(401);
    }
    await intatta();
  });

  it('S-52: operatore disattivato con la sessione ancora aperta: 401 e nulla cambia', async () => {
    await s.admin`update crm.operatore set disattivato_il = now() where id = ${op.id}`;
    for (const parte of Object.keys(corpi())) {
      expect((await manda(parte)).statusCode, parte).toBe(401);
    }
    await intatta();
  });

  it('i cinque tentativi sono in tutto, non cinque per ogni cambio', async () => {
    for (const parte of ['stato', 'piano', 'eccezioni', 'stato', 'piano']) {
      expect((await manda(parte, { codice: sbagliato() })).statusCode, parte).toBe(403);
    }
    expect((await manda('eccezioni')).statusCode).toBe(401);
    expect(await comE()).toEqual({ stato: 'attivo', piano: 'base', flag: FLAG });
    expect(await delCliente()).toHaveLength(0);
    // Ogni tentativo si trova filtrando il registro per azienda.
    const azioni = await s.admin<{ azione: string }[]>`select azione from crm.registro
      where azienda_id = ${azienda}`;
    expect(azioni.map((x) => x.azione)).toEqual(Array(5).fill('profilo.conferma_errata'));
  });

  it('S-55: il motivo si legge solo nel registro del CRM, e solo sulle righe dei cambi', async () => {
    const motivo = '<img src=x onerror=alert(1)> chiamare il 055 000';
    const fatto = await manda('stato', { motivo });
    expect(fatto.statusCode).toBe(200);
    // Un'altra azione con un `motivo` nei dettagli: non si mostra.
    await crm.scriviRegistroCrm(s.sql, {
      attore: 'operatore',
      operatoreId: op.id,
      azione: 'scheda.aperta',
      aziendaId: azienda,
      dettagli: { motivo: 'motivo fuori posto' },
    });
    const altrove = [fatto.body, JSON.stringify(await delCliente())];
    for (const parte of ['', '/utilizzo', '/attivita', '/note']) {
      const r = await s.chiedi('GET', `/api/aziende/${azienda}${parte}`, { cookie });
      expect(r.statusCode, parte).toBe(200);
      altrove.push(r.body);
    }
    const elenco = await s.chiedi('POST', '/api/aziende/cerca', { cookie, corpo: { cerca: NOME } });
    altrove.push(elenco.body);
    expect(altrove.join('\n')).not.toMatch(/onerror|055 000/);

    const r = await s.chiedi('GET', `/api/registro?aziendaId=${azienda}`, { cookie });
    expect(r.statusCode).toBe(200);
    const { righe } = r.json<{ righe: { azione: string; dettagli: Record<string, unknown> }[] }>();
    expect(righe.find((x) => x.azione === 'azienda.stato_cambiato')?.dettagli).toEqual({
      prima: { stato: 'attivo' },
      dopo: { stato: 'sospeso' },
      causale: 'sospensione',
      motivo,
    });
    expect(r.body).not.toContain(sessioneId);
    expect(righe.some((x) => x.azione === 'scheda.aperta')).toBe(true);
    expect(r.body).not.toContain('motivo fuori posto');
  });
});
