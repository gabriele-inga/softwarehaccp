import type { FastifyReply } from 'fastify';

/** Aggiunge un `Set-Cookie` senza sostituire quelli già impostati (es. da Better Auth). */
export function aggiungiCookie(reply: FastifyReply, cookie: string): void {
  const attuali = reply.getHeader('set-cookie');
  const elenco = Array.isArray(attuali) ? attuali : attuali ? [String(attuali)] : [];
  void reply.header('set-cookie', [...elenco, cookie]);
}
