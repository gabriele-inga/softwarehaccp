/**
 * crm-sicurezza, cancello della fase 2: log del servizio e registro del CRM
 * (docs/security/threat-crm.md, S-32 e parte I).
 *
 * S-32 i log non contengono cookie, corpi, password, codici, collegamenti, la parte dopo `?`
 * S-56 ogni rotta protetta, elencata in automatico, lascia la sua riga; letture raggruppate solo
 *      per sessione, rotta e parametri; modifiche e accessi mai; attore non falsificabile
 * S-57 se il registro non si scrive l'azione fallisce senza effetti
 * S-60 il registro non contiene segreti; un'email inesistente vi entra solo come impronta
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sblocca } from './comandi/operazioni.js';
import { opzioniLog } from './log.js';
import {
  connessioneCome,
  cookieDa,
  creaOperatoreAttivato,
  creaOperatoreDaComando,
  creaServizioProva,
  emailProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';
import { ROTTE_PUBBLICHE } from './rotte-pubbliche.js';
import { COOKIE_SESSIONE } from './sessioni.js';
import { codiceIn } from './totp.js';

let s: ServizioProva;
const righeLog: string[] = [];
/** Tutto ciò che è segreto e passa dal servizio durante le prove di questo file. */
const segreti = new Set<string>();

beforeAll(async () => {
  s = await creaServizioProva({
    env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
    app: { fastify: opzioniLog('trace', { write: (r: string) => righeLog.push(r) }) },
  });
});
afterAll(async () => {
  await s.chiudi();
});

const sbagliato = (giusto: string) => (giusto === '000000' ? '111111' : '000000');

async function nuovoOperatore(): Promise<OperatoreProva> {
  const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
  for (const x of [op.password, op.segreto, ...op.codiciRecupero]) segreti.add(x);
  return op;
}
async function sessione(op: OperatoreProva): Promise<string> {
  const c = await entra(s, op);
  segreti.add(c.split('=')[1] ?? '');
  return c;
}

/** Eccezioni fisse a «ogni rotta protetta scrive nel registro», con il motivo. */
const SENZA_RIGA: Record<string, string> = {
  'GET /api/sessione': 'controllo automatico della pagina (C-1): ogni minuto, non è un’azione',
  'HEAD /api/sessione': 'come GET /api/sessione',
  'GET /api/opzioni': 'solo elenchi fissi del codice, nessun dato',
  'HEAD /api/opzioni': 'come GET /api/opzioni',
};

/** Prepara (senza contare le righe) e restituisce la chiamata da misurare. */
type Ricetta = (
  op: OperatoreProva,
  cookie: string,
) => Promise<{ metodo: string; url: string; corpo?: unknown }>;

