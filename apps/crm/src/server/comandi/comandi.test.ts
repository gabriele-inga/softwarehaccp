/** F-343: comandi sul server (S-02, S-61, S-62). */
import { randomBytes } from 'node:crypto';
import { userInfo } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  emailProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  urlAdminDbProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { COMANDI, eseguiComando, leggiArgomenti, PAROLA_DI_CONFERMA } from './cli.js';
import {
  azzeraPassword,
  azzeraSecondoFattore,
  chiudiSessioniDaComando,
  creaOperatore,
  disattivaOperatore,
  ErroreComando,
  sblocca,
  ultimiAccessi,
  verificaRegistro,
} from './operazioni.js';

let s: ServizioProva;

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
});
afterAll(async () => {
  await s.chiudi();
});

describe('argomenti e conferma', () => {
  it('rifiuta tutto ciò che sembra un segreto e gli argomenti non previsti (S-62)', () => {
    const def = COMANDI['operatore-crea'];
    for (const argv of [
      ['--nome', 'A', '--email', 'a@example.test', '--password', 'x'],
      ['--nome', 'A', '--email', 'a@example.test', '--token', 'x'],
      ['--nome', 'A', '--email', 'a@example.test', '--altro', 'x'],
      ['--nome', 'A'],
      ['posizionale'],
    ]) {
      expect(() => leggiArgomenti(def, argv)).toThrow(ErroreComando);
    }
    expect(leggiArgomenti(def, ['--', '--nome', 'A', '--email', 'a@example.test'])).toEqual({
      nome: 'A',
      email: 'a@example.test',
    });
  });

  it('senza la parola di conferma non fa nulla e non si collega', async () => {
    const righe: string[] = [];
    const codice = await eseguiComando('operatore-crea', ['--nome', 'A', '--email', emailProva()], {
      env: { CRM_OPS_DATABASE_URL: 'postgres://crm_ops@127.0.0.1:1/nessuno' },
      io: { scrivi: (r) => righe.push(r), leggiRiga: () => Promise.resolve('no') },
    });
    expect(codice).toBe(2);
    expect(righe.join('\n')).toContain('Annullato');
  });

  it('senza database dei comandi: errore senza dettagli', async () => {
    const righe: string[] = [];
    const codice = await eseguiComando('accessi', [], {
      env: {},
      io: { scrivi: (r) => righe.push(r), leggiRiga: () => Promise.resolve('') },
    });
    expect(codice).toBe(1);
    expect(righe).toEqual(['Errore: Manca CRM_OPS_DATABASE_URL']);
  });
});

