/**
 * F-353: rotte di stato, piano ed eccezioni (docs/12-crm.md §4 e §5). Il servizio usa sei
 * connessioni vere, come in produzione: servono per le richieste insieme e per i cambi durante un
 * calcolo dei riepiloghi.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { crm } from '@haccp/db';
import { CONFIG_PIANI } from '@haccp/shared';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { OpzioniApp } from '../app.js';
import { cifra } from '../cripto.js';
import {
  connessioneCome,
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  urlAdminDbProva,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { CAUSALI } from '../registro/voci.js';
import { nuovoSegreto } from '../totp.js';
import { calcolaRiepiloghi } from '../utilizzo/calcolo.js';
import { pulisciNome } from './nome.js';

const MOTIVO = 'Motivo riservato di prova';
let s: ServizioProva;
let gruppo: postgres.Sql;
/** Superutente a parte, per tenere ferma una riga mentre il resto lavora. */
let fermo: postgres.Sql;
let op: OperatoreProva;
let cookie: string;
let id: string;
let nome: string;
const log: string[] = [];

beforeAll(async () => {
  const preparazione = await creaServizioProva();
  const credenziale = randomBytes(24).toString('hex');
  await preparazione.admin.unsafe(`alter role crm_app with login password '${credenziale}'`);
  await preparazione.chiudi();
  const u = new URL(urlAdminDbProva());
  u.username = 'crm_app';
  u.password = credenziale;
  gruppo = crm.creaConnessioneCrm(u.toString(), { max: 6 });
  const app: Partial<OpzioniApp> = {
    sql: gruppo,
    fastify: { logger: { level: 'trace', stream: { write: (r: string) => void log.push(r) } } },
  };
  s = await creaServizioProva({ app });
  fermo = postgres(urlAdminDbProva(), { max: 1, onnotice: () => undefined });
  await s.admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
});
afterAll(async () => {
  await s.admin`truncate crm.calcolo, crm.utilizzo_giornaliero, crm.riepilogo_azienda`;
  await s.app.avvisi.finiti();
  await s.app.close();
  await Promise.all([gruppo.end({ timeout: 5 }), fermo.end({ timeout: 5 })]);
  await s.admin.unsafe('alter role crm_app with nologin password null');
  await s.chiudi();
});

async function nuovaAzienda(
  o: { nome?: string; stato?: string; piano?: string; flag?: Record<string, unknown> } = {},
) {
  const nuova = randomUUID();
  const suo = o.nome ?? `Cambio ${nuova.slice(0, 13)}`;
  await s.admin`insert into tenant (id, ragione_sociale, stato, piano, feature_flags, creato_il)
    values (${nuova}, ${suo}, ${o.stato ?? 'attivo'}, ${o.piano ?? 'base'},
      ${JSON.stringify(o.flag ?? {})}::text::jsonb, now() - interval '100 days')`;
  return { id: nuova, nome: suo };
}
const calcola = async () => {
  const e = await calcolaRiepiloghi(gruppo, 'servizio');
  if (e.esito !== 'ok') throw e.esito === 'errore' ? e.causa : new Error(e.esito);
};
/** Ogni prova parte da un operatore, una sessione e un'azienda nuovi, con l'elenco calcolato. */
beforeEach(async () => {
  op = await creaOperatoreAttivato(s);
  cookie = await entra(s, op);
  ({ id, nome } = await nuovaAzienda());
  await calcola();
});

type Corpo = Record<string, unknown>;
const conferma = (): Corpo => ({ motivo: MOTIVO, confermaNome: nome, codice: op.codice() });
const chiedi = (rotta: string, corpo: Corpo, di = id, con = cookie) =>
  s.chiedi('POST', `/api/aziende/${di}/${rotta}`, { cookie: con, corpo });
const sospendi = (altro: Corpo = {}, di = id, con = cookie) =>
  chiedi(
    'stato',
    {
      statoAttuale: 'attivo',
      nuovoStato: 'sospeso',
      causale: 'sospensione',
      ...conferma(),
      ...altro,
    },
    di,
    con,
  );
