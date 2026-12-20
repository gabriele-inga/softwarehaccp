/**
 * F-343: avvio di un comando `crm:*` dal terminale. Sul server si lancia con `systemd-run` come
 * gli `ops:*` (infra/README.md), con il file d'ambiente dei comandi, che il servizio non legge.
 * La conferma si digita; l'uscita va solo sullo schermo di chi lancia.
 */
import { createInterface } from 'node:readline/promises';
import { COMANDI, eseguiComando, type NomeComando } from '../src/server/comandi/cli.js';

export async function avviaComando(nome: NomeComando): Promise<never> {
  if (!(nome in COMANDI)) process.exit(1);
  const codice = await eseguiComando(nome, process.argv.slice(2), {
    io: {
      scrivi: (riga) => {
        process.stdout.write(`${riga}\n`);
      },
      leggiRiga: async (domanda) => {
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        try {
          return await rl.question(domanda);
        } finally {
          rl.close();
        }
      },
    },
  });
  process.exit(codice);
}
