/**
 * F-343: la pagina del CRM, servita dallo stesso servizio (docs/12-crm.md §6.9, C-11).
 * Cartella fissa (`apps/crm/dist/web`, costruita da `vite build`); l'elenco dei file si legge
 * una volta all'avvio e una richiesta si serve solo se il suo percorso è in quell'elenco: ciò
 * che arriva dal browser non diventa mai un percorso su disco. File nascosti esclusi, nessun
 * elenco di cartelle. La pagina di ripiego (`index.html`) vale solo per `GET` fuori da `/api` e
 * per percorsi senza estensione. Stesse intestazioni di sicurezza delle altre risposte.
 */
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gestoreNonTrovato } from './errori.js';
import { eSottoApi, ROTTA_STATICI } from './rotte-pubbliche.js';

export const CARTELLA_WEB = fileURLToPath(new URL('../../dist/web', import.meta.url));

function elencaFile(radice: string): Set<string> {
  const trovati = new Set<string>();
  if (!existsSync(radice)) return trovati;
  for (const voce of readdirSync(radice, { recursive: true, withFileTypes: true })) {
    if (!voce.isFile()) continue;
    const relativo = `${voce.parentPath}/${voce.name}`.slice(radice.length).replaceAll('\\', '/');
    if (relativo.split('/').some((pezzo) => pezzo.startsWith('.'))) continue;
    trovati.add(relativo);
  }
  return trovati;
}

export function rotteStatiche(app: FastifyInstance, cartella: string): void {
  const file = elencaFile(cartella);
  const conPagina = file.has('/index.html');
  if (conPagina) {
    void app.register(fastifyStatic, {
      root: cartella,
      serve: false,
      dotfiles: 'deny',
      index: false,
      cacheControl: false,
      etag: false,
      lastModified: false,
    });
  }
  app.get(ROTTA_STATICI, (req, reply) => {
    const percorso = (req.raw.url ?? '/').split('?')[0] ?? '/';
    if (!conPagina || eSottoApi(percorso)) return gestoreNonTrovato(req, reply);
    if (percorso !== '/index.html' && file.has(percorso)) return reply.sendFile(percorso.slice(1));
    const ultimo = percorso.slice(percorso.lastIndexOf('/') + 1);
    if (ultimo.includes('.') || percorso.includes('/.')) return gestoreNonTrovato(req, reply);
    return reply.sendFile('index.html');
  });
}