/** Come chiamare con successo ogni rotta protetta. Una rotta nuova senza ricetta fa fallire la prova. */
const RICETTE: Record<string, Ricetta> = {
  'GET /api/sessioni': () => Promise.resolve({ metodo: 'GET', url: '/api/sessioni' }),
  'HEAD /api/sessioni': () => Promise.resolve({ metodo: 'HEAD', url: '/api/sessioni' }),
  'GET /api/operatori': () => Promise.resolve({ metodo: 'GET', url: '/api/operatori' }),
  'HEAD /api/operatori': () => Promise.resolve({ metodo: 'HEAD', url: '/api/operatori' }),
  'POST /api/sessione/rinnova': () => {
    s.orologio.avanza(2 * 60_000);
    return Promise.resolve({ metodo: 'POST', url: '/api/sessione/rinnova' });
  },
  'POST /api/uscita': () => Promise.resolve({ metodo: 'POST', url: '/api/uscita' }),
  'POST /api/uscita-ovunque': () => Promise.resolve({ metodo: 'POST', url: '/api/uscita-ovunque' }),
  'DELETE /api/sessioni/:id': async (op) => {
    await sessione(op);
    const [r] = await s.admin<{ id: string }[]>`
      select id from crm.sessione where operatore_id = ${op.id} and chiusa_il is null
      order by creato_il desc limit 1`;
    return { metodo: 'DELETE', url: `/api/sessioni/${r?.id ?? ''}` };
  },
  'POST /api/profilo/password': (op) => {
    const nuova = passwordProva();
    segreti.add(nuova);
    return Promise.resolve({
      metodo: 'POST',
      url: '/api/profilo/password',
      corpo: { passwordAttuale: op.password, passwordNuova: nuova, codice: op.codice() },
    });
  },
  'POST /api/profilo/secondo-fattore/prepara': (op) =>
    Promise.resolve({
      metodo: 'POST',
      url: '/api/profilo/secondo-fattore/prepara',
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    }),
  'POST /api/profilo/secondo-fattore/conferma': async (op, cookie) => {
    const p = await s.chiedi('POST', '/api/profilo/secondo-fattore/prepara', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    const chiave = p.json<{ chiave: string }>().chiave;
    segreti.add(chiave);
    s.orologio.prossimoCodice();
    return {
      metodo: 'POST',
      url: '/api/profilo/secondo-fattore/conferma',
      corpo: { codice: codiceIn(chiave, s.orologio()) },
    };
  },
  'POST /api/profilo/codici-recupero': (op) =>
    Promise.resolve({
      metodo: 'POST',
      url: '/api/profilo/codici-recupero',
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    }),
};

describe('S-56: ogni azione nel registro', () => {
  it('ogni rotta protetta, elencata in automatico, alla prima chiamata riuscita lascia la sua riga', async () => {
    const protette = s.app.elencoRotte
      .filter((r) => r.metodo !== 'OPTIONS')
      .map((r) => `${r.metodo} ${r.percorso}`)
      .filter((k) => !ROTTE_PUBBLICHE.includes(k));
    const senzaRicetta = protette.filter((k) => !(k in RICETTE) && !(k in SENZA_RIGA));
    expect(senzaRicetta, 'rotta nuova: aggiungere la ricetta o un’eccezione motivata').toEqual([]);
    for (const k of protette) {
      const op = await nuovoOperatore();
      const cookie = await sessione(op);
      const ricetta = RICETTE[k];
      const chiamata = ricetta
        ? await ricetta(op, cookie)
        : { metodo: k.split(' ')[0] ?? 'GET', url: k.split(' ')[1] ?? '/' };
      const da = await ultimoProgressivo(s);
      const r = await s.chiedi(chiamata.metodo, chiamata.url, {
        cookie,
        corpo: chiamata.corpo ?? {},
      });
      expect(r.statusCode, k).toBeLessThan(300);
      s.orologio.prossimoCodice();
      await s.app.avvisi.finiti();
      const righe = (await registroDopo(s, da)).filter((x) => !x.azione.startsWith('avviso.'));
      if (k in SENZA_RIGA) {
        expect(righe, k).toEqual([]);
      } else {
        expect(righe.length, k).toBeGreaterThan(0);
        expect(
          righe.every((x) => x.operatore_id === op.id && x.attore === 'operatore'),
          k,
        ).toBe(true);
      }
    }
  });

  it('letture: raggruppate solo per la stessa sessione entro 5 minuti; modifiche mai', async () => {
    const op = await nuovoOperatore();
    const a = await sessione(op);
    const b = await sessione(op);
    const conta = async (fai: () => Promise<unknown>) => {
      await s.app.avvisi.finiti();
      const da = await ultimoProgressivo(s);
      await fai();
      return (await registroDopo(s, da)).filter((x) => !x.azione.startsWith('avviso.')).length;
    };
    expect(await conta(() => s.chiedi('GET', '/api/operatori', { cookie: a }))).toBe(1);
    expect(await conta(() => s.chiedi('GET', '/api/operatori', { cookie: a }))).toBe(0);
    // Un'altra sessione dello stesso operatore: una riga sua.
    expect(await conta(() => s.chiedi('GET', '/api/operatori', { cookie: b }))).toBe(1);
    // Un'altra rotta: una riga.
    expect(await conta(() => s.chiedi('GET', '/api/sessioni', { cookie: a }))).toBe(1);
    // Dopo 5 minuti di nuovo.
    s.orologio.avanza(5 * 60_000 + 1000);
    expect(await conta(() => s.chiedi('GET', '/api/operatori', { cookie: a }))).toBe(1);
    // Modifiche ripetute: sempre una riga ciascuna.
    for (let i = 0; i < 3; i++) {
      s.orologio.avanza(61_000);
      expect(await conta(() => s.chiedi('POST', '/api/sessione/rinnova', { cookie: a }))).toBe(1);
    }
  });

  it('accesso: password sbagliata senza codice, codice sbagliato, blocco, riuscito, uscita, attivazione', async () => {
    const op = await nuovoOperatore();
    const azioni = async (fai: () => Promise<unknown>) => {
      const da = await ultimoProgressivo(s);
      await fai();
      await s.app.avvisi.finiti();
      return (await registroDopo(s, da))
        .filter((x) => !x.azione.startsWith('avviso.'))
        .map((x) => `${x.azione}:${x.esito}`);
    };
    expect(await azioni(() => primoPasso(s, op.email, passwordProva()))).toEqual([
      'accesso.fallito:negato',
    ]);
    const { cookie: sfida } = await primoPasso(s, op.email, op.password);
    expect(
      await azioni(() =>
        s.chiedi('POST', '/api/accesso/codice', {
          cookie: sfida,
          corpo: { codice: sbagliato(op.codice()) },
        }),
      ),
    ).toEqual(['accesso.fallito:negato']);
    // Errori 3 e 4, poi il quinto blocca.
    await primoPasso(s, op.email, passwordProva());
    await primoPasso(s, op.email, passwordProva());
    expect(await azioni(() => primoPasso(s, op.email, passwordProva()))).toEqual([
      'accesso.fallito:negato',
      'accesso.bloccato:negato',
    ]);
    // Durante il blocco anche il tentativo respinto lascia traccia.
    expect(await azioni(() => primoPasso(s, op.email, op.password))).toEqual([
      'accesso.fallito:negato',
    ]);
    await sblocca(s.comando);
    let cookie = '';
    expect(
      await azioni(async () => {
        cookie = await sessione(op);
      }),
    ).toEqual(['accesso.riuscito:ok']);
    expect(await azioni(() => s.chiedi('POST', '/api/uscita', { cookie }))).toEqual([
      'accesso.uscita:ok',
    ]);
    // Attivazione: aperta, preparata, completata; un collegamento inventato: rifiutata.
    const creato = await creaOperatoreDaComando(s);
    segreti.add(creato.token);
    const ip = indirizzoProva();
    const pw = passwordProva();
    segreti.add(pw);
    expect(
      await azioni(() =>
        s.chiedi('POST', '/api/attivazione/verifica', { ip, corpo: { token: creato.token } }),
      ),
    ).toEqual(['attivazione.aperta:ok']);
    let chiave = '';
    expect(
      await azioni(async () => {
        const p = await s.chiedi('POST', '/api/attivazione/prepara', {
          ip,
          corpo: { token: creato.token, password: pw },
        });
        chiave = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
      }),
    ).toEqual(['attivazione.preparata:ok']);
    segreti.add(chiave);
    expect(
      await azioni(() =>
        s.chiedi('POST', '/api/attivazione/completa', {
          ip,
          corpo: { token: creato.token, codice: codiceIn(chiave, s.orologio()) },
        }),
      ),
    ).toEqual(['attivazione.completata:ok']);
    s.orologio.prossimoCodice();
    expect(
      await azioni(() =>
        s.chiedi('POST', '/api/attivazione/verifica', { ip, corpo: { token: 'E'.repeat(43) } }),
      ),
    ).toEqual(['attivazione.rifiutata:negato']);
  });

  it('chi scrive non sceglie l’attore: il servizio non scrive «comando», i comandi non scrivono «operatore»', async () => {
    const app = await connessioneCome('crm_app');
    const ops = await connessioneCome('crm_ops');
    try {
      await expect(
        app`insert into crm.registro (attore, azione) values ('comando', 'prova.falsa')`,
      ).rejects.toMatchObject({ code: '42501' });
      await expect(
        ops`insert into crm.registro (attore, azione) values ('operatore', 'prova.falsa')`,
      ).rejects.toMatchObject({ code: '42501' });
      await expect(
        ops`insert into crm.registro (attore, azione) values ('sistema', 'prova.falsa')`,
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await app.end();
      await ops.end();
    }
  });
});

describe('S-56: identificativo della richiesta', () => {
  it('nasce sul server: quello mandato dal client non entra nel registro né nella risposta (L-8)', async () => {
    const op = await nuovoOperatore();
    const scelto = `scelto-dal-client-${passwordProva().slice(-12)}`;
    const da = await ultimoProgressivo(s);
    const { risposta } = await primoPasso(s, op.email, 'password sbagliata di prova', {
      intestazioni: { 'x-request-id': scelto },
    });
    const seconda = await primoPasso(s, op.email, 'password sbagliata di prova', {
      intestazioni: { 'x-request-id': scelto },
    });
    await s.app.avvisi.finiti();
    const righe = await s.admin<{ request_id: string | null }[]>`
      select request_id from crm.registro
      where progressivo > ${da} and azione like 'accesso.%' order by progressivo`;
    const id = righe.map((r) => r.request_id);
    expect(id.length).toBeGreaterThanOrEqual(2);
    expect(id).not.toContain(scelto);
    expect(new Set(id).size).toBeGreaterThanOrEqual(2);
    expect(id).toContain(risposta.headers['x-request-id']);
    expect(id).toContain(seconda.risposta.headers['x-request-id']);
    expect(righeLog.join('\n')).not.toContain(scelto);
  });
});

describe('S-57: registro non scrivibile ⇒ azione senza effetti', () => {
  const IP_GUASTO = '203.0.113.250';
  beforeAll(async () => {
    // Solo per le prove: una riga con questo indirizzo non si può scrivere.
    await s.admin.unsafe(`
      create or replace function public.prova_sicurezza_guasto_registro() returns trigger
      language plpgsql as $$ begin
        if new.ip = '${IP_GUASTO}' then raise exception 'registro non scrivibile (prova)'; end if;
        return new;
      end $$`);
    await s.admin.unsafe(`
      create trigger zz_prova_sicurezza_guasto before insert on crm.registro
      for each row execute function public.prova_sicurezza_guasto_registro()`);
  });
  afterAll(async () => {
    await s.admin.unsafe('drop trigger if exists zz_prova_sicurezza_guasto on crm.registro');
    await s.admin.unsafe('drop function if exists public.prova_sicurezza_guasto_registro()');
  });

  it('accesso: errore, nessuna sessione, codice non consumato, nessun avviso', async () => {
    const op = await nuovoOperatore();
    const { cookie: sfida } = await primoPasso(s, op.email, op.password);
    const codice = op.codice();
    await s.app.avvisi.finiti();
    const emailPrima = s.email.length;
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      ip: IP_GUASTO,
      cookie: sfida,
      corpo: { codice },
    });
    expect(r.statusCode).toBe(500);
    expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
    await s.app.avvisi.finiti();
    expect(s.email.slice(emailPrima).filter((m) => m.oggetto.includes('accesso'))).toEqual([]);
    const [n] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.sessione where operatore_id = ${op.id}`;
    expect(n?.n).toBe(0);
    // La transazione è tornata indietro tutta: la stessa sfida e lo stesso codice valgono ancora.
    const ok = await s.chiedi('POST', '/api/accesso/codice', { cookie: sfida, corpo: { codice } });
    expect(ok.statusCode).toBe(204);
    s.orologio.prossimoCodice();
  });

  it('cambio password, uscita, attivazione: errore e nulla cambia', async () => {
    const op = await nuovoOperatore();
    const cookie = await sessione(op);
    const altra = await sessione(op);
    const [prima] = await s.admin<{ h: string }[]>`
      select password_hash as h from crm.operatore where id = ${op.id}`;
    const r = await s.chiedi('POST', '/api/profilo/password', {
      ip: IP_GUASTO,
      cookie,
      corpo: { passwordAttuale: op.password, passwordNuova: passwordProva(), codice: op.codice() },
    });
    expect(r.statusCode).toBe(500);
    const [dopo] = await s.admin<{ h: string }[]>`
      select password_hash as h from crm.operatore where id = ${op.id}`;
    expect(dopo?.h).toBe(prima?.h);
    expect((await s.chiedi('GET', '/api/sessione', { cookie: altra })).statusCode).toBe(200);

    const u = await s.chiedi('POST', '/api/uscita', { ip: IP_GUASTO, cookie });
    expect(u.statusCode).toBe(500);
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(200);

    const creato = await creaOperatoreDaComando(s);
    const p = await s.chiedi('POST', '/api/attivazione/prepara', {
      ip: IP_GUASTO,
      corpo: { token: creato.token, password: passwordProva() },
    });
    expect(p.statusCode).toBe(500);
    const [a] = await s.admin<{ t: string | null }[]>`
      select totp_segreto_provvisorio as t from crm.attivazione where operatore_id = ${creato.id}`;
    expect(a?.t).toBeNull();
  });
});

describe('S-60, S-32: niente segreti nel registro e nei log', () => {
  it('scenario completo: lo scarico del registro e i log non contengono segreti', async () => {
    const op = await nuovoOperatore();
    // Una password digitata per sbaglio nel campo email.
    const sbagliataNelCampoEmail = `Password digitata ${passwordProva()}`;
    segreti.add(sbagliataNelCampoEmail);
    await primoPasso(s, sbagliataNelCampoEmail, op.password);
    const inesistente = emailProva('mai-vista');
    await primoPasso(s, inesistente, passwordProva());
    // Corpo rotto con dentro una password, segreti nella query e nei cookie.
    const nascosta = passwordProva();
    segreti.add(nascosta);
    await s.chiedi('POST', '/api/accesso/password', {
      corpo: `{"email":"x","password":"${nascosta}"`,
    });
    const nellaQuery = `query${passwordProva().replaceAll(' ', '')}`;
    segreti.add(nellaQuery);
    const cookie = await sessione(op);
    await s.chiedi('GET', `/api/sessioni?token=${nellaQuery}`, { cookie });
    await s.chiedi('GET', `/?token=${nellaQuery}`, { cookie });
    // Accesso con codice di recupero e cambio password.
    const { cookie: sfida } = await primoPasso(s, op.email, op.password);
    await s.chiedi('POST', '/api/accesso/codice', {
      cookie: sfida,
      corpo: { codiceRecupero: op.codiciRecupero[0] },
    });
    const nuova = passwordProva();
    segreti.add(nuova);
    await s.chiedi('POST', '/api/profilo/password', {
      cookie,
      corpo: { passwordAttuale: op.password, passwordNuova: nuova, codice: op.codice() },
    });
    s.orologio.prossimoCodice();
    await s.app.avvisi.finiti();
    await sblocca(s.comando);

    const righe = await s.admin<
      { r: string }[]
    >`select row_to_json(x)::text as r from crm.registro x`;
    const scarico = righe.map((x) => x.r).join('\n');
    const log = righeLog.join('\n');
    expect(log.length).toBeGreaterThan(1000);
    for (const x of segreti) {
      expect(x.length).toBeGreaterThan(10);
      expect(scarico.includes(x), `segreto nel registro: ${x.slice(0, 6)}…`).toBe(false);
      expect(log.includes(x), `segreto nei log: ${x.slice(0, 6)}…`).toBe(false);
    }
    // L'email inesistente: solo un'impronta, mai il testo.
    expect(scarico).not.toContain(inesistente);
    expect(scarico).not.toContain(inesistente.split('@')[0] ?? '-');
    // Nei log niente cookie del CRM e niente intestazioni con segreti.
    expect(log).not.toMatch(/__Host-crm_(sessione|sfida)=/);
  });
});
