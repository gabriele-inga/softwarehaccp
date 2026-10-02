import type { FastifyRequest } from 'fastify';

/** Dati della richiesta che accompagnano le voci di audit, entro i limiti dell'audit log. */
export function metadatiRichiesta(req: FastifyRequest): {
  ip: string;
  userAgent: string | null;
  requestId: string;
} {
  // Con la connessione già chiusa dal client (richiesta annullata) Fastify non ha l'indirizzo.
  const ip = (req.ip as string | undefined) ?? '';
  return {
    ip: ip.slice(0, 64),
    userAgent: req.headers['user-agent']?.slice(0, 512) ?? null,
    requestId: req.id.slice(0, 128),
  };
}
