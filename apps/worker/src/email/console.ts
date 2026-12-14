/**
 * F-133: trasporto email di sviluppo. Non invia nulla: stampa nel terminale del worker
 * destinatario, oggetto e testo (con i collegamenti), così verifica email e recupero password
 * si provano in locale senza un server SMTP di prova. La configurazione lo rifiuta in produzione.
 */
import type { SendMailOptions, Transporter } from 'nodemailer';

export function trasportoConsole(
  scrivi: (testo: string) => void = (t) => {
    process.stdout.write(t);
  },
): Pick<Transporter, 'sendMail'> {
  let n = 0;
  return {
    sendMail: ((m: SendMailOptions) => {
      n += 1;
      const riga = '─'.repeat(72);
      scrivi(
        [
          '',
          riga,
          `EMAIL DI SVILUPPO (non inviata) · a: ${String(m.to)}`,
          `Oggetto: ${String(m.subject)}`,
          riga,
          String(m.text),
          riga,
          '',
        ].join('\n'),
      );
      return Promise.resolve({ messageId: `console-${String(n)}` });
    }) as Transporter['sendMail'],
  };
}
