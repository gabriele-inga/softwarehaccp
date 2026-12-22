/** F-358: segnale delle novità e letture rifatte dalla pagina da sola. */
import { randomUUID } from 'node:crypto';
import { aggiungiGiorni, dataLocale } from '@haccp/shared';
import type postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connessioneCome,
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { AZIONI, AZIONI_AUTOMATICHE, NON_NOVITA, NOVITA } from '../registro/voci.js';
import {
  INTESTAZIONE_AUTOMATICA,
  LETTURE_AUTOMATICHE,
  ROTTE_PUBBLICHE,
} from '../rotte-pubbliche.js';
import { PARTI_MASSIME, RIGHE_MASSIME, type Novita } from './novita.js';

let s: ServizioProva;
let op: OperatoreProva;
let cookie: string;
const azienda = randomUUID();
const MINUTO = 60_000;
const DA_SOLA = { [INTESTAZIONE_AUTOMATICA.nome]: INTESTAZIONE_AUTOMATICA.valore };

beforeAll(async () => {
  s = await creaServizioProva();
  op = await creaOperatoreAttivato(s, { nome: 'Dario Prova' });
  cookie = await entra(s, op);
  await s.admin`insert into tenant (id, ragione_sociale) values (${azienda}, 'Novità Prova')`;
  // L'avviso dell'accesso scrive la sua riga più tardi: qui i numeri si contano.
  await s.app.avvisi.finiti();
}, 120_000);
afterAll(() => s.chiudi());

const scrivi = (
  azione: string,
  dettagli: object = {},
  aziendaId: string | null = azienda,
  esito = 'ok',
  // Il registro accetta righe solo dalle connessioni del CRM, mai dal superutente.
  sql: postgres.Sql = s.sql,
) => sql`
  insert into crm.registro (attore, operatore_id, azione, esito, azienda_id, dettagli)
  values ('operatore', ${op.id}, ${azione}, ${esito}, ${aziendaId}, ${sql.json(dettagli as never)})`;

const chiedi = (q = '', con = cookie) => s.chiedi('GET', `/api/novita${q}`, { cookie: con });
async function dopo(numero: number, con = cookie): Promise<Novita> {
  // L'orologio di prova non corre da solo: così non si arriva al limite, che ha la sua prova.
  s.orologio.avanza(1_000);
  const r = await chiedi(`?dopo=${String(numero)}`, con);
  expect(r.statusCode, r.body).toBe(200);
  return r.json<Novita>();
}

describe('elenchi', () => {
  it('ogni azione del gruppo «modifiche» è una novità, o è esclusa con un motivo (T-11)', () => {
    const modifiche = Object.keys(AZIONI).filter((a) => AZIONI[a]?.gruppo === 'modifiche');
    expect([...Object.keys(NOVITA), ...Object.keys(NON_NOVITA)].sort()).toEqual(modifiche.sort());
    expect(Object.keys(NOVITA).filter((a) => a in NON_NOVITA)).toEqual([]);
  });
});

