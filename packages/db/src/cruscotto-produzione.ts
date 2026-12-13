/**
 * F-245 (corsia A): conteggi del cruscotto di produzione della sede. Query dentro `withTenant`
 * (RLS del tenant e `sede_scope`); la sede è sempre filtrata in modo esplicito. `dal` è il primo
 * giorno della finestra (fuso Europe/Rome, calcolato dall'api).
 */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

export async function indicatoriProduzione(tx: Tx, sedeId: string, dal: string) {
  const [r] = await tx.execute<{
    prodotti_attivi: number;
    lotti_prodotti: number;
    spedizioni: number;
    richiami_aperti: number;
    lotti_bloccati: number;
  }>(sql`
    select
      (select count(*) from ricetta where attiva and tipo = 'prodotto')::int as prodotti_attivi,
      (select count(*) from lotto_produzione
        where sede_id = ${sedeId} and prodotto_il >= ${dal}::date)::int as lotti_prodotti,
      (select count(*) from spedizione
        where sede_id = ${sedeId} and spedita_il >= ${dal}::date)::int as spedizioni,
      (select count(*) from richiamo
        where sede_id = ${sedeId} and chiuso_il is null
          and tipo in ('ritiro', 'richiamo'))::int as richiami_aperti,
      ((select count(*) from lotto_produzione
          where sede_id = ${sedeId} and stato in ('bloccato', 'richiamato'))
        + (select count(*) from lotto_blocco b join lotto l on l.id = b.lotto_id
          where b.sede_id = ${sedeId} and l.esaurito_il is null))::int as lotti_bloccati`);
  return {
    prodottiAttivi: r?.prodotti_attivi ?? 0,
    lottiProdotti: r?.lotti_prodotti ?? 0,
    spedizioni: r?.spedizioni ?? 0,
    richiamiAperti: r?.richiami_aperti ?? 0,
    lottiBloccati: r?.lotti_bloccati ?? 0,
  };
}

/** Lotti prodotti per giorno dal giorno `dal` (solo i giorni con almeno un lotto). */
export async function lottiProdottiAlGiorno(tx: Tx, sedeId: string, dal: string) {
  const righe = await tx.execute<{ giorno: string; lotti: number }>(sql`
    select to_char(prodotto_il, 'YYYY-MM-DD') as giorno, count(*)::int as lotti
    from lotto_produzione
    where sede_id = ${sedeId} and prodotto_il >= ${dal}::date
    group by prodotto_il
    order by prodotto_il`);
  return [...righe];
}
