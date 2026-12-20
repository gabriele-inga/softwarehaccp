import { afterEach, expect, it } from 'vitest';
import { creaGestoreDemo } from '../../src/server/richiesta-demo.ts';
import { servizioSmtp } from '../../src/server/smtp.ts';
import { avviaSmtpFinto } from './smtp-finto.ts';

/** Prova l'invio SMTP vero contro un server finto su questo computer. */
let finto: Awaited<ReturnType<typeof avviaSmtpFinto>> | undefined;
afterEach(async () => {
  await finto?.chiudi();
  finto = undefined;
});

const DATI = {
  nome: 'Niccolò «Prova»', email: 'niccolo@esempio.it', attivita: 'bar', sedi: '1', privacy: 'si', tempo: '5000',
};

function invia(porta: number, sicurezza = 'nessuna', destinatari = 'demo@esempio.it', log: string[] = []) {
  const ambiente: Record<string, string> = {
    SMTP_HOST: '127.0.0.1', SMTP_PORTA: String(porta), SMTP_SICUREZZA: sicurezza,
    EMAIL_MITTENTE: 'sito@esempio.it', EMAIL_DESTINATARIO: destinatari,
  };
  const gestisci = creaGestoreDemo({
    leggi: (n) => ambiente[n],
    creaServizio: (c) => servizioSmtp(c.smtp),
    registra: (e) => log.push(e),
  });
  return gestisci(
    new Request('http://localhost/api/demo', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost' },
      body: JSON.stringify(DATI),
    }),
    '203.0.113.7',
  );
}

it('consegna due messaggi al server SMTP', async () => {
  finto = await avviaSmtpFinto();
  const r = await invia(finto.porta);
  expect(r.status).toBe(200);
  expect(finto.ricevute.map((e) => [e.da, e.a])).toEqual([
    ['sito@esempio.it', ['demo@esempio.it']],
    ['sito@esempio.it', ['niccolo@esempio.it']],
  ]);
  expect(finto.ricevute[0]!.grezzo).toMatch(/^Reply-To: <?niccolo@esempio\.it>?\r?$/m);
});

it('server che rifiuta noi: errore', async () => {
  finto = await avviaSmtpFinto({ rifiuta: (a) => a === 'demo@esempio.it' });
  expect((await invia(finto.porta)).status).toBe(502);
  expect(finto.ricevute).toHaveLength(0);
});

it('un destinatario nostro su due rifiutato: richiesta ricevuta, e nei log solo un codice', async () => {
  finto = await avviaSmtpFinto({ rifiuta: (a) => a === 'vendite@esempio.it' });
  const log: string[] = [];
  const r = await invia(finto.porta, 'nessuna', 'demo@esempio.it, vendite@esempio.it', log);
  expect(r.status).toBe(200);
  expect(await r.json()).toMatchObject({ ok: true, conferma: true });
  expect(finto.ricevute.map((e) => e.a)).toEqual([['demo@esempio.it'], [DATI.email]]);
  expect(log).toEqual(['destinatario_rifiutato', 'ricevuta']);
});

it('tutti i destinatari nostri rifiutati: errore, nessuna conferma', async () => {
  finto = await avviaSmtpFinto({ rifiuta: (a) => a !== DATI.email });
  const log: string[] = [];
  const r = await invia(finto.porta, 'nessuna', 'demo@esempio.it, vendite@esempio.it', log);
  expect(r.status).toBe(502);
  expect(await r.json()).toMatchObject({ ok: false, codice: 'invio_fallito' });
  expect(finto.ricevute).toHaveLength(0);
  expect(log).toEqual([expect.stringMatching(/^invio_fallito [A-Z0-9_/]+$/)]);
});

it('server che rifiuta chi scrive: richiesta ricevuta senza conferma', async () => {
  finto = await avviaSmtpFinto({ rifiuta: (a) => a === DATI.email });
  const r = await invia(finto.porta);
  expect(await r.json()).toMatchObject({ ok: true, conferma: false });
});

it('server spento: errore', async () => {
  const spento = await avviaSmtpFinto();
  await spento.chiudi();
  expect((await invia(spento.porta)).status).toBe(502);
});

it('starttls richiesto ma non offerto: non spedisce in chiaro', async () => {
  finto = await avviaSmtpFinto();
  expect((await invia(finto.porta, 'starttls')).status).toBe(502);
  expect(finto.ricevute).toHaveLength(0);
});
