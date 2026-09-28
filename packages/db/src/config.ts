import { z } from 'zod';

const urlPostgres = z
  .string()
  .url()
  .refine((u) => /^postgres(ql)?:\/\//.test(u), 'deve iniziare con postgres:// o postgresql://');

const schemaEnv = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: urlPostgres,
  DATABASE_URL_TEST: urlPostgres.optional(),
});

export interface ConfigDb {
  /** URL del database da usare nell'ambiente corrente (in `test` è quello dei test). */
  url: string;
}

/** Legge e valida la configurazione del database dalle variabili d'ambiente. */
export function leggiConfigDb(env: Record<string, string | undefined> = process.env): ConfigDb {
  const risultato = schemaEnv.safeParse(env);
  if (!risultato.success) {
    const dettagli = risultato.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Configurazione database non valida — ${dettagli}`);
  }
  const { NODE_ENV, DATABASE_URL, DATABASE_URL_TEST } = risultato.data;
  if (NODE_ENV === 'test') {
    if (!DATABASE_URL_TEST) {
      throw new Error('Configurazione database non valida — DATABASE_URL_TEST mancante in test');
    }
    return { url: DATABASE_URL_TEST };
  }
  return { url: DATABASE_URL };
}
