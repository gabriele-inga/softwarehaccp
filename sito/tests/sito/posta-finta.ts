/** Avvia il server SMTP finto e scrive i destinatari di ogni email in test-results/posta.jsonl. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { avviaSmtpFinto } from '../api/smtp-finto';
import { PORTA_SMTP, SITO, SITO_SPENTO } from './indirizzi';

const CARTELLA = join(import.meta.dirname, '../../test-results');
const ARCHIVIO = join(CARTELLA, 'posta.jsonl');

export const SENZA_CONFERMA = 'rifiutata-';

export default async function avvia() {
  mkdirSync(CARTELLA, { recursive: true });
  writeFileSync(ARCHIVIO, '');
  const smtp = await avviaSmtpFinto({
    porta: PORTA_SMTP,
    // Chi scrive con questo indirizzo non riceve la conferma: la richiesta però arriva a noi.
    rifiuta: (destinatario) => destinatario.startsWith(SENZA_CONFERMA),
    alRicevimento: (e) => appendFileSync(ARCHIVIO, `${JSON.stringify({ a: e.a, grezzo: e.grezzo })}\n`),
  });
  // La prima richiesta carica il codice del modulo: da /mnt/c è lenta e farebbe scadere le prove.
  await Promise.all([SITO, SITO_SPENTO].map((s) => fetch(`${s}/api/demo`).then((r) => r.arrayBuffer())));
  return () => smtp.chiudi();
}

export interface Ricevuta {
  a: string[];
  grezzo: string;
}

/** Email che nominano questo indirizzo: quella per noi (Reply-To) e la conferma a chi scrive. */
export function postaDi(indirizzo: string): Ricevuta[] {
  if (!existsSync(ARCHIVIO)) return [];
  return readFileSync(ARCHIVIO, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((r) => JSON.parse(r) as Ricevuta)
    .filter((e) => e.a.includes(indirizzo) || e.grezzo.includes(indirizzo));
}