describe('GET /api/novita', () => {
  it('ogni azione dell’elenco dà la sua parte; consultazioni ed esiti negativi nessuna', async () => {
    for (const [azione, parte] of Object.entries(NOVITA)) {
      const generale = azione.startsWith('etichetta.');
      const da = await ultimoProgressivo(s);
      await scrivi(azione, {}, generale ? null : azienda);
      expect(await dopo(da), azione).toEqual({
        numero: da + 1,
        tutto: false,
        parti: [{ parte, aziendaId: generale ? null : azienda }],
      });
    }
    const da = await ultimoProgressivo(s);
    // Non quelle di `comandi` e `sistema`: il registro di prova è di tutti i file, e una riga finta
    // di un'ancora cambierebbe l'esito delle prove dei comandi.
    const altre = Object.keys(AZIONI).filter(
      (a) => !(a in NOVITA) && !['comandi', 'sistema'].includes(AZIONI[a]?.gruppo ?? ''),
    );
    expect(altre.length).toBeGreaterThan(20);
    for (const azione of altre) await scrivi(azione);
    await scrivi('nota.creata', {}, azienda, 'negato');
    await scrivi('nota.creata', {}, azienda, 'errore');
    expect(await dopo(da)).toEqual({ numero: da + altre.length + 2, tutto: false, parti: [] });
  });

  it('stessa parte e azienda una volta sola; niente di nuovo, elenco vuoto', async () => {
    const altra = randomUUID();
    const da = await ultimoProgressivo(s);
    for (let i = 0; i < 3; i++) await scrivi('nota.creata');
    await scrivi('nota.modificata', {}, altra);
    await scrivi('referente.creato');
    const r = await dopo(da);
    expect(r.parti).toHaveLength(3);
    expect(r.parti).toEqual(
      expect.arrayContaining([
        { parte: 'note', aziendaId: azienda },
        { parte: 'note', aziendaId: altra },
        { parte: 'scheda', aziendaId: azienda },
      ]),
    );
    expect(await dopo(r.numero)).toEqual({ numero: r.numero, tutto: false, parti: [] });
  });

  it('dalle rotte vere: completare con un esito rilegge anche le note; niente testi o nomi', async () => {
    const creaPromemoria = async () => {
      const r = await s.chiedi('POST', `/api/aziende/${azienda}/promemoria`, {
        cookie,
        corpo: {
          titolo: 'Titolo-segreto',
          scadenza: aggiungiGiorni(dataLocale(s.orologio()), 1),
          assegnatarioId: op.id,
          chiave: randomUUID(),
        },
      });
      expect(r.statusCode, r.body).toBe(201);
      return r.json<{ id: string }>().id;
    };
    const parti = async (corpo: object) => {
      const id = await creaPromemoria();
      const da = await ultimoProgressivo(s);
      const r = await s.chiedi('POST', `/api/promemoria/${id}/completa`, { cookie, corpo });
      expect(r.statusCode, r.body).toBe(200);
      const segnale = await dopo(da);
      expect(JSON.stringify(segnale)).not.toMatch(/segreto|Dario|Novità Prova/);
      expect(JSON.stringify(segnale)).not.toContain(op.id);
      return segnale.parti.map((p) => p.parte).sort();
    };
    expect(await parti({})).toEqual(['promemoria']);
    expect(await parti({ esito: { tipo: 'telefonata', testo: 'Esito-segreto' } })).toEqual([
      'note',
      'promemoria',
    ]);
  });

  it('due salvataggi sovrapposti: nessun cambio si perde', async () => {
    const uno = await connessioneCome('crm_app');
    const due = await connessioneCome('crm_app');
    try {
      const da = await ultimoProgressivo(s);
      let concludi = (): void => undefined;
      const attesa = new Promise<void>((ok) => (concludi = ok));
      let scritta = (): void => undefined;
      const primaScritta = new Promise<void>((ok) => (scritta = ok));
      const primo = uno.begin(async (tx) => {
        await scrivi('nota.creata', {}, azienda, 'ok', tx as unknown as postgres.Sql);
        scritta();
        await attesa;
      });
      await primaScritta;
      let secondoFinito = false;
      const secondo = scrivi('referente.creato', {}, azienda, 'ok', due).then(() => {
        secondoFinito = true;
      });
      // Il primo non è concluso: il secondo aspetta, e il segnale resta al numero di prima.
      await new Promise((ok) => setTimeout(ok, 200));
      expect(secondoFinito).toBe(false);
      expect(await dopo(da)).toEqual({ numero: da, tutto: false, parti: [] });
      concludi();
      await Promise.all([primo, secondo]);
      const r = await dopo(da);
      expect(r.numero).toBe(da + 2);
      expect(r.parti.map((p) => p.parte).sort()).toEqual(['note', 'scheda']);
    } finally {
      await Promise.all([uno.end({ timeout: 5 }), due.end({ timeout: 5 })]);
    }
  });

  it('`dopo` assente, troppo alto o troppo vecchio: rileggere tutto (T-15)', async () => {
    const numero = await ultimoProgressivo(s);
    const tutto = { numero, tutto: true, parti: [] };
    expect((await chiedi()).json()).toEqual(tutto);
    expect(await dopo(numero + 1)).toEqual(tutto);
    const da = numero;
    await scrivi('nota.creata');
    await s.sql`
      insert into crm.registro (attore, operatore_id, azione, azienda_id)
      select 'operatore', ${op.id}, 'azienda.aperta', ${azienda}
      from generate_series(1, ${RIGHE_MASSIME - 1})`;
    // Al limite si vede ancora la prima riga; una in più e si rilegge tutto.
    expect(await dopo(da)).toEqual({
      numero: da + RIGHE_MASSIME,
      tutto: false,
      parti: [{ parte: 'note', aziendaId: azienda }],
    });
    await scrivi('azienda.aperta');
    expect(await dopo(da)).toEqual({ numero: da + RIGHE_MASSIME + 1, tutto: true, parti: [] });
  });

  it('troppe parti diverse: rileggere tutto', async () => {
    const da = await ultimoProgressivo(s);
    for (let i = 0; i < PARTI_MASSIME; i++) await scrivi('nota.creata', {}, randomUUID());
    const giuste = await dopo(da);
    expect([giuste.tutto, giuste.parti.length]).toEqual([false, PARTI_MASSIME]);
    await scrivi('nota.creata', {}, randomUUID());
    expect(await dopo(da)).toEqual({ numero: da + PARTI_MASSIME + 1, tutto: true, parti: [] });
  });

  it('`dopo` scritto male: 400; senza sessione: 401', async () => {
    const sbagliati = ['', '-1', '1.5', '01', '1e3', '1&dopo=2', '1&da=1', '9999999999999999'];
    for (const valore of sbagliati) {
      expect((await chiedi(`?dopo=${valore}`)).statusCode, valore).toBe(400);
    }
    expect((await s.chiedi('GET', '/api/novita?dopo=x')).statusCode).toBe(401);
  });

  it('il numero di partenza è in GET /api/sessione', async () => {
    await scrivi('nota.creata');
    const r = await s.chiedi('GET', '/api/sessione', { cookie });
    const { novita } = r.json<{ novita: number }>();
    expect(novita).toBe(await ultimoProgressivo(s));
    await scrivi('nota.creata');
    expect((await dopo(novita)).parti).toEqual([{ parte: 'note', aziendaId: azienda }]);
  });
});

