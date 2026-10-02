/**
 * F-124: `pnpm --filter @haccp/api ops:accessi -- --email <email> [--limite 100]`.
 * Solo per l'operatore della piattaforma: tutti gli eventi di accesso di un indirizzo, compresi
 * i tentativi falliti con l'email digitata (fuori dalle rotte delle aziende).
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { accessiOperatore, creaDb, UTENTE_SISTEMA, withUtente } from '@haccp/db';
import { leggiConfigApi } from '../config.js';

const fileEnv = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (process.env.HACCP_ENV_FILE !== '0' && existsSync(fileEnv)) process.loadEnvFile(fileEnv);

const { values } = parseArgs({
  options: { email: { type: 'string' }, limite: { type: 'string', default: '100' } },
});
const limite = Number(values.limite);
if (!values.email || !Number.isInteger(limite) || limite < 1) {
  console.error('Uso: ops:accessi -- --email <email> [--limite 100]');
  process.exit(2);
}
const config = leggiConfigApi();
const { db, chiudi } = creaDb(config.dbUrl);
try {
  const righe = await withUtente(db, UTENTE_SISTEMA, (tx) =>
    accessiOperatore(tx, values.email ?? '', limite),
  );
  if (righe.length === 0) console.log('Nessun evento per questo indirizzo.');
  for (const r of righe) {
    console.log(
      [r.il, r.azione, r.email ?? '-', r.ip ?? '-', r.operatore ?? '', r.userAgent ?? '']
        .join('\t')
        .trimEnd(),
    );
  }
} finally {
  await chiudi();
}
