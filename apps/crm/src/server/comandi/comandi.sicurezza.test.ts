/**
 * crm-sicurezza, cancello della fase 2: comandi sul server
 * (docs/security/threat-crm.md, S-02, S-17 e parte J).
 *
 * S-02 il servizio non crea operatori né collegamenti: solo il comando, con `crm_ops`
 * S-17 una sessione chiusa dal comando smette di valere alla richiesta successiva
 * S-61 ogni comando, elencato in automatico, lascia la sua riga e avvisa; senza registro nessun
 *      effetto; azzeramenti e disattivazione chiudono le sessioni
 * S-62 nessun segreto negli argomenti; il collegamento esce una volta sola, mai altrove
 *
 * I comandi passano da `eseguiComando`, come dal terminale, con una connessione vera. Per questo
 * `crm_app` e `crm_ops` ricevono accesso e credenziale casuale solo per la durata di questo file.
 */
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import type { Messaggio } from '../avvisi.js';
import {
  connessioneCome,
  creaOperatoreAttivato,
  creaServizioProva,
  emailProva,
  entra,
  registroDopo,
  tokenDa,
  ultimoProgressivo,
  urlAdminDbProva,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { COMANDI, eseguiComando, PAROLA_DI_CONFERMA, type NomeComando } from './cli.js';

const LANCIATO_DA = 'prova-sicurezza';
/** Chi lancia con questo nome trova il registro guasto (trigger di prova). */
const REGISTRO_GUASTO = 'registro-guasto';
const COLLEGAMENTO = /https?:\/\/\S+\/attiva#[A-Za-z0-9_-]{43}/g;

let s: ServizioProva;
const credenziale = randomBytes(24).toString('hex');

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
  for (const ruolo of ['crm_app', 'crm_ops']) {
    await s.admin.unsafe(`alter role ${ruolo} with login password '${credenziale}'`);
  }
  await s.admin.unsafe(`
    create or replace function public.prova_sicurezza_guasto_comandi() returns trigger
    language plpgsql as $$ begin
      if new.dettagli->>'lanciatoDa' = '${REGISTRO_GUASTO}' then
        raise exception 'registro non scrivibile (prova)';
      end if;
      return new;
    end $$`);
  await s.admin.unsafe(`
    create trigger zz_prova_sicurezza_comandi before insert on crm.registro
    for each row execute function public.prova_sicurezza_guasto_comandi()`);
});
afterAll(async () => {
  await s.admin.unsafe('drop trigger if exists zz_prova_sicurezza_comandi on crm.registro');
  await s.admin.unsafe('drop function if exists public.prova_sicurezza_guasto_comandi()');
  for (const ruolo of ['crm_app', 'crm_ops']) {
    await s.admin.unsafe(`alter role ${ruolo} with nologin password null`);
  }
  await s.chiudi();
});
afterEach(() => {
  vi.restoreAllMocks();
});

type RuoloProva = 'crm_app' | 'crm_ops' | 'app_user' | 'postgres';

function urlCome(ruolo: RuoloProva): string {
  if (ruolo === 'app_user') return inject('dbTest').url;
  const u = new URL(urlAdminDbProva());
  if (ruolo !== 'postgres') {
    u.username = ruolo;
    u.password = credenziale;
  }
  return u.toString();
}

interface Lancio {
  codice: number;
  uscita: string;
  email: Messaggio[];
}

/** Lancia il comando come dal terminale: conferma digitata, ambiente dei comandi. */
async function lancia(
  nome: NomeComando,
  argv: string[],
  o: { da?: string; ruolo?: RuoloProva } = {},
): Promise<Lancio> {
  const righe: string[] = [];
  const email: Messaggio[] = [];
  const codice = await eseguiComando(nome, argv, {
    env: {
      CRM_OPS_DATABASE_URL: urlCome(o.ruolo ?? 'crm_ops'),
      CRM_URL_PUBBLICO: s.config.origine,
      CRM_AVVISI_EMAIL: s.config.destinatariAvvisi.join(','),
      SUDO_USER: o.da ?? LANCIATO_DA,
    },
    io: {
      scrivi: (r) => righe.push(r),
      leggiRiga: () => Promise.resolve(PAROLA_DI_CONFERMA),
    },
    postino: (m) => {
      email.push(m);
      return Promise.resolve();
    },
    adesso: s.orologio,
  });
  return { codice, uscita: righe.join('\n'), email };
}

/** Argomenti di ogni comando. Un comando nuovo senza voce qui non compila. */
const ARGOMENTI: Record<
  NomeComando,
  {
    argv: (op: OperatoreProva) => string[];
    azione: string;
    chiudeSessioni: boolean;
    /** Codice d'uscita atteso, se non è 0. */
    codice?: number;
  }
