/**
 * Server SMTP finto: accetta le email e non le spedisce a nessuno.
 * Da riga di comando, per provare il modulo a mano:
 *   node tests/api/smtp-finto.ts 2525
 * e nel file .env: SMTP_HOST=127.0.0.1, SMTP_PORTA=2525, SMTP_SICUREZZA=nessuna.
 */
import { createServer, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';

export interface EmailFinta {
  da: string;
  a: string[];
  /** Messaggio completo, come arriva dalla rete. */
  grezzo: string;
}

export async function avviaSmtpFinto(
  opzioni: { porta?: number; rifiuta?: (destinatario: string) => boolean; alRicevimento?: (e: EmailFinta) => void } = {},
) {
  const ricevute: EmailFinta[] = [];
  const aperti = new Set<Socket>();
  const server = createServer((socket) => {
    aperti.add(socket);
    socket.on('close', () => aperti.delete(socket));
    socket.on('error', () => socket.destroy());
    let memoria = '';
    let nelTesto = false;
    let email: EmailFinta = { da: '', a: [], grezzo: '' };
    const di = (riga: string) => socket.write(`${riga}\r\n`);
    di('220 finto ESMTP');
    socket.on('data', (pezzo) => {
      memoria += pezzo.toString('utf8');
      for (;;) {
        if (nelTesto) {
          const fine = memoria.indexOf('\r\n.\r\n');
          if (fine < 0) return;
          email.grezzo = memoria.slice(0, fine);
          memoria = memoria.slice(fine + 5);
          nelTesto = false;
          ricevute.push(email);
          opzioni.alRicevimento?.(email);
          email = { da: '', a: [], grezzo: '' };
          di('250 accettata');
          continue;
        }
        const fine = memoria.indexOf('\r\n');
        if (fine < 0) return;
        const riga = memoria.slice(0, fine);
        memoria = memoria.slice(fine + 2);
        const comando = riga.toUpperCase();
        if (comando.startsWith('EHLO') || comando.startsWith('HELO')) di('250 finto');
        else if (comando.startsWith('MAIL FROM:')) {
          email.da = /<(.*?)>/.exec(riga)?.[1] ?? '';
          di('250 ok');
        } else if (comando.startsWith('RCPT TO:')) {
          const destinatario = /<(.*?)>/.exec(riga)?.[1] ?? '';
          if (opzioni.rifiuta?.(destinatario)) di(`550 ${destinatario} sconosciuto`);
          else {
            email.a.push(destinatario);
            di('250 ok');
          }
        } else if (comando === 'DATA') {
          nelTesto = true;
          di('354 avanti');
        } else if (comando === 'STARTTLS') di('502 non disponibile');
        else if (comando === 'QUIT') {
          di('221 ciao');
          socket.end();
        } else di('250 ok');
      }
    });
  });
  await new Promise<void>((pronto, errore) => {
    server.once('error', errore);
    server.listen(opzioni.porta ?? 0, '127.0.0.1', pronto);
  });
  return {
    porta: (server.address() as AddressInfo).port,
    ricevute,
    async chiudi() {
      for (const s of aperti) s.destroy();
      await new Promise((fatto) => server.close(fatto));
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { porta } = await avviaSmtpFinto({
    porta: Number(process.argv[2] ?? 2525),
    alRicevimento: (e) => console.log(`\n--- da ${e.da} a ${e.a.join(', ')}\n${e.grezzo}`),
  });
  console.log(`Server SMTP finto su 127.0.0.1:${porta}. Non spedisce niente.`);
}
