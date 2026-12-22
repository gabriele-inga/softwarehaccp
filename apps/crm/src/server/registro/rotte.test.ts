/** F-348: consultazione e verifica del registro del CRM. */
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  BROWSER_PROVA,
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { sblocca } from '../comandi/operazioni.js';
import { FILE_ANCORE } from './ancore.js';
import { AZIONI, GRUPPI } from './voci.js';

let s: ServizioProva;
let op: OperatoreProva;
let cookie: string;
let cartella: string;
const azienda = randomUUID();
const sparita = randomUUID();

interface Riga {
  progressivo: number;
  il: string;
  attore: string;
  operatore: { id: string; nome: string } | null;
  azione: string;
  azienda: { id: string; nome: string | null } | null;
  dettagli: Record<string, unknown>;
}
interface Risposta {
  righe: Riga[];
  altre: boolean;
  azienda?: { id: string; nome: string | null };
}
const prendi = (q = '') => s.chiedi('GET', `/api/registro${q}`, { cookie });
async function leggi(q = ''): Promise<Risposta> {
  const r = await prendi(q);
  expect(r.statusCode, r.body).toBe(200);
  return r.json<Risposta>();
}
const scrivi = (azione: string, dettagli: object = {}, aziendaId: string | null = null) =>
  s.sql`insert into crm.registro (attore, operatore_id, azione, azienda_id, dettagli)
    values ('operatore', ${op.id}, ${azione}, ${aziendaId}, ${s.sql.json(dettagli as never)})`;

beforeAll(async () => {
  cartella = await mkdtemp(join(tmpdir(), 'crm-verifica-'));
  s = await creaServizioProva({ env: { CRM_ANCORE_DIR: cartella } });
  op = await creaOperatoreAttivato(s, { nome: 'Dario Prova' });
  cookie = await entra(s, op);
  await s.admin`insert into tenant (id, ragione_sociale) values (${azienda}, 'Registro & Figli')`;
}, 120_000);
afterAll(async () => {
  await s.chiudi();
  await rm(cartella, { recursive: true, force: true });
});

