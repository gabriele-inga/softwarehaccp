/**
 * crm-sicurezza, F-358: la pagina che si aggiorna da sola (docs/security/threat-crm.md, S-75).
 *
 * Scadenze, elenchi, limiti e raggruppamento stanno in `novita/novita.test.ts`. Qui i casi di chi
 * prova a usare le richieste automatiche per aggirare sessione, controlli comuni e registro.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disattivaOperatore } from './comandi/operazioni.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';
import { INTESTAZIONE_AUTOMATICA, LETTURE_AUTOMATICHE } from './rotte-pubbliche.js';

let s: ServizioProva;
let op: OperatoreProva;
const azienda = randomUUID();
const NOME = `Sentinella ${azienda.slice(0, 8)}`;
const DA_SOLA = { [INTESTAZIONE_AUTOMATICA.nome]: INTESTAZIONE_AUTOMATICA.valore };

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
  op = await creaOperatoreAttivato(s);
  await s.admin`insert into tenant (id, ragione_sociale) values (${azienda}, ${NOME})`;
}, 120_000);
afterAll(async () => {
  await s.chiudi();
});

/** Sessione nuova; l'avviso dell'accesso scrive la sua riga dopo: si aspetta. */
async function sessione(chi = op): Promise<string> {
  const cookie = await entra(s, chi);
  await s.app.avvisi.finiti();
  return cookie;
}

/** Le richieste che la pagina fa da sola: il segnale, anche con HEAD, e ogni rilettura ammessa. */
const RILETTURE = LETTURE_AUTOMATICHE.map((rotta) => {
  const [metodo = '', percorso = ''] = rotta.split(' ');
  return { rotta, metodo, url: percorso.replace(':id', azienda), intestazioni: DA_SOLA };
});
const DA_SOLE = [
  ...['GET', 'HEAD'].map((metodo) => ({
    rotta: `${metodo} /api/novita`,
    metodo,
    url: '/api/novita?dopo=0',
    intestazioni: {},
  })),
  ...RILETTURE,
];
type Richiesta = (typeof DA_SOLE)[number];
const manda = (r: Richiesta, cookie: string, altro: { ip?: string; browser?: string } = {}) =>
  s.chiedi(r.metodo, r.url, { cookie, intestazioni: r.intestazioni, ...altro });

const statoSessioni = (operatoreId: string) =>
  s.admin<{ ultima: Date; motivo: string | null }[]>`
    select ultima_attivita_il as ultima, motivo_chiusura as motivo from crm.sessione
    where operatore_id = ${operatoreId} order by creato_il desc, id`;

