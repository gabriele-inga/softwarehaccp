/**
 * F-358: che cosa è cambiato, letto dal registro. Il numero è il `progressivo`: il database lo
 * assegna con un blocco che dura fino alla fine della transazione, quindi segue l'ordine dei
 * salvataggi e un cambio non può comparire dopo con un numero più basso.
 */
import type { Sql } from '../contesto.js';
import { NOVITA, type ParteNovita } from '../registro/voci.js';

/** Oltre questa distanza non si guarda che cosa è cambiato: la pagina rilegge tutto. */
export const RIGHE_MASSIME = 1_000;
/** Lo stesso se le parti da rileggere sono più di così. */
export const PARTI_MASSIME = 50;

export interface Novita {
  numero: number;
  tutto: boolean;
  /** Solo identificativi: mai nomi, testi o chi ha cambiato. */
  parti: { parte: ParteNovita; aziendaId: string | null }[];
}

/** Ultimo numero del registro, 0 se è vuoto. */
export async function ultimoNumero(sql: Sql): Promise<number> {
  const [r] = await sql<{ numero: string }[]>`
    select coalesce(max(progressivo), 0) as numero from crm.registro`;
  return Number(r?.numero ?? 0);
}

/**
 * Novità dopo il numero `dopo`. Una query sola: legge al massimo `RIGHE_MASSIME` righe
 * sull'indice di `progressivo`, prima di scegliere quelle che contano, quante che siano in tutto.
 */
export async function novitaDopo(sql: Sql, dopo: number): Promise<Novita> {
  const righe = await sql<
    {
      numero: string;
      azione: string | null;
      azienda_id: string | null;
      con_esito: boolean | null;
    }[]
  >`
    with testa as (select coalesce(max(progressivo), 0) as numero from crm.registro)
    select t.numero, n.azione, n.azienda_id, n.con_esito
    from testa t left join lateral (
      select r.azione, r.esito, r.azienda_id,
        r.dettagli @> '{"conEsito": true}'::jsonb as con_esito
      from crm.registro r
      where r.progressivo > ${dopo} and t.numero - ${dopo}::bigint <= ${RIGHE_MASSIME}
      order by r.progressivo limit ${RIGHE_MASSIME}
    ) n on n.esito = 'ok' and n.azione = any(${Object.keys(NOVITA)})`;
  const numero = Number(righe[0]?.numero ?? 0);
  const rileggiTutto: Novita = { numero, tutto: true, parti: [] };
  // Più alto dell'ultimo: il database è stato ripristinato da una copia.
  if (dopo > numero || numero - dopo > RIGHE_MASSIME) return rileggiTutto;

  const parti = new Map<string, Novita['parti'][number]>();
  const aggiungi = (parte: ParteNovita, aziendaId: string | null) =>
    parti.set(`${parte} ${aziendaId ?? ''}`, { parte, aziendaId });
  for (const r of righe) {
    const parte = r.azione === null ? undefined : NOVITA[r.azione];
    if (!parte) continue;
    aggiungi(parte, r.azienda_id);
    if (r.azione === 'promemoria.completato' && r.con_esito) aggiungi('note', r.azienda_id);
  }
  if (parti.size > PARTI_MASSIME) return rileggiTutto;
  return { numero, tutto: false, parti: [...parti.values()] };
}
