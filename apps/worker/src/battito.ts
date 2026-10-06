/**
 * F-015: battito del worker. A intervalli il worker controlla di raggiungere il DB e, se
 * configurato, scrive l'ora nel file del battito: il controllo di salute del container
 * (`pnpm --filter @haccp/worker battito`) verifica che il file sia recente.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dbRaggiungibile, type Db } from '@haccp/db';
import type { Log } from './log.js';

/** Intervallo del battito (parametro tecnico). */
export const BATTITO_SECONDI = 30;

export function avviaBattito(o: {
  db: Db;
  file?: string | undefined;
  log: Log;
  secondi?: number;
}): { ferma(): void; giro(): Promise<boolean> } {
  let ultimoOk = true;
  const giro = async () => {
    const ok = await dbRaggiungibile(o.db);
    if (ok && o.file) {
      try {
        await writeFile(o.file, new Date().toISOString());
      } catch (e) {
        o.log('avviso', 'file del battito non scrivibile', { errore: String(e) });
      }
    }
    // Una riga solo al cambio di stato: niente rumore nel log a ogni battito.
    if (ok !== ultimoOk) {
      o.log(
        ok ? 'info' : 'avviso',
        ok ? 'database di nuovo raggiungibile' : 'database non raggiungibile',
      );
      ultimoOk = ok;
    }
    return ok;
  };
  void giro();
  const timer = setInterval(() => void giro(), (o.secondi ?? BATTITO_SECONDI) * 1000);
  timer.unref();
  return {
    ferma: () => {
      clearInterval(timer);
    },
    giro,
  };
}

/** Il battito nel file è più recente di `massimoSecondi`? */
export async function battitoRecente(file: string, massimoSecondi: number): Promise<boolean> {
  try {
    const il = Date.parse((await readFile(file, 'utf8')).trim());
    return Number.isFinite(il) && Date.now() - il <= massimoSecondi * 1000;
  } catch {
    return false;
  }
}
