/**
 * F-236: `pnpm --filter @haccp/api ops:sblocca-codice -- --email <email> --operatore "<nome>"`.
 * Solo per l'operatore della piattaforma, dopo la verifica dell'identità fuori banda. Se la
 * password potrebbe essere nota ad altri, l'utente la reimposta con il recupero password.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { creaDb } from '@haccp/db';
import { sbloccoAssistitoCodiceEmail } from '../auth/codice-email/sblocco.js';
import { leggiConfigApi } from '../config.js';

const fileEnv = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (process.env.HACCP_ENV_FILE !== '0' && existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const { values } = parseArgs({
  options: { email: { type: 'string' }, operatore: { type: 'string' } },
});
if (!values.email || !values.operatore) {
  console.error('Uso: ops:sblocca-codice -- --email <email> --operatore "<nome dell’operatore>"');
  process.exit(2);
}
const config = leggiConfigApi();
const { db, chiudi } = creaDb(config.dbUrl);
try {
  const esito = await sbloccoAssistitoCodiceEmail(db, {
    email: values.email,
    operatore: values.operatore,
  });
  if (!esito) {
    console.error('Nessun utente con questa email.');
    process.exitCode = 1;
  } else {
    console.log(
      `Verifica con codice via email sbloccata: sfide annullate ${String(esito.sfideAnnullate)}; al prossimo accesso riceverà un nuovo codice.`,
    );
  }
} finally {
  await chiudi();
}
