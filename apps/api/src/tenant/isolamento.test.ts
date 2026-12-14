/**
 * F-085: suite parametrica di isolamento su **tutte** le rotte `/t/:tenantId/...` registrate.
 * Due aziende (A con le sedi S1 e S2, B) con dati marcati; per ogni rotta:
 * - un utente di B sull'azienda A riceve 404 (mai 403: l'azienda "non esiste");
 * - un utente di A limitato a S1 su S2 non riceve mai una risposta 2xx;
 * - nessuna lettura riuscita di chi è limitato a S1 contiene i dati di S2 o di B.
 * L'isolamento nel database (RLS) è in `packages/db/src/{rls,isolamento}.test.ts`, quello dei
 * job nel worker in `apps/worker/src/worker.test.ts`.
 */
import { dataLocale } from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creaAppTest, CSRF } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { app } = appTest;
const { chiama, azienda } = scenario(appTest);

const rotte: { method: string; url: string }[] = [];
app.addHook('onRoute', (r) => {
  if (!r.url.startsWith('/api/v1/t/:tenantId')) return;
  for (const m of [r.method].flat()) if (m !== 'HEAD') rotte.push({ method: m, url: r.url });
});

const MARCA_S2 = `FUORI-S2-${randomUUID().slice(0, 8)}`;
const MARCA_B = `FUORI-B-${randomUUID().slice(0, 8)}`;
type Utente = Awaited<ReturnType<typeof azienda>>['amministratore'];
let A: Awaited<ReturnType<typeof azienda>>;
let B: Awaited<ReturnType<typeof azienda>>;
let limitato: Utente;

