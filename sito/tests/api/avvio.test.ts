import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { INTESTAZIONI, creaServer, daRifiutare } from '../../src/server/avvio.mjs';

let server: Server | undefined;
afterEach(() => new Promise((fatto) => (server ? server.close(fatto) : fatto(undefined))));

async function apri(gestore: Parameters<typeof creaServer>[0], opzioni?: { hsts?: boolean }) {
  server = creaServer(gestore, opzioni);
  await new Promise<void>((pronto) => server!.listen(0, '127.0.0.1', pronto));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);
}

it('mette le intestazioni di sicurezza su ogni risposta, anche sugli errori', async () => {
  const r = await apri((_req, res) => res.writeHead(404).end());
  for (const [nome, valore] of Object.entries(INTESTAZIONI)) expect(r.headers.get(nome)).toBe(valore);
  expect(r.headers.get('strict-transport-security')).toBeNull();
});

it('HSTS solo se richiesto', async () => {
  const r = await apri((_req, res) => res.end('ok'), { hsts: true });
  expect(r.headers.get('strict-transport-security')).toBe('max-age=31536000');
});

it('una risposta può sostituire la CSP con la propria', async () => {
  const r = await apri((_req, res) => res.writeHead(200, { 'content-security-policy': "default-src 'none'" }).end());
  expect(r.headers.get('content-security-policy')).toBe("default-src 'none'");
});

it('il ridimensionamento delle immagini di Astro è chiuso, anche con indirizzi codificati', () => {
  for (const url of [
    '/_image?href=/a.webp&w=9000', '/_image', '/_image/', '//_image?w=1', '/%5fimage?w=1', '/%255Fimage', '/%5f%69mage/',
    '/x/../_image', '/x%2f..%2f_image', '/x\\_image', '/%E0/../%5fimage', `/%${'25'.repeat(30)}5fimage`,
  ]) expect(daRifiutare(url), url).toBe(true);
  for (const url of ['/', '/domande/', '/api/demo', '/_astro/cruscotto.a1b2.webp', '/_astro/prova_image.webp', '/?da=/_image', '/%E0%A4%A'])
    expect(daRifiutare(url), url).toBe(false);
});

it('una richiesta rifiutata non arriva ad Astro e ha le intestazioni', async () => {
  let arrivate = 0;
  await apri((_req, res) => { arrivate++; res.end(); });
  const r = await fetch(`http://127.0.0.1:${(server!.address() as AddressInfo).port}/_image?w=9000`);
  expect(r.status).toBe(404);
  expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  expect(arrivate).toBe(1);
});
