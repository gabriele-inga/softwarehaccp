import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export type Db = PostgresJsDatabase<typeof schema>;
/** Transazione Drizzle: è l'unico handle passato ai repo (sempre dentro withTenant/withUtente). */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface ConnessioneDb {
  db: Db;
  chiudi: () => Promise<void>;
}

/** Apre un pool verso il DB con il ruolo applicativo (`app_user`, soggetto a RLS). */
export function creaDb(url: string, opzioni: { max?: number } = {}): ConnessioneDb {
  const client = postgres(url, { max: opzioni.max ?? 10, onnotice: () => undefined });
  return {
    db: drizzle(client, { schema }),
    chiudi: () => client.end({ timeout: 5 }),
  };
}
