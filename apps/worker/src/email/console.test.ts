import { describe, expect, it } from 'vitest';
import { trasportoConsole } from './console.js';
import { componiEmail } from './modelli.js';

describe('email di sviluppo nel terminale (F-133)', () => {
  it('stampa destinatario, oggetto e collegamento della verifica email, senza inviare', async () => {
    const righe: string[] = [];
    const trasporto = trasportoConsole((t) => righe.push(t));
    const token = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const email = componiEmail('verifica_email', { token }, 'http://localhost:5173');
    const info = (await trasporto.sendMail({
      from: 'Registri HACCP <noreply@localhost>',
      to: 'anna@esempio.it',
      subject: email.oggetto,
      text: email.testo,
      html: email.html,
    })) as { messageId: string };

    const stampato = righe.join('');
    expect(stampato).toContain('a: anna@esempio.it');
    expect(stampato).toContain(`Oggetto: ${email.oggetto}`);
    expect(stampato).toContain(`http://localhost:5173/verifica-email?token=${token}`);
    expect(stampato).not.toContain('<html');
    expect(info.messageId).toBe('console-1');
  });
});
