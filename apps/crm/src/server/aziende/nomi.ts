import type { Sql } from '../contesto.js';

/** Nomi di adesso delle aziende date; chi non esiste più non c'è. */
export async function nomiAziende(sql: Sql, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const righe = await sql<{ id: string; nome: string }[]>`
    select a.azienda_id as id, a.ragione_sociale as nome
    from unnest(${ids}::uuid[]) as u(id), lateral crm_lettura.aziende(u.id) as a`;
  return new Map(righe.map((r) => [r.id, r.nome]));
}