describe('operazioni come crm_ops', () => {
  it('crea operatore: collegamento nel frammento, riga di registro con attore comando', async () => {
    const da = await ultimoProgressivo(s);
    const e = await creaOperatore(s.comando, {
      nome: 'Dario Prova',
      email: emailProva(),
      massimoOperatori: 10_000,
    });
    expect(e.collegamento).toMatch(/^http:\/\/crm\.localhost:3200\/attiva#[A-Za-z0-9_-]{43}$/);
    const righe = (await registroDopo(s, da)).filter((r) => r.operatore_id === e.operatoreId);
    expect(righe).toEqual([
      expect.objectContaining({
        attore: 'comando',
        azione: 'comando.operatore_creato',
        operatore_id: e.operatoreId,
      }),
    ]);
    expect(JSON.stringify(righe)).not.toContain(e.collegamento.split('#')[1]);
  });

  it('accanto a chi dice di aver lanciato il comando c’è l’utente vero del processo (L-9)', async () => {
    const da = await ultimoProgressivo(s);
    await sblocca({ ...s.comando, lanciatoDa: 'nome-inventato' });
    const riga = (await registroDopo(s, da)).find((r) => r.azione === 'comando.blocchi_tolti');
    expect(riga?.dettagli).toMatchObject({
      lanciatoDa: 'nome-inventato',
      processoUid: process.getuid?.(),
      processoUtente: userInfo().username,
    });
  });

  it('rispetta il numero massimo di operatori', async () => {
    const [n] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.operatore where disattivato_il is null`;
    await expect(
      creaOperatore(s.comando, {
        nome: 'Troppi',
        email: emailProva(),
        massimoOperatori: n?.n ?? 0,
      }),
    ).rejects.toThrow(/già/);
  });

  it('disattiva e chiudi sessioni: la sessione aperta smette di valere (S-17)', async () => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    expect((await chiudiSessioniDaComando(s.comando, op.email)).chiuse).toBe(1);
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(401);
    const di_nuovo = await entra(s, op);
    await disattivaOperatore(s.comando, op.email);
    expect((await s.chiedi('GET', '/api/sessione', { cookie: di_nuovo })).statusCode).toBe(401);
    await expect(entra(s, op)).rejects.toThrow();
  });

  it('azzera password: nuovo collegamento confermato con il codice attuale', async () => {
    const op = await creaOperatoreAttivato(s);
    const e = await azzeraPassword(s.comando, op.email);
    expect(e.scopo).toBe('nuova_password');
    const token = e.collegamento.split('#')[1] ?? '';
    const nuova = 'una nuova frase lunga per il CRM';
    const senza = await s.chiedi('POST', '/api/attivazione/prepara', {
      corpo: { token, password: nuova },
    });
    expect(senza.statusCode).toBe(403);
    const r = await s.chiedi('POST', '/api/attivazione/prepara', {
      corpo: { token, password: nuova, codice: op.codice() },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ secondoFattore: null });
    s.orologio.prossimoCodice();
    await expect(entra(s, { ...op, password: nuova })).resolves.toMatch(/^__Host-/);
  });

  it('azzera secondo fattore: i codici di recupero spariscono, scopo nuovo_secondo_fattore', async () => {
    const op = await creaOperatoreAttivato(s);
    const e = await azzeraSecondoFattore(s.comando, op.email);
    expect(e.scopo).toBe('nuovo_secondo_fattore');
    const [n] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.codice_recupero where operatore_id = ${op.id}`;
    expect(n?.n).toBe(0);
  });

  it('sblocca, ultimi accessi e verifica del registro lasciano la loro riga', async () => {
    const da = await ultimoProgressivo(s);
    await sblocca(s.comando);
    const accessi = await ultimiAccessi(s.comando, 5);
    expect(accessi.length).toBeLessThanOrEqual(5);
    const v = await verificaRegistro(s.comando);
    expect(v.integra).toBe(true);
    const comandi = new Set([
      'comando.blocchi_tolti',
      'comando.accessi_consultati',
      'comando.registro_verificato',
    ]);
    expect((await registroDopo(s, da)).map((r) => r.azione).filter((a) => comandi.has(a))).toEqual([
      'comando.blocchi_tolti',
      'comando.accessi_consultati',
      'comando.registro_verificato',
    ]);
  });
});

describe('comando fallito dopo il collegamento (L-15)', () => {
  const credenziale = randomBytes(24).toString('hex');
  const url = new URL(urlAdminDbProva());
  url.username = 'crm_ops';
  url.password = credenziale;
  beforeAll(async () => {
    await s.admin.unsafe(`alter role crm_ops with login password '${credenziale}'`);
  });
  afterAll(async () => {
    await s.admin.unsafe('alter role crm_ops with nologin password null');
  });

  it('lascia una riga con esito errore, senza argomenti; l’uscita non cambia', async () => {
    const email = emailProva('inesistente');
    const righe: string[] = [];
    const da = await ultimoProgressivo(s);
    const codice = await eseguiComando('password-azzera', ['--email', email], {
      env: { CRM_OPS_DATABASE_URL: url.toString(), SUDO_USER: 'chi-lancia' },
      io: { scrivi: (r) => righe.push(r), leggiRiga: () => Promise.resolve(PAROLA_DI_CONFERMA) },
      postino: null,
    });
    expect(codice).toBe(1);
    expect(righe).toEqual(['Errore: Nessun operatore con questa email']);
    const registro = await registroDopo(s, da);
    expect(registro).toEqual([
      expect.objectContaining({
        attore: 'comando',
        azione: 'comando.fallito',
        esito: 'errore',
        operatore_id: null,
        dettagli: {
          comando: 'password-azzera',
          lanciatoDa: 'chi-lancia',
          processoUid: process.getuid?.(),
          processoUtente: userInfo().username,
        },
      }),
    ]);
    expect(JSON.stringify(registro)).not.toContain(email);
  });
});