describe('S-75: la sessione vale anche per le richieste automatiche', () => {
  it('chiusa da un altro dispositivo: 401 alla richiesta dopo, senza dati', async () => {
    const cookie = await sessione();
    const [mia] = await s.admin<{ id: string }[]>`
      select id from crm.sessione where operatore_id = ${op.id} and chiusa_il is null
      order by creato_il desc limit 1`;
    const altra = await sessione();
    for (const r of DA_SOLE) expect((await manda(r, cookie)).statusCode, r.rotta).toBe(200);
    const via = await s.chiedi('DELETE', `/api/sessioni/${mia?.id ?? ''}`, { cookie: altra });
    expect(via.statusCode).toBeLessThan(300);
    const da = await ultimoProgressivo(s);
    for (const r of DA_SOLE) {
      const risposta = await manda(r, cookie);
      expect(risposta.statusCode, r.rotta).toBe(401);
      expect(risposta.body, r.rotta).not.toContain(NOME);
      expect((await manda(r, altra)).statusCode, r.rotta).toBe(200);
    }
    // Le sole righe sono quelle dell'altra sessione, una per rilettura.
    expect(await registroDopo(s, da)).toHaveLength(RILETTURE.length);
  });

  it('operatore disattivato: 401 alla richiesta dopo', async () => {
    const spento = await creaOperatoreAttivato(s);
    const cookie = await sessione(spento);
    for (const r of DA_SOLE) expect((await manda(r, cookie)).statusCode, r.rotta).toBe(200);
    await disattivaOperatore(s.comando, spento.email);
    for (const r of DA_SOLE) expect((await manda(r, cookie)).statusCode, r.rotta).toBe(401);
  });

  it('stesso cookie da un altro browser: 401, sessione chiusa e traccia (S-19)', async () => {
    for (const r of DA_SOLE) {
      const cookie = await sessione();
      const da = await ultimoProgressivo(s);
      const risposta = await manda(r, cookie, { browser: 'Mozilla/5.0 (altro)' });
      expect(risposta.statusCode, r.rotta).toBe(401);
      expect((await registroDopo(s, da)).map((x) => x.azione)).toEqual([
        'sessione.chiusa_altro_browser',
      ]);
      expect((await manda(r, cookie)).statusCode, r.rotta).toBe(401);
    }
  });

  it('nessuna rinnova, nemmeno con HEAD; un gesto sì', async () => {
    const cookie = await sessione();
    const ultima = async () => (await statoSessioni(op.id))[0]?.ultima.getTime() ?? 0;
    const prima = await ultima();
    s.orologio.avanza(10 * 60_000);
    for (const r of DA_SOLE) expect((await manda(r, cookie)).statusCode, r.rotta).toBe(200);
    expect(await ultima()).toBe(prima);
    expect((await s.chiedi('GET', '/api/etichette', { cookie })).statusCode).toBe(200);
    expect(await ultima()).toBe(s.orologio().getTime());
  });

  it('finiti i segnali e le riletture, l’operatore può ancora lavorare e uscire', async () => {
    const cookie = await sessione();
    const etichette = RILETTURE.find((r) => r.rotta === 'GET /api/etichette');
    const segnale = DA_SOLE[0];
    if (!etichette || !segnale) throw new Error('mancano le richieste');
    for (const r of [segnale, etichette]) {
      for (let i = 0; i < 60; i++) await manda(r, cookie);
      const da = await ultimoProgressivo(s);
      const troppi = await manda(r, cookie);
      expect(troppi.statusCode, r.rotta).toBe(429);
      expect(Object.keys(troppi.json<object>()), r.rotta).toEqual(['errore']);
      expect(await registroDopo(s, da), r.rotta).toEqual([]);
    }
    const scheda = await s.chiedi('GET', `/api/aziende/${azienda}`, { cookie });
    expect(scheda.statusCode).toBe(200);
    expect((await s.chiedi('POST', '/api/uscita', { cookie })).statusCode).toBeLessThan(300);
  });
});

describe('S-75: l’intestazione non apre scorciatoie', () => {
  it('Host, Origin, anti-CSRF e JSON si controllano prima, e non resta niente', async () => {
    const cookie = await sessione();
    const prima = await statoSessioni(op.id);
    const da = await ultimoProgressivo(s);
    s.orologio.avanza(2 * 60_000);
    for (const r of RILETTURE) {
      const risposta = await s.chiedi(r.metodo, r.url, {
        cookie,
        intestazioni: { ...DA_SOLA, host: 'attaccante.example' },
      });
      expect(risposta.statusCode, r.rotta).toBe(400);
      expect(risposta.body, r.rotta).toContain('HOST_NON_AMMESSO');
    }
    const modifiche = RILETTURE.filter((r) => r.metodo !== 'GET');
    expect(modifiche.length).toBeGreaterThan(0);
    for (const r of modifiche) {
      for (const sbagliata of [
        { origin: 'https://attaccante.example' },
        { origin: undefined },
        { 'x-requested-with': undefined },
        { 'content-type': 'text/plain' },
      ]) {
        const risposta = await s.chiedi(r.metodo, r.url, {
          cookie,
          intestazioni: { ...DA_SOLA, ...sbagliata },
        });
        expect(risposta.statusCode, JSON.stringify(sbagliata)).toBe(403);
      }
    }
    expect(await registroDopo(s, da)).toEqual([]);
    expect(await statoSessioni(op.id)).toEqual(prima);
  });

  it('su una modifica: 400, niente cambia, niente nel registro', async () => {
    const cookie = await sessione();
    const da = await ultimoProgressivo(s);
    const corpo = { tipo: 'altro', testo: 'Di nascosto', chiave: randomUUID() };
    const url = `/api/aziende/${azienda}/note`;
    const r = await s.chiedi('POST', url, { cookie, corpo, intestazioni: DA_SOLA });
    expect(r.statusCode).toBe(400);
    expect(r.json<{ errore: { codice: string } }>().errore.codice).toBe('AUTOMATICA_NON_AMMESSA');
    const note = await s.admin`select 1 from crm.nota where azienda_id = ${azienda}`;
    expect(note).toHaveLength(0);
    expect(await registroDopo(s, da)).toEqual([]);
  });
});

