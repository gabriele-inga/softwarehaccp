/**
 * F-080: tabelle dell'azienda per l'export completo. Si leggono nel contesto del tenant (la RLS
 * limita le righe); le colonne con segreti (hash di PIN, token, password, codici) non escono mai.
 */
import { and, eq, ne, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { file, firma, puntoControllo, registrazione } from './schema.js';

/** Colonne mai esportate: hash di PIN e codici, token, password, segreti. */
export const COLONNE_SEGRETE = /(^|_)(pin_hash|token|token_hash|codice_hash|password|segreto)/;

export interface TabellaTenant {
  nome: string;
  colonne: string[];
}

/** Tabelle con `tenant_id` (più `tenant`), con le colonne esportabili in ordine. */
export async function tabelleDelTenant(tx: Tx): Promise<TabellaTenant[]> {
  const righe = await tx.execute<{ tabella: string; colonna: string }>(sql`
    select c.table_name as tabella, c.column_name as colonna
    from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and (c.table_name = 'tenant' or exists (
        select 1 from information_schema.columns k
        where k.table_schema = 'public' and k.table_name = c.table_name and k.column_name = 'tenant_id'))
    order by c.table_name, c.ordinal_position`);
  const tabelle = new Map<string, string[]>();
  for (const r of righe) {
    if (COLONNE_SEGRETE.test(r.colonna)) continue;
    tabelle.set(r.tabella, [...(tabelle.get(r.tabella) ?? []), r.colonna]);
  }
  return [...tabelle].map(([nome, colonne]) => ({ nome, colonne }));
}

/** Righe della tabella visibili nel contesto, nell'ordine della prima colonna. */
export async function righeTabella(tx: Tx, t: TabellaTenant): Promise<Record<string, unknown>[]> {
  const colonne = sql.join(
    t.colonne.map((c) => sql.identifier(c)),
    sql`, `,
  );
  const righe = await tx.execute<Record<string, unknown>>(
    sql`select ${colonne} from ${sql.identifier(t.nome)} order by 1`,
  );
  return [...righe];
}

/** File caricati dell'azienda, escluse le esportazioni stesse. */
export function fileDaEsportare(tx: Tx) {
  return tx
    .select()
    .from(file)
    .where(and(eq(file.stato, 'caricato'), ne(file.funzionalita, 'export')))
    .orderBy(file.creatoIl);
}

/** F-080: registrazioni eseguite dall'utente nel tenant del contesto (dati personali). */
export function registrazioniDiUtente(tx: Tx, utenteId: string) {
  return tx
    .select({
      id: registrazione.id,
      eseguitaIl: registrazione.eseguitaIl,
      punto: puntoControllo.nome,
      esito: registrazione.esito,
      versione: registrazione.versione,
    })
    .from(registrazione)
    .innerJoin(puntoControllo, eq(puntoControllo.id, registrazione.puntoControlloId))
    .where(eq(registrazione.eseguitaDa, utenteId))
    .orderBy(registrazione.eseguitaIl)
    .limit(50_000);
}

/** F-080: firme apposte dall'utente nel tenant del contesto. */
export function firmeDiUtente(tx: Tx, utenteId: string) {
  return tx
    .select({
      entitaTipo: firma.entitaTipo,
      entitaId: firma.entitaId,
      azione: firma.azione,
      firmataIl: firma.firmataIl,
      metodo: firma.metodo,
    })
    .from(firma)
    .where(eq(firma.utenteId, utenteId))
    .orderBy(firma.firmataIl);
}
