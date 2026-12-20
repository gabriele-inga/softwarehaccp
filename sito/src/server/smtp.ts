import nodemailer from 'nodemailer';
import type { ConfigurazioneSmtp } from './configurazione.ts';
import type { ServizioEmail } from './email.ts';

export function creaTrasporto(c: ConfigurazioneSmtp) {
  return nodemailer.createTransport({
    host: c.host,
    port: c.porta,
    secure: c.sicurezza === 'tls',
    requireTLS: c.sicurezza === 'starttls',
    ignoreTLS: c.sicurezza === 'nessuna',
    auth: c.utente ? { user: c.utente, pass: c.password } : undefined,
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 12_000,
    // I messaggi sono solo testo: nessun file o indirizzo esterno da leggere.
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

export function servizioSmtp(c: ConfigurazioneSmtp): ServizioEmail {
  const trasporto = creaTrasporto(c);
  return {
    async invia(m) {
      const esito = await trasporto.sendMail({
        from: { name: 'veloCCP', address: m.mittente },
        to: m.destinatari.map((address) => ({ name: '', address })),
        replyTo: m.rispondiA ? { name: '', address: m.rispondiA } : undefined,
        subject: m.oggetto,
        text: m.testo,
      });
      // Con tutti i destinatari rifiutati sendMail fallisce: qui almeno uno è stato accettato.
      return { rifiutati: esito.rejected?.length ?? 0 };
    },
  };
}