/** Come si chiama ognuna delle letture dell'elenco, e la riga che lascia. */
const CHIAMATE: Record<string, { url: string; corpo?: object; azione: string }> = {
  'GET /api/aziende/:id': { url: `/api/aziende/${azienda}`, azione: 'azienda.aperta' },
  'GET /api/aziende/:id/note': { url: `/api/aziende/${azienda}/note`, azione: 'note.consultate' },
  'GET /api/promemoria': { url: '/api/promemoria', azione: 'promemoria.consultati' },
  'POST /api/aziende/cerca': { url: '/api/aziende/cerca', corpo: {}, azione: 'elenco.consultato' },
  'GET /api/etichette': { url: '/api/etichette', azione: 'etichette.consultate' },
};
const rileggi = (rotta: string, con: string, intestazioni: Record<string, string> = DA_SOLA) => {
  const c = CHIAMATE[rotta];
  if (!c) throw new Error(rotta);
  return s.chiedi(rotta.split(' ')[0] ?? '', c.url, { cookie: con, intestazioni, corpo: c.corpo });
};

describe('letture rifatte dalla pagina da sola', () => {
  it('le prove le coprono tutte, e il filtro del registro conosce le stesse azioni', () => {
    expect(Object.keys(CHIAMATE).sort()).toEqual([...LETTURE_AUTOMATICHE].sort());
    expect(
      Object.values(CHIAMATE)
        .map((c) => c.azione)
        .sort(),
    ).toEqual([...AZIONI_AUTOMATICHE].sort());
  });

  it.each(LETTURE_AUTOMATICHE)(
    '%s: riga sua con `automatica`, contata a parte dai gesti (T-9, T-10)',
    async (rotta) => {
      const mia = await entra(s, op);
      await s.app.avvisi.finiti();
      const azione = CHIAMATE[rotta]?.azione;
      const righe = async (intestazioni: Record<string, string>) => {
        const da = await ultimoProgressivo(s);
        const r = await rileggi(rotta, mia, intestazioni);
        expect(r.statusCode, r.body).toBe(200);
        return (await registroDopo(s, da)).map((x) => [x.azione, x.dettagli.automatica]);
      };
      // La riga automatica non copre il gesto che viene dopo, e il contrario.
      expect(await righe(DA_SOLA)).toEqual([[azione, true]]);
      expect(await righe({})).toEqual([[azione, undefined]]);
      expect(await righe(DA_SOLA)).toEqual([]);
      expect(await righe({})).toEqual([]);
      s.orologio.avanza(5 * MINUTO);
      expect(await righe(DA_SOLA)).toEqual([[azione, true]]);
      expect(await righe({})).toEqual([[azione, undefined]]);
    },
  );

  it('fuori elenco, o con un altro valore: 400; senza sessione 401 (T-2)', async () => {
    const rotte = s.app.elencoRotte.filter((r) => r.metodo !== 'OPTIONS');
    expect(rotte.length).toBeGreaterThan(30);
    const mia = await entra(s, op);
    for (const { metodo, percorso } of rotte) {
      const rotta = `${metodo} ${percorso}`;
      if (LETTURE_AUTOMATICHE.includes(rotta)) continue;
      const url = percorso.replaceAll(':id', azienda).replace('*', '');
      const con = await s.chiedi(metodo, url, { cookie: mia, intestazioni: DA_SOLA });
      expect(con.statusCode, rotta).toBe(400);
      const senza = await s.chiedi(metodo, url, { intestazioni: DA_SOLA });
      expect(senza.statusCode, rotta).toBe(ROTTE_PUBBLICHE.includes(rotta) ? 400 : 401);
    }
    for (const rotta of LETTURE_AUTOMATICHE) {
      for (const valore of ['', '0', 'true', '1, 1']) {
        const intestazioni = { [INTESTAZIONE_AUTOMATICA.nome]: valore };
        expect((await rileggi(rotta, mia, intestazioni)).statusCode, rotta).toBe(400);
      }
      expect((await rileggi(rotta, '')).statusCode, rotta).toBe(401);
    }
  });

  it('segnale, riletture e intestazione sbagliata non rinnovano; dopo 30 minuti 401 (T-1)', async () => {
    const mia = await entra(s, op);
    const ultima = async () => {
      const [r] = await s.admin<{ il: Date }[]>`
        select ultima_attivita_il as il from crm.sessione
        where operatore_id = ${op.id} order by creato_il desc limit 1`;
      return r?.il.getTime();
    };
    const prima = await ultima();
    for (let i = 0; i < 5; i++) {
      s.orologio.avanza(5 * MINUTO);
      expect((await chiedi('?dopo=0', mia)).statusCode).toBe(200);
      for (const rotta of LETTURE_AUTOMATICHE) {
        expect((await rileggi(rotta, mia)).statusCode, rotta).toBe(200);
      }
      const sbagliata = { [INTESTAZIONE_AUTOMATICA.nome]: 'si' };
      expect((await rileggi('GET /api/etichette', mia, sbagliata)).statusCode).toBe(400);
    }
    expect(await ultima()).toBe(prima);
    s.orologio.avanza(5 * MINUTO);
    expect((await chiedi('?dopo=0', mia)).statusCode).toBe(401);
    expect((await rileggi('GET /api/etichette', mia)).statusCode).toBe(401);
  });

  it('dopo 12 ore 401 anche con gesti continui', async () => {
    const mia = await entra(s, op);
    for (let i = 0; i < 12 * 3; i++) {
      s.orologio.avanza(20 * MINUTO);
      if (i === 12 * 3 - 1) break;
      const r = await s.chiedi('POST', '/api/sessione/rinnova', { cookie: mia });
      expect(r.statusCode).toBe(204);
    }
    expect((await chiedi('?dopo=0', mia)).statusCode).toBe(401);
    expect((await rileggi('GET /api/promemoria', mia)).statusCode).toBe(401);
  });

  it('60 al minuto per sessione, contati a parte; i gesti restano liberi (T-13)', async () => {
    const altra = await entra(s, op);
    const mia = await entra(s, op);
    const etichette = 'GET /api/etichette';
    for (let i = 0; i < 60; i++) expect((await chiedi('?dopo=0', mia)).statusCode).toBe(200);
    const troppi = await chiedi('?dopo=0', mia);
    expect(troppi.statusCode).toBe(429);
    expect(troppi.headers['retry-after']).toMatch(/^([1-9]|[1-5][0-9]|60)$/);
    // Un valore scritto male resta un 400: il limite viene dopo.
    expect((await chiedi('?dopo=x', mia)).statusCode).toBe(400);
    for (let i = 0; i < 60; i++) expect((await rileggi(etichette, mia)).statusCode).toBe(200);
    expect((await rileggi(etichette, mia)).statusCode).toBe(429);
    expect((await rileggi(etichette, mia, {})).statusCode).toBe(200);
    expect((await chiedi('?dopo=0', altra)).statusCode).toBe(200);
    expect((await rileggi(etichette, altra)).statusCode).toBe(200);
    s.orologio.avanza(MINUTO);
    expect((await chiedi('?dopo=0', mia)).statusCode).toBe(200);
    expect((await rileggi(etichette, mia)).statusCode).toBe(200);
  });
});
