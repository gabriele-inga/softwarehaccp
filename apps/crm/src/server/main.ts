/**
 * F-343: avvio del servizio del CRM. Configurazione solo dall'ambiente (in produzione il file
 * `/etc/haccp/crm.env`, letto da systemd): nessun `.env` del repository. Ascolta solo su un
 * indirizzo locale; prima di ascoltare controlla con quale ruolo è collegato al database (S-39).
 */
import { crm } from '@haccp/db';
import { creaApp } from './app.js';
import { leggiConfigCrm } from './config.js';
import { opzioniLog } from './log.js';

let config;
try {
  config = leggiConfigCrm();
} catch (e) {
  // Il messaggio dice il nome della variabile, mai il valore.
  console.error(e instanceof Error ? e.message : 'Configurazione del CRM non valida');
  process.exit(1);
}

const sql = crm.creaConnessioneCrm(config.dbUrl, { max: 6 });
try {
  await crm.verificaRuoloCrm(sql, crm.RUOLI_CRM.app);
} catch (e) {
  const codice = (e as { code?: unknown } | null)?.code;
  console.error(
    typeof codice === 'string'
      ? `Il CRM non riesce a collegarsi al database (${codice})`
      : e instanceof Error
        ? e.message
        : 'Il CRM non riesce a collegarsi al database',
  );
  await sql.end({ timeout: 5 }).catch(() => undefined);
  process.exit(1);
}

const app = creaApp({ config, sql, fastify: opzioniLog(config.livelloLog) });

try {
  await app.listen({ host: config.host, port: config.porta });
} catch (errore) {
  app.log.error(errore);
  await sql.end({ timeout: 5 });
  process.exit(1);
}

if (config.cartellaAncore === null) {
  app.log.warn('CRM_ANCORE_DIR manca: la testa del registro non viene salvata fuori dal database');
}
app.pianificatore.avvia();

let inChiusura = false;
for (const segnale of ['SIGINT', 'SIGTERM'] as const) {
  process.once(segnale, () => {
    if (inChiusura) return;
    inChiusura = true;
    void app
      .close()
      .then(() => app.avvisi.finiti())
      .then(() => sql.end({ timeout: 5 }))
      .then(() => process.exit(0));
  });
}
