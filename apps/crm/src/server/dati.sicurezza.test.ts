/**
 * crm-sicurezza, fase 3: che cosa esce dal servizio (docs/security/threat-crm.md, S-47). Un'azienda
 * vera del programma, con stringhe uniche dove il CRM non deve guardare; poi il calcolo vero dei
 * riepiloghi e ogni rotta di lettura, elencata in automatico.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { POST_DI_SOLA_LETTURA } from './aziende/rotte.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';
import { ROTTE_PUBBLICHE } from './rotte-pubbliche.js';
import { calcolaRiepiloghi } from './utilizzo/calcolo.js';

const azienda = randomUUID();
const utente = randomUUID();
const entita = randomUUID();
const sigla = randomUUID().slice(0, 8);
const NOME = `Azienda Visibile ${sigla}`;
const SENTINELLE = {
  nomeUtente: `Sentinella Nome ${sigla}`,
  email: `sentinella.${sigla}@example.test`,
  prima: `sentinella-prima-${sigla}`,
  dopo: `sentinella-dopo-${sigla}`,
  motivo: `sentinella-motivo-${sigla}`,
  browser: `sentinella-browser-${sigla}`,
  ip: '198.51.100.77',
  utente,
  entita,
};

let s: ServizioProva;
let op: OperatoreProva;
let cookie: string;

beforeAll(async () => {
  s = await creaServizioProva();
  op = await creaOperatoreAttivato(s);
  cookie = await entra(s, op);
  await s.admin.begin(async (tx) => {
    // Solo sul database di prova: righe preparate a mano, senza i trigger dell'audit.
    await tx.unsafe('SET LOCAL session_replication_role = replica');
    await tx`insert into tenant (id, ragione_sociale, stato) values (${azienda}, ${NOME}, 'attivo')`;
    await tx`insert into utente (id, email, nome, stato)
      values (${utente}, ${SENTINELLE.email}, ${SENTINELLE.nomeUtente}, 'attivo')`;
    await tx`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${utente}, ${azienda}, 'admin', 'attivo', true)`;
    await tx`
      insert into audit_log (tenant_id, progressivo, utente_id, attore, azione, entita_tipo,
        entita_id, prima, dopo, motivo, ip, user_agent, hash)
      values (${azienda}, 1, ${utente}, 'utente', 'crea', 'registrazione', ${entita},
        ${tx.json({ x: SENTINELLE.prima })}, ${tx.json({ x: SENTINELLE.dopo })},
        ${SENTINELLE.motivo}, ${SENTINELLE.ip}, ${SENTINELLE.browser}, 'x')`;
  });
  const e = await calcolaRiepiloghi(s.sql, 'servizio');
  if (e.esito !== 'ok') throw e.esito === 'errore' ? e.causa : new Error(e.esito);
});
afterAll(async () => {
  await s.admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
  await s.chiudi();
});

it('S-46: nessuna funzione di lettura del database, elencata dal catalogo, dà quelle stringhe', async () => {
  const funzioni = await s.admin<{ nome: string; argomenti: string[] }[]>`
    select p.proname as nome,
      coalesce((select array_agg(format_type(t, null) order by n)
        from unnest(p.proargtypes::oid[]) with ordinality as a(t, n)), '{}') as argomenti
    from pg_proc p where p.pronamespace = 'crm_lettura'::regnamespace order by 1`;
  expect(funzioni.length).toBeGreaterThanOrEqual(5);
  for (const { nome, argomenti } of funzioni) {
    // Date: gli ultimi 7 giorni, dalla più vecchia; numeri: le settimane.
    let date = 0;
    const valori = argomenti.map((t) => {
      if (t === 'uuid') return `'${azienda}'::uuid`;
      if (t === 'date') return date++ === 0 ? 'current_date - 7' : 'current_date + 1';
      if (t === 'integer') return '12';
      throw new Error(`${nome}: argomento ${t} da aggiungere a questa prova`);
    });
    const righe = await s.sql.unsafe<{ r: string }[]>(
      `select row_to_json(x)::text as r from crm_lettura.${nome}(${valori.join(', ')}) x`,
    );
    const testo = righe.map((x) => x.r).join('\n');
    // Le sedi mancano a quest'azienda; tutte le altre funzioni devono avere qualcosa da dire.
    if (nome !== 'sedi') expect(righe.length, nome).toBeGreaterThan(0);
    for (const [quale, sentinella] of Object.entries(SENTINELLE)) {
      expect(testo.includes(sentinella), `${nome}: ${quale}`).toBe(false);
    }
  }
});

it('S-47: nessuna rotta di lettura fa uscire persone, contenuti o identificativi di utenti', async () => {
  const letture = [
    ...s.app.elencoRotte
      .filter((r) => r.metodo === 'GET' && r.percorso.startsWith('/api/'))
      .map((r) => `GET ${r.percorso}`)
      .filter((k) => !ROTTE_PUBBLICHE.includes(k)),
    ...Object.keys(POST_DI_SOLA_LETTURA),
  ];
  expect(letture).toContain('POST /api/aziende/cerca');
  expect(letture).toContain('GET /api/aziende/:id/attivita');
  for (const k of letture) {
    const [metodo = '', percorso = ''] = k.split(' ');
    const r = await s.chiedi(metodo, percorso.replace(':id', azienda), { cookie, corpo: {} });
    expect(r.statusCode, k).toBe(200);
    for (const [quale, testo] of Object.entries(SENTINELLE)) {
      expect(r.body.includes(testo), `${k}: ${quale}`).toBe(false);
    }
    // Controllo della prova: l'azienda c'è, e la sua operazione è stata contata.
    if (k === 'POST /api/aziende/cerca') {
      const { aziende } = r.json<{ aziende: { id: string; operazioni7: number }[] }>();
      expect(aziende.find((a) => a.id === azienda)?.operazioni7).toBe(1);
    }
  }
  // Nemmeno nel file esportato, dove l'azienda c'è.
  const file = await s.chiedi('POST', '/api/aziende/esporta', {
    cookie,
    corpo: { codice: op.codice() },
  });
  expect(file.statusCode).toBe(200);
  expect(file.body).toContain(NOME);
  for (const [quale, testo] of Object.entries({ ...SENTINELLE, azienda })) {
    expect(file.body.includes(testo), `CSV: ${quale}`).toBe(false);
  }
  // Nemmeno nelle tabelle che il CRM riempie da sé.
  const [t] = await s.admin<{ t: string }[]>`
    select (select string_agg(r::text, '|') from crm.riepilogo_azienda r)
      || (select string_agg(u::text, '|') from crm.utilizzo_giornaliero u) as t`;
  expect(t?.t).toContain(NOME);
  for (const [quale, testo] of Object.entries(SENTINELLE)) {
    expect(t?.t.includes(testo), `tabelle: ${quale}`).toBe(false);
  }
});