const codiceDi = (r: { json: <T>() => T }) =>
  r.json<{ errore: { codice: string } }>().errore.codice;
const errore = (r: { statusCode: number; json: <T>() => T }) => [r.statusCode, codiceDi(r)];

interface InElenco {
  stato: string;
  piano: string;
  indicatore: string | null;
}
async function inElenco(filtri: Corpo = {}, cerca = nome): Promise<InElenco[]> {
  const r = await s.chiedi('POST', '/api/aziende/cerca', { cookie, corpo: { cerca, ...filtri } });
  return r
    .json<{ aziende: InElenco[] }>()
    .aziende.map((a) => ({ stato: a.stato, piano: a.piano, indicatore: a.indicatore }));
}
const inScheda = async () =>
  (await s.chiedi('GET', `/api/aziende/${id}`, { cookie })).json<{
    azienda: { stato: string; piano: string; eccezioni: Corpo; nomeConferma: string };
    riepilogo: { indicatore: string | null } | null;
  }>();
const righe = async (di = id) => {
  const cliente = await s.admin`select azione, prima, dopo, motivo, attore from audit_log
    where tenant_id = ${di} order by progressivo`;
  const nostre = await s.admin`select azione, dettagli from crm.registro
    where azienda_id = ${di} and azione like 'azienda.%_cambiat%' order by progressivo`;
  return { cliente: [...cliente], nostre: [...nostre] };
};
const riga = async (di = id) => {
  const [r] = await s.admin`select t.stato, t.piano, t.feature_flags as flag, r.stato as in_elenco,
      r.piano as piano_in_elenco, r.eccezioni
    from tenant t left join crm.riepilogo_azienda r on r.azienda_id = t.id where t.id = ${di}`;
  return r;
};
const fallite = async () => {
  const [r] = await s.admin<{ n: number; chiusa: boolean }[]>`
    select conferme_fallite as n, chiusa_il is not null as chiusa from crm.sessione
    where operatore_id = ${op.id} order by creato_il desc limit 1`;
  return r;
};
const inAttesa = (testo: string) =>
  expect
    .poll(
      async () =>
        (
          await s.admin`select 1 from pg_stat_activity where datname = current_database()
            and wait_event_type = 'Lock' and query like ${`%${testo}%`}`
        ).length,
    )
    .toBeGreaterThan(0);