describe('elenchi chiusi', () => {
  it('ogni azione scritta dal codice ha il suo gruppo', () => {
    const radice = join(import.meta.dirname, '..');
    const trovate = new Set<string>();
    for (const f of readdirSync(radice, { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.ts') || f.endsWith('.test.ts') || f.startsWith('prova')) continue;
      if (f.endsWith('voci.ts')) continue;
      const testo = readFileSync(join(radice, f), 'utf8');
      const nomi =
        /'((?:accesso|sessione|sessioni|attivazione|profilo|elenco|azienda|etichette|etichetta|operatori|registro|riepiloghi|comando|avviso|pulizia|nota|note|promemoria|referente)\.[a-z_]+)'/g;
      for (const m of testo.matchAll(nomi)) trovate.add(m[1] ?? '');
      trovate.delete(FILE_ANCORE);
      for (const m of testo.matchAll(/azione: '([a-z_.]+\.[a-z_]+)'/g)) trovate.add(m[1] ?? '');
    }
    // Tre righe le scrivono le funzioni del database (F-352).
    const migrazioni = join(radice, '../../../../packages/db/migrations');
    for (const f of readdirSync(migrazioni).filter((x) => x.endsWith('.sql'))) {
      const testo = readFileSync(join(migrazioni, f), 'utf8');
      for (const m of testo.matchAll(/'operatore', p_operatore, '([a-z_.]+)'/g)) {
        trovate.add(m[1] ?? '');
      }
    }
    expect(trovate.size).toBeGreaterThan(30);
    expect([...trovate].filter((a) => !Object.hasOwn(AZIONI, a))).toEqual([]);
    expect(Object.keys(AZIONI).filter((a) => !trovate.has(a))).toEqual([]);
  });

  it('nessuna azione mostra sessioni o impronte (S-60)', () => {
    const chiavi = Object.values(AZIONI).flatMap((a) => a.dettagli);
    expect(chiavi).not.toContain('sessione');
    expect(chiavi).not.toContain('impronta');
  });
});

describe('GET /api/registro', () => {
  it('forma esatta della riga; escono solo i dettagli previsti', async () => {
    await scrivi('profilo.conferma_errata', {
      azione: 'esportazione',
      sessioneChiusa: false,
      sessione: 'non-deve-uscire',
      nuova: 'non-deve-uscire',
    });
    const r = await leggi('?gruppo=sicurezza');
    expect(r.righe[0]).toEqual({
      progressivo: expect.any(Number) as number,
      il: expect.stringMatching(/^\d{4}-.*Z$/) as string,
      attore: 'operatore',
      operatore: { id: op.id, nome: 'Dario Prova' },
      azione: 'profilo.conferma_errata',
      esito: 'ok',
      azienda: null,
      dettagli: { azione: 'esportazione', sessioneChiusa: false },
      indirizzo: null,
      browser: null,
    });
    const { righe } = await leggi('?gruppo=accessi');
    expect(righe[0]).toMatchObject({ azione: 'accesso.riuscito', browser: BROWSER_PROVA });
  });

  it('azione non prevista: si vede, senza dettagli, in `sistema`', async () => {
    await scrivi('novita.mai_vista', { testo: 'non-deve-uscire' });
    expect((await leggi('?gruppo=sistema')).righe[0]).toMatchObject({
      azione: 'novita.mai_vista',
      dettagli: {},
    });
  });

  it('ogni riga sta in un gruppo e in uno solo; `comandi` ha solo comandi', async () => {
    await sblocca(s.comando);
    const tutte = async (q: string) => {
      const righe: Riga[] = [];
      let prima: number | null = null;
      for (;;) {
        const r: Risposta = await leggi(`?${q}${prima ? `&primaDi=${String(prima)}` : ''}`);
        righe.push(...r.righe);
        if (!r.altre) return righe;
        prima = r.righe.at(-1)?.progressivo ?? null;
      }
    };
    const fine = await ultimoProgressivo(s);
    const perGruppo = new Map<number, number>();
    for (const g of GRUPPI) {
      for (const r of await tutte(`gruppo=${g}`)) {
        if (r.progressivo > fine) continue;
        perGruppo.set(r.progressivo, (perGruppo.get(r.progressivo) ?? 0) + 1);
        expect(r.attore === 'comando', r.azione).toBe(g === 'comandi');
      }
    }
    const [n] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.registro where progressivo <= ${fine}`;
    expect(perGruppo.size).toBe(n?.n);
    expect([...perGruppo.values()].every((x) => x === 1)).toBe(true);
  });

  it('si scorre senza saltare né ripetere, anche se il registro cresce intanto', async () => {
    for (let i = 0; i < 120; i++) await scrivi('azienda.aperta', {}, azienda);
    const viste: number[] = [];
    let q = `?aziendaId=${azienda}&gruppo=consultazioni`;
    for (let giro = 0; ; giro++) {
      const r = await leggi(q);
      viste.push(...r.righe.filter((x) => x.azione === 'azienda.aperta').map((x) => x.progressivo));
      expect(r.righe.length).toBeLessThanOrEqual(50);
      if (!r.altre) break;
      expect(giro).toBeLessThan(10);
      await scrivi('azienda.aperta', {}, azienda);
      q = `?aziendaId=${azienda}&gruppo=consultazioni&primaDi=${String(r.righe.at(-1)?.progressivo)}`;
    }
    expect(viste).toHaveLength(120);
    expect(viste).toEqual([...new Set(viste)].sort((a, b) => b - a));
  });

  it('con `aziendaId` il nome dell’azienda c’è anche senza righe; se non esiste più, null', async () => {
    const senza = randomUUID();
    await s.admin`insert into tenant (id, ragione_sociale) values (${senza}, 'Mai Guardata')`;
    expect(await leggi(`?aziendaId=${senza}`)).toEqual({
      righe: [],
      altre: false,
      azienda: { id: senza, nome: 'Mai Guardata' },
    });
    await scrivi('azienda.aperta', {}, sparita);
    const r = await leggi(`?aziendaId=${sparita}`);
    expect(r.azienda).toEqual({ id: sparita, nome: null });
    expect(r.righe[0]?.azienda).toEqual({ id: sparita, nome: null });
    expect((await leggi(`?aziendaId=${azienda}`)).righe[0]?.azienda?.nome).toBe('Registro & Figli');
    expect(await leggi()).not.toHaveProperty('azienda');
  });

  it('filtro per operatore; `dal` e `al` sono giorni di Roma compresi', async () => {
    const altro = await creaOperatoreAttivato(s);
    await entra(s, altro);
    const { righe } = await leggi(`?operatoreId=${altro.id}`);
    expect(righe.length).toBeGreaterThan(0);
    expect(righe.every((r) => r.operatore?.id === altro.id)).toBe(true);

    // Solo sul database di prova: una riga alle 00:10 del 2 novembre a Roma, 23:10 UTC del primo.
    const p = await scrivi('azienda.aperta', {}, azienda).then(() => ultimoProgressivo(s));
    const [vera] = await s.admin<{ il: string }[]>`
      select il::text as il from crm.registro where progressivo = ${p}`;
    const sposta = (il: string) =>
      s.admin.begin(async (tx) => {
        await tx.unsafe('SET LOCAL session_replication_role = replica');
        await tx`update crm.registro set il = ${il}::text::timestamptz where progressivo = ${p}`;
      });
    await sposta('2021-11-01T23:10:00Z');
    const del = async (dal: string, al: string) =>
      (await leggi(`?dal=${dal}&al=${al}`)).righe.map((r) => r.progressivo);
    try {
      expect(await del('2021-11-02', '2021-11-02')).toEqual([p]);
      expect(await del('2021-11-01', '2021-11-01')).toEqual([]);
    } finally {
      await sposta(vera?.il ?? ''); // la catena torna integra per le altre prove
    }
  });

  it('le letture fatte dalla pagina da sola si nascondono; una modifica mai (F-358)', async () => {
    const mia = randomUUID();
    await s.admin`insert into tenant (id, ragione_sociale) values (${mia}, 'Filtro Prova')`;
    const visibili: number[] = [];
    for (let i = 0; i < 60; i++) {
      await scrivi('azienda.aperta', { automatica: true }, mia);
      // Gesti, e una modifica che per errore portasse lo stesso campo.
      if (i % 2) await scrivi('azienda.aperta', {}, mia);
      else await scrivi('nota.modificata', { automatica: true, campi: ['testo'] }, mia);
      visibili.unshift(await ultimoProgressivo(s));
    }
    const numeri = (r: Risposta) => r.righe.map((x) => x.progressivo);
    const q = `?aziendaId=${mia}&automatiche=nascondi`;
    const prima = await leggi(q);
    expect([numeri(prima), prima.altre]).toEqual([visibili.slice(0, 50), true]);
    const seconda = await leggi(`${q}&primaDi=${String(visibili[49])}`);
    expect(numeri(seconda)).toEqual(visibili.slice(50));
    expect(seconda.altre).toBe(false);

    // Di partenza si vedono, e la riga dice che è stata la pagina.
    const tutte = await leggi(`?aziendaId=${mia}`);
    expect(tutte.righe.filter((x) => x.dettagli.automatica === true).length).toBeGreaterThan(20);
    // Il filtro lascia traccia nella riga della consultazione.
    const consultate = (await leggi(`?aziendaId=${mia}&gruppo=consultazioni`)).righe.filter(
      (x) => x.azione === 'registro.consultato',
    );
    expect(consultate.map((x) => x.dettagli.automatiche)).toEqual([
      undefined,
      'nascondi',
      'nascondi',
    ]);
  });

  it('ingressi non validi: 400', async () => {
    for (const q of [
      'primaDi=0',
      'primaDi=-1',
      'primaDi=1.5',
      'primaDi=9999999999999999',
      "primaDi=1'--",
      'gruppo=tutti',
      'automatiche=no',
      'automatiche=',
      'operatoreId=1',
      'aziendaId=x',
      'dal=2027-02-30',
      'dal=2027-01-02&al=2027-01-01',
      'dal=2026-01-01&al=2027-01-02',
      'pagina=1',
    ]) {
      expect((await prendi(`?${q}`)).statusCode, q).toBe(400);
    }
    expect((await prendi('?dal=2026-01-01&al=2027-01-01')).statusCode).toBe(200);
    expect((await s.chiedi('GET', '/api/registro')).statusCode).toBe(401);
  });
});

describe('GET /api/registro/verifica', () => {
  it('confronta senza scrivere l’ancora; una al minuto in tutto; lascia la sua riga', async () => {
    // Prima: ogni accesso sposta avanti l'orologio di prova.
    const altro = await entra(s, await creaOperatoreAttivato(s));
    await s.app.avvisi.finiti();
    const da = await ultimoProgressivo(s);
    const r = await s.chiedi('GET', '/api/registro/verifica', { cookie });
    expect(r.statusCode).toBe(200);
    const corpo = r.json<{ righe: number }>();
    expect(corpo).toEqual({
      integra: true,
      righe: expect.any(Number) as number,
      primoAnelloRotto: null,
      motivo: null,
      confronto: expect.stringMatching(/^(assente|scomparsa)$/) as string,
      ancora: null,
    });
    expect(await readdir(cartella)).toEqual([]);
    expect(await registroDopo(s, da)).toMatchObject([
      { azione: 'registro.verificato', dettagli: { integra: true, righe: corpo.righe } },
    ]);
    expect((await s.chiedi('GET', '/api/registro/verifica', { cookie: altro })).statusCode).toBe(
      429,
    );
  });
});
