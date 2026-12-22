/** L-44: una richiesta lasciata a metà si chiude da sola. Con un server vero e i suoi socket. */
import { connect } from 'node:net';
import { setTimeout as attendi } from 'node:timers/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ARRIVO_RICHIESTA, INTESTAZIONE_ANTI_CSRF } from './app.js';
import { creaPassword } from './password.js';
import {
  creaServizioProva,
  emailProva,
  HOST_PROVA,
  ORIGINE_PROVA,
  passwordProva,
  type ServizioProva,
} from './prova/aiuti.js';

const CORTO = { massimoMs: 400, controlloMs: 50 };
const RISPOSTA_LENTA_MS = 1_200;
let s: ServizioProva;
let porta: number;

beforeAll(async () => {
  s = await creaServizioProva({
    app: {
      arrivoRichiesta: CORTO,
      // Email che non esiste: la risposta arriva molto dopo il limite.
      password: { ...creaPassword(), verificaFinta: () => attendi(RISPOSTA_LENTA_MS) },
    },
  });
  await s.app.listen({ host: '127.0.0.1', port: 0 });
  const indirizzo = s.app.server.address();
  porta = typeof indirizzo === 'object' && indirizzo ? indirizzo.port : 0;
});
afterAll(async () => {
  await s.chiudi();
});

const intestazioni = (lunghezza: number) =>
  [
    'POST /api/accesso/password HTTP/1.1',
    `Host: ${HOST_PROVA}`,
    `Origin: ${ORIGINE_PROVA}`,
    `${INTESTAZIONE_ANTI_CSRF.nome}: ${INTESTAZIONE_ANTI_CSRF.valore}`,
    'Content-Type: application/json',
    'Connection: close',
    `Content-Length: ${String(lunghezza)}`,
    '',
    '',
  ].join('\r\n');

/** Manda il testo e aspetta che il server chiuda: che cosa ha risposto e dopo quanto. */
function manda(testo: string): Promise<{ risposta: string; ms: number }> {
  return new Promise((fatto, errore) => {
    const inizio = performance.now();
    let risposta = '';
    const socket = connect(porta, '127.0.0.1', () => socket.write(testo));
    socket.setEncoding('utf8');
    socket.on('data', (pezzo: string) => (risposta += pezzo));
    socket.on('error', errore);
    socket.on('close', () => {
      fatto({ risposta, ms: performance.now() - inizio });
    });
  });
}

it.each([
  ['corpo a metà', `${intestazioni(100)}{"email":`],
  ['intestazioni a metà', intestazioni(100).slice(0, 60)],
])('%s: chiusa con 408 poco dopo il limite', async (_caso, testo) => {
  const { risposta, ms } = await manda(testo);
  expect(risposta).toMatch(/^HTTP\/1\.1 408 /);
  expect(ms).toBeGreaterThanOrEqual(CORTO.massimoMs - 50);
  expect(ms).toBeLessThan(5_000);
});

it('una richiesta arrivata intera non ha limite: la risposta lenta arriva', async () => {
  const corpo = JSON.stringify({ email: emailProva(), password: passwordProva() });
  const { risposta, ms } = await manda(intestazioni(Buffer.byteLength(corpo)) + corpo);
  expect(risposta).toMatch(/^HTTP\/1\.1 200 /);
  expect(ms).toBeGreaterThan(CORTO.massimoMs * 2);
});

it('nel servizio vero: 30 secondi, controllati ogni 5', async () => {
  const vero = await creaServizioProva();
  try {
    expect(ARRIVO_RICHIESTA).toEqual({ massimoMs: 30_000, controlloMs: 5_000 });
    expect(vero.app.server.requestTimeout).toBe(30_000);
    expect(vero.app.server.headersTimeout).toBe(30_000);
  } finally {
    await vero.chiudi();
  }
});