describe('S-75, S-57: registro non scrivibile ⇒ la rilettura non dà dati', () => {
  const IP_GUASTO = '203.0.113.251';
  beforeAll(async () => {
    await s.admin.unsafe(`
      create or replace function public.prova_tempo_reale_guasto() returns trigger
      language plpgsql as $$ begin
        if new.ip = '${IP_GUASTO}' then raise exception 'registro non scrivibile (prova)'; end if;
        return new;
      end $$`);
    await s.admin.unsafe(`
      create trigger zz_prova_tempo_reale_guasto before insert on crm.registro
      for each row execute function public.prova_tempo_reale_guasto()`);
  });
  afterAll(async () => {
    await s.admin.unsafe('drop trigger if exists zz_prova_tempo_reale_guasto on crm.registro');
    await s.admin.unsafe('drop function if exists public.prova_tempo_reale_guasto()');
  });

  it('ogni rilettura: errore senza dati; riprovando, una riga sola e automatica', async () => {
    const cookie = await sessione();
    for (const r of RILETTURE) {
      const da = await ultimoProgressivo(s);
      for (let i = 0; i < 2; i++) {
        const guasta = await manda(r, cookie, { ip: IP_GUASTO });
        expect(guasta.statusCode, r.rotta).toBe(500);
        expect(Object.keys(guasta.json<object>()), r.rotta).toEqual(['errore']);
      }
      expect(await registroDopo(s, da), r.rotta).toEqual([]);
      for (let i = 0; i < 2; i++) expect((await manda(r, cookie)).statusCode, r.rotta).toBe(200);
      const righe = await registroDopo(s, da);
      expect(
        righe.map((x) => [x.operatore_id, x.attore, x.dettagli.automatica]),
        r.rotta,
      ).toEqual([[op.id, 'operatore', true]]);
    }
  });
});

describe('S-75: il filtro del registro nasconde solo le riletture automatiche', () => {
  const leggi = async (cookie: string, q: string) => {
    const r = await s.chiedi('GET', `/api/registro?${q}`, { cookie });
    expect(r.statusCode, r.body).toBe(200);
    return r.json<{ righe: { progressivo: number; azione: string }[] }>().righe;
  };

  it('i gesti e le modifiche restano sempre, e l’uso del filtro lascia traccia', async () => {
    const cookie = await sessione();
    const da = await ultimoProgressivo(s);
    const scheda = RILETTURE.find((r) => r.rotta === 'GET /api/aziende/:id');
    if (!scheda) throw new Error('manca la scheda');
    expect((await manda(scheda, cookie)).statusCode).toBe(200);
    expect((await s.chiedi('GET', scheda.url, { cookie })).statusCode).toBe(200);
    // Una modifica con lo stesso segno nei dettagli: non deve poter sparire dalla pagina.
    await s.sql`
      insert into crm.registro (attore, operatore_id, azione, azienda_id, dettagli)
      values ('operatore', ${op.id}, 'nota.eliminata', ${azienda}, '{"automatica": true}'::jsonb)`;
    const viste = async (q: string) =>
      (await leggi(cookie, `aziendaId=${azienda}${q}`))
        .filter((r) => r.progressivo > da && r.azione !== 'registro.consultato')
        .map((r) => r.progressivo - da);
    // Di partenza si vede tutto.
    expect(await viste('')).toEqual([3, 2, 1]);
    expect(await viste('&automatiche=mostra')).toEqual([3, 2, 1]);
    expect(await viste('&automatiche=nascondi')).toEqual([3, 2]);
    const usi = (await registroDopo(s, da)).filter((x) => x.azione === 'registro.consultato');
    expect(usi.map((x) => x.dettagli.automatiche)).toEqual([undefined, 'nascondi']);
  });

  it('un valore fuori elenco: 400', async () => {
    const cookie = await sessione();
    for (const q of [
      'automatiche=',
      'automatiche=true',
      'automatiche=Nascondi',
      'automatiche=nascondi&automatiche=mostra',
      "automatiche=nascondi'--",
      'automatica=true',
    ]) {
      const r = await s.chiedi('GET', `/api/registro?${encodeURI(q)}`, { cookie });
      expect(r.statusCode, q).toBe(400);
    }
  });
});
