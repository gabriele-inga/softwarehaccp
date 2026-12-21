/**
 * F-346: `crm:riepiloghi-ricalcola` (docs/12-crm.md §6.10). È diverso dagli altri comandi: legge i
 * dati di utilizzo, quindi gira con il ruolo e il file d'ambiente del servizio (`crm_app`,
 * `crm.env`), non con `crm_ops`. Nel registro lascia una riga di sistema con `origine: comando`.
 */
import { crm } from '@haccp/db';
import { leggiConfigCrm } from '../config.js';
import { calcolaRiepiloghi } from '../utilizzo/calcolo.js';

/** Restituisce il codice d'uscita: 0 fatto, 1 non riuscito, 4 se un altro calcolo è in corso. */
export async function eseguiRicalcolo(
  argv: readonly string[],
  scrivi: (riga: string) => void,
  env?: Record<string, string | undefined>,
): Promise<number> {
  if (argv.some((a) => a !== '--')) {
    scrivi('Errore: il comando non ha argomenti');
    return 1;
  }
  let urlDb: string;
  try {
    urlDb = leggiConfigCrm(env).dbUrl;
  } catch (e) {
    // Il messaggio dice il nome della variabile, mai il valore.
    scrivi(e instanceof Error ? e.message : 'Configurazione del CRM non valida');
    return 1;
  }
  const sql = crm.creaConnessioneCrm(urlDb, { max: 1 });
  try {
    await crm.verificaRuoloCrm(sql, crm.RUOLI_CRM.app);
    const r = await calcolaRiepiloghi(sql, 'comando');
    if (r.esito === 'occupato') {
      scrivi('Un altro calcolo è in corso: riprova tra poco.');
      return 4;
    }
    if (r.esito === 'errore') {
      scrivi('Errore: calcolo non riuscito. Restano i numeri di prima.');
      return 1;
    }
    scrivi(`Riepiloghi calcolati: ${String(r.aziende)} aziende, ${r.calcolatoIl.toISOString()}.`);
    return 0;
  } catch {
    // Mai l'errore grezzo: potrebbe contenere l'indirizzo del database.
    scrivi('Errore: comando non riuscito.');
    return 1;
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
}