/** Dati marcati in una sede: locale, punto di controllo, NC, attrezzatura, dispositivo. */
async function semina(t: string, sedeId: string, admin: Utente, marca: string) {
  await chiama('PATCH', `${t}/sedi/${sedeId}`, admin, { nome: `Sede ${marca}` });
  const locale = await chiama('POST', `${t}/sedi/${sedeId}/locali`, admin, {
    nome: `Locale ${marca}`,
  });
  const modelloId = (
    await chiama('POST', `${t}/modelli-registro/da-template`, admin, { codice: 'ricevimento' })
  ).json<{ id: string }>().id;
  const punto = await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, admin, {
    nome: `Punto ${marca}`,
    modelloId,
    // ESEMPIO – da definire dal consulente HACCP: valori usati solo per la prova.
    limiti: { imballo_integro: { atteso: true } },
    frequenza: { tipo: 'a_evento' },
  });
  expect(punto.statusCode).toBe(201);
  const nc = await chiama('POST', `${t}/sedi/${sedeId}/nc`, admin, { titolo: `NC ${marca}` });
  expect(nc.statusCode).toBe(201);
  await chiama('POST', `${t}/sedi/${sedeId}/attrezzature`, admin, { nome: `Forno ${marca}` });
  await chiama('POST', `${t}/sedi/${sedeId}/dispositivi`, admin, { nome: `Tablet ${marca}` });
  // F-222 (corsia A): voce del piano di campionamento con un esito (pericolo di un piano della sede).
  const piano = (
    await chiama('POST', `${t}/piani`, admin, { titolo: `Piano ${marca}`, sedeId })
  ).json<{ versione: { id: string } }>();
  const fase = (
    await chiama('POST', `${t}/versioni/${piano.versione.id}/fasi`, admin, {
      nome: `Fase ${marca}`,
    })
  ).json<{ id: string }>();
  const pericolo = (
    await chiama('POST', `${t}/versioni/${piano.versione.id}/pericoli`, admin, {
      faseId: fase.id,
      categoria: 'biologico',
      descrizione: `Pericolo ${marca}`,
    })
  ).json<{ id: string }>();
  const voce = await chiama('POST', `${t}/sedi/${sedeId}/analisi`, admin, {
    nome: `Tampone ${marca}`,
    matrice: 'superficie',
    oggetto: `Banco ${marca}`,
    pericoloId: pericolo.id,
    parametri: [{ nome: `Parametro ${marca}` }],
  });
  expect(voce.statusCode).toBe(201);
  const v = voce.json<{ id: string; parametri: { id: string }[] }>();
  await chiama('POST', `${t}/sedi/${sedeId}/analisi/${v.id}/esiti`, admin, {
    campionatoIl: '2026-01-10',
    laboratorio: `Lab ${marca}`,
    risultati: [{ parametroId: v.parametri[0]?.id, esito: 'soddisfacente' }],
  });
  // F-221 (corsia A): strumento di misura della sede.
  await chiama('POST', `${t}/sedi/${sedeId}/strumenti`, admin, {
    nome: `Sonda ${marca}`,
    tipo: 'sonda',
  });
  // F-231 (corsia A): procedura operativa della sede.
  await chiama('POST', `${t}/procedure`, admin, {
    modelloCodice: 'igiene-personale',
    titolo: `Procedura ${marca}`,
    sedeId,
  });
  // F-246 (corsia A): preparazione della sede (lotto interno), per la ricerca globale.
  const [m] = await appTest.admin<{ id: string }[]>`select utente_id as id from membership
    where tenant_id = ${t.slice(3)} and ruolo = 'admin' limit 1`;
  await appTest.admin`insert into preparazione
    (tenant_id, sede_id, nome, lotto_interno, preparata_il, creato_da)
    values (${t.slice(3)}, ${sedeId}, ${`Sugo ${marca}`}, ${`P-${marca}`}, now(), ${m?.id ?? ''})`;
  // F-210 (corsia A): bozza del manuale di autocontrollo della sede.
  const manuale = await chiama('PUT', `${t}/sedi/${sedeId}/manuale-autocontrollo`, admin, {
    tipologia: 'bar',
    capitoli: { prodotti: `Prodotti ${marca}` },
  });
  expect(manuale.statusCode).toBe(200);
  // F-204 (corsia A): lotto di produzione della sede con codice marcato (ricetta aziendale).
  const ricetta = (
    await chiama('POST', `${t}/ricette`, admin, { nome: `Prodotto ${randomUUID()}` })
  ).json<{ id: string }>();
  const lottoProduzione = await chiama('POST', `${t}/sedi/${sedeId}/lotti-produzione`, admin, {
    ricettaId: ricetta.id,
    prodottoIl: '2026-12-12',
    quantita: 10,
    unita: 'kg',
    codice: marca,
    linea: `Linea ${marca}`,
  });
  expect(lottoProduzione.statusCode).toBe(201);
  // F-226 (corsia A): planimetria del locale con una nota marcata.
  const pianta = await chiama(
    'PUT',
    `${t}/sedi/${sedeId}/locali/${locale.json<{ id: string }>().id}/planimetria`,
    admin,
    {
      fileId: null,
      proporzione: 0.7,
      marcatori: [{ id: 'n', tipo: 'nota', riferimentoId: null, etichetta: marca, x: 0, y: 0 }],
      flussi: [],
      note: `Nota ${marca}`,
    },
  );
  expect(pianta.statusCode).toBe(200);
  // F-205 (corsia A): spedizione della sede con documento marcato (il cliente è aziendale,
  // quindi senza marca).
  const cliente = (
    await chiama('POST', `${t}/clienti-spedizioni`, admin, {
      ragioneSociale: `Cliente ${randomUUID()}`,
    })
  ).json<{ id: string }>();
  const spedizione = await chiama('POST', `${t}/sedi/${sedeId}/spedizioni`, admin, {
    clienteId: cliente.id,
    speditaIl: '2026-12-13',
    documento: `DDT ${marca}`,
    righe: [{ lottoProduzioneId: lottoProduzione.json<{ id: string }>().id, quantita: 1 }],
  });
  expect(spedizione.statusCode).toBe(201);
  // F-206 (corsia A): lotto marcato bloccato dal richiamo (compare nell'albero e nella ricerca).
  const blocco = await chiama('POST', `${t}/sedi/${sedeId}/tracciabilita/blocco`, admin, {
    lotti: [{ lottoProduzioneId: lottoProduzione.json<{ id: string }>().id }],
    motivo: `Richiamo ${marca}`,
  });
  expect(blocco.json()).toEqual({ modificati: 1 });
  // F-233 (corsia A): evidenza, comunicazione e segnalazione della cultura della sicurezza.
  const cultura = `${t}/sedi/${sedeId}/cultura`;
  const evidenza = await chiama('POST', `${cultura}/evidenze`, admin, {
    data: dataLocale(new Date()),
    componente: 'comunicazione',
    tipo: `Riunione ${marca}`,
    descrizione: `Evidenza ${marca}`,
  });
  expect(evidenza.statusCode).toBe(201);
  await chiama('POST', `${cultura}/comunicazioni`, admin, {
    titolo: `Comunicazione ${marca}`,
    testo: marca,
  });
  await chiama('POST', `${cultura}/segnalazioni`, admin, { testo: `Segnalazione ${marca}` });
}