describe('cambi riusciti', () => {
  it('stato: scheda ed elenco dicono subito lo stesso, una riga in ciascun registro', async () => {
    expect((await inElenco())[0]).toMatchObject({ stato: 'attivo', indicatore: 'a_rischio' });
    const r = await sospendi();
    expect([r.statusCode, r.json()]).toEqual([200, { prima: 'attivo', dopo: 'sospeso' }]);
    expect(await inElenco()).toEqual([{ stato: 'sospeso', piano: 'base', indicatore: null }]);
    expect(await inElenco({ stato: 'sospeso' })).toHaveLength(1);
    expect(await inElenco({ stato: 'attivo' })).toHaveLength(0);
    expect(await inScheda()).toMatchObject({
      azienda: { stato: 'sospeso' },
      riepilogo: { indicatore: null },
    });
    const { cliente, nostre } = await righe();
    expect(cliente).toEqual([
      {
        azione: 'cambia_stato',
        prima: { stato: 'attivo' },
        dopo: { stato: 'sospeso' },
        motivo: "Sospensione dell'account",
        attore: 'piattaforma',
      },
    ]);
    expect(nostre).toMatchObject([
      { azione: 'azienda.stato_cambiato', dettagli: { causale: 'sospensione', motivo: MOTIVO } },
    ]);
    // Riattivata: l'indicatore torna, uguale a quello che dà il calcolo.
    s.orologio.prossimoCodice();
    const di = await chiedi('stato', {
      statoAttuale: 'sospeso',
      nuovoStato: 'attivo',
      causale: 'riattivazione',
      ...conferma(),
    });
    expect(di.statusCode).toBe(200);
    const subito = await inElenco();
    await calcola();
    expect(await inElenco()).toEqual(subito);
    expect(subito[0]).toMatchObject({ stato: 'attivo', indicatore: 'a_rischio' });
  });

  it('piano', async () => {
    const corpo = { pianoAttuale: 'base', piano: 'pro', causale: 'cambio_piano' };
    const r = await chiedi('piano', { ...corpo, ...conferma() });
    expect([r.statusCode, r.json()]).toEqual([200, { prima: 'base', dopo: 'pro' }]);
    expect(await inElenco({ piano: 'pro' })).toHaveLength(1);
    expect((await inScheda()).azienda.piano).toBe('pro');
    expect((await righe()).nostre).toMatchObject([{ azione: 'azienda.piano_cambiato' }]);
  });

  it('eccezioni: la chiave che il CRM non conosce resta e non si vede mai', async () => {
    ({ id, nome } = await nuovaAzienda({ flag: { sso: true, interna: 'segreta' } }));
    await calcola();
    const r = await chiedi('eccezioni', {
      eccezioniAttuali: { sso: true },
      modifiche: { sso: null, white_label: true, audit_interni: false },
      causale: 'cambio_funzioni',
      ...conferma(),
    });
    expect([r.statusCode, r.json()]).toEqual([
      200,
      { prima: { sso: true }, dopo: { white_label: true, audit_interni: false } },
    ]);
    expect(await riga()).toMatchObject({
      flag: { interna: 'segreta', white_label: true, audit_interni: false },
      eccezioni: 2,
    });
    expect((await inScheda()).azienda.eccezioni).toEqual({
      white_label: true,
      audit_interni: false,
    });
    const { cliente, nostre } = await righe();
    expect(cliente).toHaveLength(1);
    expect(nostre).toMatchObject([{ azione: 'azienda.eccezioni_cambiate' }]);
    expect(JSON.stringify([cliente, nostre])).not.toMatch(/interna"|segreta/);
  });

  it('nata dopo l’ultimo calcolo: il cambio riesce, l’elenco la avrà dal prossimo', async () => {
    const nuova = await nuovaAzienda();
    expect((await sospendi({ confermaNome: nuova.nome }, nuova.id)).statusCode).toBe(200);
    expect(await riga(nuova.id)).toMatchObject({ stato: 'sospeso', in_elenco: null });
  });

  it('opzioni: passaggi del database, causali tutte note, che cosa prevede ogni piano', async () => {
    const o = (await s.chiedi('GET', '/api/opzioni', { cookie })).json<{
      passaggi: crm.PassaggioCrm[];
      configPiani: Record<
        string,
        { funzioni: string[]; sedi: number | null; storageGb: number | null }
      >;
    }>();
    expect(o.passaggi).toContainEqual({
      azione: 'cambia_stato',
      da: 'attivo',
      a: 'sospeso',
      causale: 'sospensione',
      testo: "Sospensione dell'account",
    });
    expect([...new Set(o.passaggi.map((p) => p.causale))].sort()).toEqual([...CAUSALI].sort());
    expect(o.configPiani.base).toEqual({ funzioni: [], sedi: 1, storageGb: 5 });
    expect(o.configPiani.enterprise).toEqual({
      funzioni: [...CONFIG_PIANI.enterprise.funzioni],
      sedi: null,
      storageGb: null,
    });
  });
});

describe('cambi rifiutati: non cambia niente', () => {
  const intatta = async (prima: unknown) => {
    expect(await riga()).toEqual(prima);
    expect(await righe()).toEqual({ cliente: [], nostre: [] });
  };

  it('dati non validi', async () => {
    const prima = await riga();
    const eccezioni = { eccezioniAttuali: {}, causale: 'cambio_funzioni', ...conferma() };
    const casi: [string, Corpo][] = [
      ['stato', { statoAttuale: 'attivo', causale: 'sospensione', ...conferma() }],
      ['stato', { statoAttuale: 'attivo', nuovoStato: 'chiuso', causale: 'x', ...conferma() }],
      ['piano', { pianoAttuale: 'base', piano: 'oro', causale: 'cambio_piano', ...conferma() }],
      ['eccezioni', { ...eccezioni, modifiche: {} }],
      ['eccezioni', { ...eccezioni, modifiche: { inventata: true } }],
      ['eccezioni', { ...eccezioni, modifiche: { sso: 'si' } }],
      ['eccezioni', { ...eccezioni, modifiche: { sso: true }, eccezioni: {} }],
    ];
    for (const [rotta, corpo] of casi) {
      expect(errore(await chiedi(rotta, corpo)), JSON.stringify(corpo)).toEqual([
        400,
        'VALIDAZIONE',
      ]);
    }
    for (const altro of [
      { motivo: 'corto' },
      { motivo: `   ${'x'.repeat(9)}   ` },
      { motivo: 'x'.repeat(501) },
      { motivo: 'prima riga\nseconda riga' },
      { motivo: 'gira il testo \u202e davvero' },
      { motivo: '\u200b'.repeat(10) },
      { motivo: `corto${'\u2060'.repeat(20)}` },
      { motivo: `a${' '.repeat(20)}b` },
      { codice: undefined },
      { codice: op.codiciRecupero[0] },
      { codice: undefined, codiceRecupero: op.codiciRecupero[0] },
      { confermaNome: undefined },
      { operatoreId: op.id },
    ]) {
      expect(errore(await sospendi(altro)), JSON.stringify(altro)).toEqual([400, 'VALIDAZIONE']);
    }
    await intatta(prima);
    expect(await fallite()).toEqual({ n: 0, chiusa: false });
  });

  it('passaggio, causale, nome, valore vecchio, azienda: il codice resta buono e nessun tentativo si conta', async () => {
    const prima = await riga();
    const codice = op.codice();
    const piano = { pianoAttuale: 'base', causale: 'cambio_piano', ...conferma() };
    const casi: [Promise<{ statusCode: number; json: <T>() => T }>, number, string][] = [
      [sospendi({ nuovoStato: 'prova' }), 400, 'CAMBIO_NON_AMMESSO'],
      [sospendi({ causale: 'disdetta' }), 400, 'CAMBIO_NON_AMMESSO'],
      [chiedi('piano', { ...piano, piano: 'base' }), 400, 'CAMBIO_NON_AMMESSO'],
      [chiedi('piano', { ...piano, piano: 'pro', causale: 'disdetta' }), 400, 'CAMBIO_NON_AMMESSO'],
      [
        chiedi('eccezioni', {
          eccezioniAttuali: {},
          modifiche: { sso: null },
          causale: 'cambio_funzioni',
          ...conferma(),
        }),
        400,
        'CAMBIO_NON_AMMESSO',
      ],
      [sospendi({ confermaNome: nome.toUpperCase() }), 400, 'NOME_DIVERSO'],
      [sospendi({ confermaNome: `${nome}.` }), 400, 'NOME_DIVERSO'],
      [sospendi({ statoAttuale: 'prova', causale: 'sospensione' }), 409, 'CAMBIATO_NEL_FRATTEMPO'],
      [
        chiedi('piano', { ...piano, pianoAttuale: 'pro', piano: 'base' }),
        409,
        'CAMBIATO_NEL_FRATTEMPO',
      ],
      [
        chiedi('eccezioni', {
          eccezioniAttuali: { sso: true },
          modifiche: { sso: false },
          causale: 'cambio_funzioni',
          ...conferma(),
        }),
        409,
        'CAMBIATO_NEL_FRATTEMPO',
      ],
      [sospendi({}, randomUUID()), 404, 'NON_TROVATO'],
    ];
    for (const [r, stato, atteso] of casi) expect(errore(await r)).toEqual([stato, atteso]);
    await intatta(prima);
    expect(await fallite()).toEqual({ n: 0, chiusa: false });
    // Lo stesso codice di tutti i tentativi sopra vale ancora, una volta sola.
    expect(op.codice()).toBe(codice);
    expect((await sospendi({ codice })).statusCode).toBe(200);
    const altra = await nuovaAzienda();
    expect(errore(await sospendi({ codice, confermaNome: altra.nome }, altra.id))).toEqual([
      403,
      'CONFERMA_ERRATA',
    ]);
  });

  it('cinque codici sbagliati: la sessione si chiude', async () => {
    const prima = await riga();
    const sbagliato = op.codice() === '000000' ? '000001' : '000000';
    for (let i = 1; i <= 5; i++) {
      expect(errore(await sospendi({ codice: sbagliato }))).toEqual([403, 'CONFERMA_ERRATA']);
      expect(await fallite()).toEqual({ n: i, chiusa: i === 5 });
    }
    expect(errore(await sospendi())).toEqual([401, 'NON_AUTENTICATO']);
    await intatta(prima);
    const segnate = await s.admin`select dettagli from crm.registro
      where operatore_id = ${op.id} and azienda_id = ${id} and azione = 'profilo.conferma_errata' order by progressivo`;
    expect(segnate).toHaveLength(5);
    expect(segnate[0]?.dettagli).toEqual({ azione: 'cambia_stato', sessioneChiusa: false });
  });

  it('azienda occupata: 503 in pochi secondi, poi lo stesso codice vale ancora', async () => {
    const prima = await riga();
    const codice = op.codice();
    await fermo.begin(async (tx) => {
      await tx`select 1 from tenant where id = ${id} for update`;
      const inizio = performance.now();
      const r = await sospendi({ codice });
      expect(errore(r)).toEqual([503, 'OCCUPATO']);
      expect(performance.now() - inizio).toBeLessThan(5_000);
    });
    await intatta(prima);
    expect(await fallite()).toEqual({ n: 0, chiusa: false });
    expect((await sospendi({ codice })).statusCode).toBe(200);
  });

  it('il motivo non finisce nei log', () => {
    expect(log.join('')).toContain('request completed');
    expect(log.join('')).not.toContain(MOTIVO);
  });
});

describe('nome di conferma', () => {
  it.each([
    ['carattere invisibile in mezzo', 'Pizze\u200bria Finta', 'Pizzeria Finta'],
    [
      'segno di direzione e trattino invisibile',
      '\u202ePizze\u00adria\u2069 Finta',
      'Pizzeria Finta',
    ],
    ['riempitivo coreano', 'Pizzeria\u3164 Finta', 'Pizzeria Finta'],
    ['spazi doppi, spazio duro, a capo', ' Pizzeria\u00a0 \nFinta ', 'Pizzeria Finta'],
    ['accento scritto in due pezzi', 'Caffe\u0300 Finto', 'Caff\u00e8 Finto'],
  ])('%s: si conferma scrivendolo normale', async (_caso, vero, scritto) => {
    const a = await nuovaAzienda({ nome: vero });
    id = a.id;
    expect((await inScheda()).azienda.nomeConferma).toBe(scritto);
    expect((await sospendi({ confermaNome: scritto }, a.id)).statusCode).toBe(200);
  });

  it('senza lettere né cifre: le prime 8 dell’identificativo', async () => {
    const a = await nuovaAzienda({ nome: '\u200b\u2060 -' });
    expect(errore(await sospendi({ confermaNome: '-' }, a.id))).toEqual([400, 'NOME_DIVERSO']);
    expect((await sospendi({ confermaNome: a.id.slice(0, 8) }, a.id)).statusCode).toBe(200);
  });

  it('maiuscole e punteggiatura contano; pulire due volte non cambia niente', () => {
    expect(pulisciNome('Bar «Da Ugo» S.r.l.')).toBe('Bar «Da Ugo» S.r.l.');
    const strano = 'e\u200b\u0301  x';
    expect(pulisciNome(pulisciNome(strano))).toBe(pulisciNome(strano));
  });
});

describe('insieme', () => {
  it('il secondo fattore cambia mentre la conferma è in fila: non vale (L-26)', async () => {
    const prima = await riga();
    const segreto = cifra(s.config.chiaveSegreti, nuovoSegreto(), op.id);
    let cambio: ReturnType<typeof sospendi> | undefined;
    await fermo.begin(async (tx) => {
      await tx`update crm.operatore set totp_segreto = ${segreto} where id = ${op.id}`;
      cambio = sospendi();
      await inAttesa('from crm.operatore where id');
    });
    expect((await cambio)?.statusCode).toBe(401);
    expect(await riga()).toEqual(prima);
    expect(await righe()).toEqual({ cliente: [], nostre: [] });
    expect(await fallite()).toEqual({ n: 0, chiusa: false });
  });

  it('due operatori sulla stessa azienda, e doppio invio: uno passa', async () => {
    const altro = await creaOperatoreAttivato(s);
    const suo = await entra(s, altro);
    for (let giro = 0; giro < 3; giro++) {
      s.orologio.prossimoCodice();
      const a = await nuovaAzienda();
      await calcola();
      const r = await Promise.all([
        sospendi({ confermaNome: a.nome }, a.id),
        sospendi({ confermaNome: a.nome, codice: altro.codice() }, a.id, suo),
        sospendi({ confermaNome: a.nome }, a.id),
      ]);
      // Il doppio invio trova lo stato già cambiato, oppure il codice già usato.
      const stati = r.map((x) => x.statusCode);
      expect(stati.filter((x) => x === 200)).toHaveLength(1);
      expect(stati.filter((x) => x !== 200).every((x) => x === 409 || x === 403)).toBe(true);
      const { cliente, nostre } = await righe(a.id);
      expect([cliente.length, nostre.length]).toEqual([1, 1]);
      expect(await riga(a.id)).toMatchObject({ stato: 'sospeso', in_elenco: 'sospeso' });
    }
  });

  it('il cliente salva intanto i dati dell’azienda: riescono tutti e due', async () => {
    const programma = await connessioneCome('app_user');
    try {
      let cambio: ReturnType<typeof sospendi> | undefined;
      await programma.begin(async (tx) => {
        await tx`select set_config('app.tenant_id', ${id}, true),
          set_config('app.user_id', '00000000-0000-0000-0000-000000000000', true),
          set_config('app.sedi', '*', true)`;
        await tx`update tenant set tipologia_attivita = 'bar' where id = ${id}`;
        cambio = sospendi();
        await inAttesa('crm_azioni.cambia_stato');
        await tx`insert into audit_log (tenant_id, attore, azione, entita_tipo, progressivo, hash)
          values (${id}, 'sistema', 'modifica', 'azienda', 0, '')`;
      });
      expect((await cambio)?.statusCode).toBe(200);
      const [t] =
        await s.admin`select stato, tipologia_attivita as tipo from tenant where id = ${id}`;
      expect(t).toEqual({ stato: 'sospeso', tipo: 'bar' });
    } finally {
      await programma.end({ timeout: 5 });
    }
  });
});

describe('cambio durante un calcolo dei riepiloghi', () => {
  const CHIAVE = 353_353;
  let vicina: string;
  /** Il calcolo si ferma dopo aver letto tutto, un attimo prima di scrivere la prima riga. */
  beforeAll(async () => {
    await s.admin.unsafe(`create function public.prova_ferma_calcolo() returns trigger
      language plpgsql as $$ begin perform pg_advisory_xact_lock_shared(${String(CHIAVE)});
      return new; end $$`);
    await s.admin.unsafe(`create trigger aaa_prova before insert on crm.riepilogo_azienda
      for each row execute function public.prova_ferma_calcolo()`);
  });
  afterAll(async () => {
    await s.admin.unsafe('drop trigger aaa_prova on crm.riepilogo_azienda');
    await s.admin.unsafe('drop function public.prova_ferma_calcolo()');
  });
  beforeEach(async () => {
    vicina = (await nuovaAzienda({ stato: 'prova' })).id;
    await calcola();
    // Cambiata fuori dal CRM: solo il calcolo la aggiorna, e deve farlo anche in questi casi.
    await s.admin`update tenant set stato = 'attivo' where id = ${vicina}`;
  });
  const controlla = async () => {
    expect(await riga()).toMatchObject({ stato: 'sospeso', in_elenco: 'sospeso' });
    expect(await riga(vicina)).toMatchObject({ stato: 'attivo', in_elenco: 'attivo' });
    // Quello dopo la riprende, e la riga torna a seguire il calcolo.
    await s.admin`update tenant set piano = 'pro' where id = ${id}`;
    await calcola();
    expect(await riga()).toMatchObject({ in_elenco: 'sospeso', piano_in_elenco: 'pro' });
  };

  it('partito dopo la lettura del calcolo: non aspetta e non torna indietro', async () => {
    let calcolo: Promise<void> = Promise.resolve();
    await fermo.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${CHIAVE})`;
      calcolo = calcola();
      await inAttesa('insert into crm.riepilogo_azienda');
      expect((await sospendi()).statusCode).toBe(200);
    });
    await calcolo;
    await controlla();
  });

  it('azienda ancora senza riga: si riprova a calcolo finito, con lo stesso codice (L-25)', async () => {
    const nuova = await nuovaAzienda();
    const corpo = { confermaNome: nuova.nome, codice: op.codice() };
    let calcolo: Promise<void> = Promise.resolve();
    await fermo.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(${CHIAVE})`;
      calcolo = calcola();
      await inAttesa('insert into crm.riepilogo_azienda');
      const r = await sospendi(corpo, nuova.id);
      expect([...errore(r), r.headers['retry-after']]).toEqual([503, 'OCCUPATO', '2']);
    });
    await calcolo;
    expect(await riga(nuova.id)).toMatchObject({ stato: 'attivo', in_elenco: 'attivo' });
    expect(await righe(nuova.id)).toEqual({ cliente: [], nostre: [] });
    expect(await fallite()).toEqual({ n: 0, chiusa: false });
    expect((await sospendi(corpo, nuova.id)).statusCode).toBe(200);
    expect(await riga(nuova.id)).toMatchObject({ stato: 'sospeso', in_elenco: 'sospeso' });
  });

  it('partito prima e confermato dopo la lettura: non torna indietro', async () => {
    const azienda = postgres(urlAdminDbProva(), { max: 1, onnotice: () => undefined });
    let calcolo: Promise<void> = Promise.resolve();
    try {
      await fermo.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(${CHIAVE})`;
        let cambio: ReturnType<typeof sospendi> | undefined;
        await azienda.begin(async (altra) => {
          await altra`select 1 from tenant where id = ${id} for update`;
          cambio = sospendi();
          // Ha già scritto l'elenco, non confermato, e aspetta la riga dell'azienda.
          await inAttesa('crm_azioni.cambia_stato');
          calcolo = calcola();
          await inAttesa('insert into crm.riepilogo_azienda');
        });
        expect((await cambio)?.statusCode).toBe(200);
      });
      await calcolo;
    } finally {
      await azienda.end({ timeout: 5 });
    }
    await controlla();
  });

  it('mentre il calcolo ha già scritto e aspetta il registro: nessuno scontro', async () => {
    let calcolo: Promise<void> = Promise.resolve();
    let cambio: ReturnType<typeof sospendi> | undefined;
    await fermo.begin(async (tx) => {
      await tx`select 1 from crm.registro_testa for update`;
      calcolo = calcola();
      await inAttesa('crm.registro');
      cambio = sospendi();
      await inAttesa('from crm.riepilogo_azienda where azienda_id');
    });
    await calcolo;
    expect((await cambio)?.statusCode).toBe(200);
    await controlla();
  });
});
