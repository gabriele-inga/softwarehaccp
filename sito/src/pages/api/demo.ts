import type { APIRoute } from 'astro';
import { getSecret } from 'astro:env/server';
import { creaGestoreDemo } from '../../server/richiesta-demo.ts';
import { servizioSmtp } from '../../server/smtp.ts';

export const prerender = false;

const gestisci = creaGestoreDemo({
  leggi: getSecret,
  creaServizio: (configurazione) => servizioSmtp(configurazione.smtp),
});

export const ALL: APIRoute = (contesto) => {
  let connessione = '';
  try {
    connessione = contesto.clientAddress;
  } catch {
    // L'hosting non dice da dove arriva la richiesta: resta il limite per email.
  }
  return gestisci(contesto.request, connessione);
};