> = {
  'operatore-crea': {
    argv: () => ['--nome', 'Nuovo di prova', '--email', emailProva('nuovo')],
    azione: 'comando.operatore_creato',
    chiudeSessioni: false,
  },
  'operatore-disattiva': {
    argv: (op) => ['--email', op.email],
    azione: 'comando.operatore_disattivato',
    chiudeSessioni: true,
  },
  'password-azzera': {
    argv: (op) => ['--email', op.email],
    azione: 'comando.password_azzerata',
    chiudeSessioni: true,
  },
  'secondo-fattore-azzera': {
    argv: (op) => ['--email', op.email],
    azione: 'comando.secondo_fattore_azzerato',
    chiudeSessioni: true,
  },
  'sessioni-chiudi': {
    argv: (op) => ['--email', op.email],
    azione: 'comando.sessioni_chiuse',
    chiudeSessioni: true,
  },
  sblocca: { argv: () => [], azione: 'comando.blocchi_tolti', chiudeSessioni: false },
  accessi: { argv: () => [], azione: 'comando.accessi_consultati', chiudeSessioni: false },
  'registro-verifica': {
    argv: () => [],
    azione: 'comando.registro_verificato',
    chiudeSessioni: false,
    // Senza `CRM_ANCORE_DIR` il confronto non si fa: mai 0, uno script lo leggerebbe «a posto».
    codice: 4,
  },
};
const NOMI = Object.keys(COMANDI) as NomeComando[];
/** Comandi che cambiano qualcosa: chiedono la conferma e avvisano. */
const CHE_CAMBIANO = NOMI.filter((n) => COMANDI[n].conferma);

/** Fa posto a un operatore nuovo: il tetto di produzione (2) resta quello vero. */
async function soloInattivi(): Promise<void> {
  await s.admin`update crm.operatore set disattivato_il = now() where disattivato_il is null`;
}

/** Il servizio scrive l'esito degli avvisi dopo la risposta: si aspetta, poi si conta da qui. */
async function fineAvvisi(): Promise<number> {
  await s.app.avvisi.finiti();
  return ultimoProgressivo(s);
}

/** Fotografia di tutto ciò che un comando può cambiare. */
async function fotografia(): Promise<string> {
  const parti: string[] = [];
  for (const t of ['operatore', 'attivazione', 'sessione', 'codice_recupero', 'blocco_accesso']) {
    const r = await s.admin.unsafe<{ r: string }[]>(
      `select row_to_json(x)::text as r from crm.${t} x order by 1`,
    );
    parti.push(t, ...r.map((x) => x.r));
  }
  return parti.join('\n');
}