beforeAll(async () => {
  A = await azienda();
  B = await azienda();
  await semina(A.t, A.s2, A.amministratore, MARCA_S2);
  await semina(B.t, B.s1, B.amministratore, MARCA_B);
  limitato = await A.membro('responsabile_haccp', [A.s1]);
  await app.ready();
}, 60_000);

/** Percorso concreto: tenant e sede dati, gli altri parametri con id casuali. */
function percorso(url: string, tenantId: string, sedeId: string) {
  return url
    .replace(':tenantId', tenantId)
    .replace(':sedeId', sedeId)
    .replace(/:[A-Za-z]+/g, () => randomUUID());
}

const inietta = (method: string, url: string, u: Utente) =>
  app.inject({
    method: method as 'GET',
    url,
    headers: { cookie: u.cookie, ...(method === 'GET' ? {} : CSRF) },
    ...(method === 'GET' ? {} : { payload: {} }),
  });

describe('isolamento tra aziende e sedi su tutte le rotte', () => {
  it('ci sono abbastanza rotte aziendali da provare', () => {
    expect(rotte.length).toBeGreaterThan(150);
  });

  it('utente di un’altra azienda: 404 su ogni rotta e metodo', async () => {
    for (const r of rotte) {
      const res = await inietta(r.method, percorso(r.url, A.tenantId, A.s1), B.amministratore);
      expect(res.statusCode, `${r.method} ${r.url}`).toBe(404);
      expect(codiceErrore(res), `${r.method} ${r.url}`).toBe('NON_TROVATO');
    }
  });

  it('sede fuori ambito: mai una risposta riuscita, su ogni rotta con la sede', async () => {
    const conSede = rotte.filter((r) => r.url.includes(':sedeId'));
    expect(conSede.length).toBeGreaterThan(40);
    let negate = 0;
    for (const r of conSede) {
      const res = await inietta(r.method, percorso(r.url, A.tenantId, A.s2), limitato);
      // Con corpo vuoto o senza la query obbligatoria ci si ferma prima alla validazione (400):
      // conta che non riescano mai; il resto deve essere negato dall'ambito.
      expect(res.statusCode, `${r.method} ${r.url}`).toBeGreaterThanOrEqual(400);
      if (res.statusCode === 400) expect(codiceErrore(res), r.url).toBe('VALIDAZIONE');
      else expect([403, 404], `${r.method} ${r.url}`).toContain(res.statusCode);
      if (res.statusCode === 403 || res.statusCode === 404) negate++;
    }
    expect(negate).toBeGreaterThan(30);
  });

  it('nessuna lettura riuscita contiene dati di un’altra sede o di un’altra azienda', async () => {
    let riuscite = 0;
    for (const r of rotte.filter((x) => x.method === 'GET')) {
      for (const [u, sedeId] of [
        [limitato, A.s1],
        [A.amministratore, A.s1],
      ] as const) {
        const res = await inietta('GET', percorso(r.url, A.tenantId, sedeId), u);
        if (res.statusCode >= 300) continue;
        riuscite++;
        expect(res.body, `${r.url}`).not.toContain(MARCA_B);
        if (u === limitato) expect(res.body, `${r.url}`).not.toContain(MARCA_S2);
      }
    }
    expect(riuscite).toBeGreaterThan(50);
    // Controprova: i dati marcati esistono e chi ha l'ambito li vede.
    const nc = await chiama('GET', `${A.t}/sedi/${A.s2}/nc`, A.amministratore);
    expect(nc.body).toContain(MARCA_S2);
  });

  it('F-246: la ricerca globale non trova dati di un’altra sede o di un’altra azienda', async () => {
    const cerca = (u: Utente, q: string) =>
      inietta('GET', `/api/v1/t/${A.tenantId}/ricerca?q=${encodeURIComponent(q)}`, u);
    for (const u of [limitato, A.amministratore]) {
      const res = await cerca(u, MARCA_B);
      expect(res.statusCode).toBe(200);
      expect(res.json<{ risultati: unknown[] }>().risultati).toEqual([]);
    }
    expect((await cerca(limitato, MARCA_S2)).body).not.toContain(`P-${MARCA_S2}`);
    // Controprova: chi ha l'ambito trova la preparazione di S2.
    expect((await cerca(A.amministratore, MARCA_S2)).body).toContain(`P-${MARCA_S2}`);
    expect((await cerca(B.amministratore, MARCA_S2)).statusCode).toBe(404);
  });
});
