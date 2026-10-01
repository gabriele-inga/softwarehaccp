/** Sintesi di un'azienda per "I miei clienti" (F-023): dentro `withTenant`, nell'ambito sedi. */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

export interface SintesiCliente {
  sedi: number;
  punti: number;
  puntiDaConfigurare: number;
  ncAperte: number;
}

export async function sintesiCliente(tx: Tx): Promise<SintesiCliente> {
  const [r] = await tx.execute<{ sedi: number; punti: number; incompleti: number; nc: number }>(sql`
    select
      (select count(*)::int from sede where archiviata_il is null) as sedi,
      (select count(*)::int from punto_controllo where attivo) as punti,
      (select count(*)::int from punto_controllo where attivo and not configurato) as incompleti,
      (select count(*)::int from non_conformita
        where stato not in ('chiusa', 'annullata')) as nc`);
  return {
    sedi: r?.sedi ?? 0,
    punti: r?.punti ?? 0,
    puntiDaConfigurare: r?.incompleti ?? 0,
    ncAperte: r?.nc ?? 0,
  };
}