describe('S-02: operatori e collegamenti nascono solo dal comando', () => {
  it('la connessione del servizio non crea, non cancella e non riattiva', async () => {
    const op = await creaOperatoreAttivato(s);
    const app = await connessioneCome('crm_app');
    try {
      for (const q of [
        `insert into crm.operatore (email, nome) values ('${emailProva()}', 'Intruso')`,
        `delete from crm.operatore where id = '${op.id}'`,
        `update crm.operatore set disattivato_il = null where id = '${op.id}'`,
        `insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il)
         values ('${op.id}', 'nuova_password', repeat('a', 64), now() + interval '1 hour')`,
      ]) {
        await expect(app.unsafe(q), q).rejects.toMatchObject({ code: '42501' });
      }
    } finally {
      await app.end();
    }
  });

  it('il comando si rifiuta se non è collegato come crm_ops', async () => {
    for (const ruolo of ['crm_app', 'app_user', 'postgres'] as const) {
      // La connessione funziona: il rifiuto dipende dal ruolo.
      const sql = postgres(urlCome(ruolo), { max: 1 });
      await expect(sql`select 1`, ruolo).resolves.toHaveLength(1);
      await sql.end();
      const prima = await fotografia();
      const r = await lancia('operatore-crea', ['--nome', 'X', '--email', emailProva()], { ruolo });
      expect(r.codice, ruolo).toBe(1);
      expect(r.uscita, ruolo).not.toMatch(/attiva#|postgres:\/\//);
      expect(await fotografia(), ruolo).toBe(prima);
    }
  });
});

describe('S-17, S-61: ogni comando lascia la sua riga e i suoi effetti', () => {
  it.each(NOMI)('%s', async (nome) => {
    await soloInattivi();
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    const atteso = ARGOMENTI[nome];
    const da = await fineAvvisi();
    const r = await lancia(nome, atteso.argv(op));
    expect(r.codice, r.uscita).toBe(atteso.codice ?? 0);

    const righe = await registroDopo(s, da);
    expect(righe.filter((x) => x.azione === atteso.azione)).toEqual([
      expect.objectContaining({
        attore: 'comando',
        esito: 'ok',
        dettagli: expect.objectContaining({ lanciatoDa: LANCIATO_DA }) as unknown,
      }),
    ]);
    expect(righe.every((x) => x.attore === 'comando')).toBe(true);

    // Chi cambia qualcosa avvisa tutti; chi legge no.
    const cambia = CHE_CAMBIANO.includes(nome);
    expect(r.email.map((m) => m.a)).toEqual(cambia ? [s.config.destinatariAvvisi] : []);

    const stato = (await s.chiedi('GET', '/api/sessione', { cookie })).statusCode;
    expect(stato).toBe(atteso.chiudeSessioni ? 401 : 200);
  });

  it('sessioni-chiudi --tutte: chiude quelle di tutti gli operatori', async () => {
    const cookie = [
      await entra(s, await creaOperatoreAttivato(s)),
      await entra(s, await creaOperatoreAttivato(s)),
    ];
    expect((await lancia('sessioni-chiudi', ['--tutte'])).codice).toBe(0);
    for (const c of cookie) {
      expect((await s.chiedi('GET', '/api/sessione', { cookie: c })).statusCode).toBe(401);
    }
  });
});

describe('S-61: registro non scrivibile ⇒ nessun effetto', () => {
  it.each(CHE_CAMBIANO)('%s', async (nome) => {
    await soloInattivi();
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    await s.admin`
      insert into crm.blocco_accesso (chiave, falliti) values (${'d'.repeat(64)}, 5)
      on conflict (chiave) do nothing`;
    const prima = await fotografia();
    const da = await fineAvvisi();
    const r = await lancia(nome, ARGOMENTI[nome].argv(op), { da: REGISTRO_GUASTO });
    expect(r.codice).toBe(1);
    expect(r.uscita).not.toContain('attiva#');
    expect(r.email).toEqual([]);
    expect(await fotografia()).toBe(prima);
    expect(await registroDopo(s, da)).toEqual([]);
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(200);
  });
});

describe('S-61: anche un comando non riuscito lascia traccia (L-15)', () => {
  it.each(['operatore-disattiva', 'password-azzera', 'secondo-fattore-azzera', 'sessioni-chiudi'])(
    '%s su un’email che non esiste: riga con esito, senza l’email',
    async (nome) => {
      const inesistente = emailProva('mai-vista');
      const prima = await fotografia();
      const da = await fineAvvisi();
      const r = await lancia(nome as NomeComando, ['--email', inesistente]);
      expect(r.codice).toBe(1);
      const righe = await registroDopo(s, da);
      expect(righe).toHaveLength(1);
      expect(righe[0]).toMatchObject({
        attore: 'comando',
        esito: 'errore',
        dettagli: { lanciatoDa: LANCIATO_DA },
      });
      expect(JSON.stringify(righe)).toContain(nome);
      expect(JSON.stringify(righe)).not.toContain(inesistente);
      expect(await fotografia()).toBe(prima);
    },
  );

  it('operatore oltre il tetto di produzione: rifiutato e registrato', async () => {
    await soloInattivi();
    await creaOperatoreAttivato(s);
    await creaOperatoreAttivato(s);
    const da = await fineAvvisi();
    const r = await lancia('operatore-crea', ['--nome', 'Terzo', '--email', emailProva('terzo')]);
    expect(r.codice).toBe(1);
    expect(r.uscita).not.toContain('attiva#');
    expect((await registroDopo(s, da)).map((x) => [x.attore, x.esito])).toEqual([
      ['comando', 'errore'],
    ]);
  });
});

describe('S-62: segreti fuori dalla riga di comando e il collegamento solo a chi lancia', () => {
  it('argomenti con segreti rifiutati da ogni comando, senza ripeterli e senza effetti', async () => {
    const op = await creaOperatoreAttivato(s);
    const segreto = 'valore-riservato-della-prova';
    const prima = await fotografia();
    for (const nome of NOMI) {
      for (const extra of [
        ['--password', segreto],
        [`--password=${segreto}`],
        ['--token', segreto],
        ['--codice', segreto],
        ['--segreto', segreto],
        [segreto],
      ]) {
        const r = await lancia(nome, [...ARGOMENTI[nome].argv(op), ...extra]);
        expect(r.codice, `${nome} ${String(extra[0])}`).toBe(1);
        expect(r.uscita).not.toContain(segreto);
      }
    }
    expect(await fotografia()).toBe(prima);
  });

  it('il collegamento esce una volta sola, mai in console, registro, email o database', async () => {
    const console_ = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    const flussi = [process.stdout, process.stderr].map((f) => vi.spyOn(f, 'write'));
    for (const nome of ['operatore-crea', 'password-azzera', 'secondo-fattore-azzera'] as const) {
      await soloInattivi();
      const op = await creaOperatoreAttivato(s);
      const da = await fineAvvisi();
      const r = await lancia(nome, ARGOMENTI[nome].argv(op));
      expect(r.codice, r.uscita).toBe(0);
      const trovati = r.uscita.match(COLLEGAMENTO) ?? [];
      expect(trovati, nome).toHaveLength(1);
      const token = tokenDa(trovati[0] ?? '');
      expect(r.uscita.split(token), nome).toHaveLength(2);
      expect(JSON.stringify(await registroDopo(s, da)), nome).not.toContain(token);
      expect(JSON.stringify(r.email), nome).not.toContain(token);
      expect(await fotografia(), nome).not.toContain(token);
      const stampato = [...console_, ...flussi].flatMap((x) =>
        x.mock.calls.map((c) => String(c[0])),
      );
      expect(stampato.join('\n').includes(token), nome).toBe(false);
    }
  });
});
