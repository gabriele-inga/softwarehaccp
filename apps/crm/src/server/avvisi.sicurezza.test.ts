/**
 * crm-sicurezza, cancello della fase 2: avvisi email (docs/security/threat-crm.md, S-22, C-10).
 *
 * S-22 accesso riuscito ⇒ un avviso a tutti i destinatari del file d'ambiente; blocco ⇒ un
 *      avviso per account e per finestra, con un tetto orario complessivo (C-10); solo testo,
 *      senza segreti; invio fallito ⇒ riga nel registro e l'accesso riesce lo stesso.
 *
 * Qui la verifica della password è finta e istantanea: le prove contano avvisi, non tempi
 * (argon2 vero è provato in `accesso.sicurezza.test.ts`).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Messaggio } from './avvisi.js';
import { sblocca } from './comandi/operazioni.js';
import type { Password } from './password.js';
import {
  cookieDa,
  creaOperatoreAttivato,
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
import { COOKIE_SESSIONE } from './sessioni.js';

/** Password «vera» = quella dell'hash finto `finto:<password>`. Solo per contare avvisi. */
const passwordVeloce: Password = {
  hash: (p) =>
    Promise.resolve(`$argon2id$v=19$m=65536,t=3,p=1$finto$${Buffer.from(p).toString('base64url')}`),
  verifica: (h, p) => Promise.resolve(h.endsWith(`$${Buffer.from(p).toString('base64url')}`)),
  verificaFinta: () => Promise.resolve(),
};

const segretiVisti: string[] = [];

/** Tutto ciò che il servizio ha spedito non contiene segreti e va solo ai destinatari configurati. */
function controllaMessaggi(s: ServizioProva, messaggi: Messaggio[]): void {
  for (const m of messaggi) {
    expect(m.a.sort()).toEqual([...s.config.destinatariAvvisi].sort());
    const testo = `${m.oggetto}\n${m.testo}`;
    for (const x of segretiVisti)
      expect(testo.includes(x), `segreto in un avviso: ${x.slice(0, 4)}…`).toBe(false);
    // Niente collegamenti né email degli operatori. Il solo indirizzo ammesso è quello della
    // connessione, non locale e nella sua riga: nelle prove è sempre un `indirizzoProva()`.
    expect(testo).not.toMatch(/https?:\/\//);
    const senzaProvenienza = testo.replace(/^Da dove: 198\.51\.\d{1,3}\.\d{1,3}$/m, '');
    expect(senzaProvenienza).not.toMatch(/Da dove|\b\d{1,3}(\.\d{1,3}){3}\b/);
    expect(testo).not.toMatch(/@example\.test/);
  }
}

describe('S-22: avvisi', () => {
  let s: ServizioProva;
  let op: OperatoreProva;
  beforeAll(async () => {
    s = await creaServizioProva({
      env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
      app: { password: passwordVeloce },
    });
    op = await creaOperatoreAttivato(s, { ip: indirizzoProva(), nome: 'Titolare Prova' });
    segretiVisti.push(op.password, op.segreto, ...op.codiciRecupero, op.email);
  });
  afterAll(async () => {
    controllaMessaggi(s, s.email);
    await s.chiudi();
  });

  it('accesso riuscito: un avviso a tutti i destinatari, con chi e quando', async () => {
    // L'avviso dell'attivazione può essere ancora in viaggio.
    await s.app.avvisi.finiti();
    const prima = s.email.length;
    const cookie = await entra(s, op);
    segretiVisti.push(cookie.split('=')[1] ?? '');
    await s.app.avvisi.finiti();
    const nuovi = s.email.slice(prima);
    expect(nuovi).toHaveLength(1);
    expect(nuovi[0]?.oggetto).toBe('Nuovo accesso al CRM');
    expect(nuovi[0]?.testo).toContain('Titolare Prova');
    expect(nuovi[0]?.testo).toMatch(/Quando: /);
  });

  it('cento errori sullo stesso account: un solo avviso di blocco nella finestra', async () => {
    const prima = s.email.length;
    for (let i = 0; i < 100; i++) await primoPasso(s, op.email, passwordProva());
    await s.app.avvisi.finiti();
    const blocchi = s.email.slice(prima).filter((m) => m.oggetto.includes('bloccato'));
    expect(blocchi).toHaveLength(1);
    await sblocca(s.comando);
  });

  it('blocchi su molte email diverse: avvisi entro il tetto orario (C-10)', async () => {
    const prima = s.email.length;
    for (let e = 0; e < 12; e++) {
      const email = emailProva('nessuno');
      for (let i = 0; i < 5; i++) await primoPasso(s, email, passwordProva());
    }
    await s.app.avvisi.finiti();
    const blocchi = s.email.slice(prima).filter((m) => m.oggetto.includes('bloccato'));
    expect(blocchi.length).toBeGreaterThan(0);
    expect(blocchi.length).toBeLessThanOrEqual(5);
    // Un'ora dopo il tetto riparte.
    s.orologio.avanza(3600_000 + 1000);
    const email = emailProva('nessuno');
    for (let i = 0; i < 5; i++) await primoPasso(s, email, passwordProva());
    await s.app.avvisi.finiti();
    const dopo = s.email.slice(prima).filter((m) => m.oggetto.includes('bloccato'));
    expect(dopo.length).toBe(blocchi.length + 1);
    await sblocca(s.comando);
  });

  it('nel registro l’esito di ogni invio, senza destinatari né testo', async () => {
    await s.app.avvisi.finiti();
    const da = await ultimoProgressivo(s);
    await entra(s, op);
    await s.app.avvisi.finiti();
    const righe = await registroDopo(s, da);
    const invio = righe.find((r) => r.azione === 'avviso.inviato');
    expect(invio?.dettagli).toMatchObject({ tipo: 'accesso', destinatari: 2 });
    expect(JSON.stringify(invio)).not.toMatch(/@/);
  });
});

describe('S-22: invio fallito', () => {
  it('l’accesso riesce, il fallimento va nel registro e la pagina lo sa', async () => {
    const s = await creaServizioProva({
      env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
      app: {
        password: passwordVeloce,
        postino: () => Promise.reject(new Error('SMTP fermo')),
      },
    });
    try {
      const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
      // Anche l'avviso dell'attivazione fallisce: la sua riga deve stare prima di `da`.
      await s.app.avvisi.finiti();
      const da = await ultimoProgressivo(s);
      const { cookie: sfida } = await primoPasso(s, op.email, op.password);
      const r = await s.chiedi('POST', '/api/accesso/codice', {
        cookie: sfida,
        corpo: { codiceRecupero: op.codiciRecupero[0] },
      });
      expect(r.statusCode).toBe(204);
      await s.app.avvisi.finiti();
      const righe = await registroDopo(s, da);
      const fallito = righe.find((x) => x.azione === 'avviso.fallito');
      expect(fallito).toBeDefined();
      expect(fallito?.esito).toBe('errore');
      expect(fallito?.dettagli).toMatchObject({ tipo: 'accesso', tentativi: 3 });
      const cookie = `${COOKIE_SESSIONE}=${cookieDa(r, COOKIE_SESSIONE) ?? ''}`;
      const sessione = await s.chiedi('GET', '/api/sessione', { cookie });
      expect(sessione.json<{ avvisoAccessoFallito: boolean }>().avvisoAccessoFallito).toBe(true);
    } finally {
      await s.chiudi();
    }
  });
});
