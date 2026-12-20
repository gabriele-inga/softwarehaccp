/**
 * Controlla variabili, connessione e credenziali SMTP senza spedire nulla:
 *   node --env-file=.env src/server/verifica-email.ts
 */
import { CONTATTO_MANCANTE, leggiConfigurazioneEmail, leggiContatto } from './configurazione.ts';
import { creaTrasporto } from './smtp.ts';

const leggi = (nome: string) => process.env[nome];
const letta = leggiConfigurazioneEmail(leggi);

if (leggiContatto(leggi) === CONTATTO_MANCANTE) {
  console.error('Da sistemare: EMAIL_CONTATTO');
  process.exitCode = 1;
}
if ('daSistemare' in letta) {
  console.error(`Da sistemare: ${letta.daSistemare.join(', ')}`);
  process.exitCode = 1;
} else {
  try {
    await creaTrasporto(letta.configurazione.smtp).verify();
    console.log('Il server SMTP risponde e accetta le credenziali. Nessuna email spedita.');
  } catch (e) {
    console.error(`Il server SMTP non va: ${(e as { code?: string }).code ?? 'errore sconosciuto'}`);
    process.exitCode = 1;
  }
}
