/** Metadati della richiesta per l'audit: anche con la connessione già chiusa dal client. */
import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { metadatiRichiesta } from './richiesta.js';

describe('metadati della richiesta', () => {
  it('indirizzo assente (richiesta annullata) ⇒ stringa vuota, nessun errore', () => {
    const req = { ip: undefined, headers: {}, id: 'req-1' } as unknown as FastifyRequest;
    expect(metadatiRichiesta(req)).toEqual({ ip: '', userAgent: null, requestId: 'req-1' });
  });
  it('valori troncati ai limiti dell’audit', () => {
    const req = {
      ip: '1'.repeat(100),
      headers: { 'user-agent': 'a'.repeat(600) },
      id: 'r',
    } as unknown as FastifyRequest;
    const m = metadatiRichiesta(req);
    expect(m.ip).toHaveLength(64);
    expect(m.userAgent).toHaveLength(512);
  });
});
