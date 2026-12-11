/**
 * F-229: conteggi dei registri di una sede per la preparazione al controllo, dentro `withTenant`
 * (RLS tenant + sede). Solo numeri sui controlli configurati: nessun giudizio di conformità.
 */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

export interface RegistriAutovalutazione {
  /** Per tipo di modello (F-026): punti attivi, controlli mancati e registrazioni nel periodo. */
  perTipo: Record<string, { punti: number; mancati: number; registrazioni: number }>;
  /** Punti attivi con limiti/frequenza ancora di esempio (F-039). */
  puntiValoriEsempio: number;
  /** Voci del piano pulizie con punto attivo, e quante senza prodotto indicato. */
  vociPulizie: number;
  vociPulizieSenzaProdotto: number;
}

/** Periodo [da, adesso]: stessa definizione di controlli mancati del cruscotto (F-072). */
export async function registriAutovalutazione(
  tx: Tx,
  sedeId: string,
  da: Date,
  adesso: Date,
): Promise<RegistriAutovalutazione> {
  const daIso = da.toISOString();
  const oraIso = adesso.toISOString();
  const punti = await tx.execute<{ tipo: string; punti: number; esempio: number }>(sql`
    select m.tipo, count(*)::int as punti,
           count(*) filter (where p.valori_esempio)::int as esempio
      from punto_controllo p
      join modello_registro m on m.id = p.modello_id
     where p.sede_id = ${sedeId} and p.attivo
     group by m.tipo`);
  const mancati = await tx.execute<{ tipo: string; n: number }>(sql`
    select m.tipo, count(*)::int as n
      from controllo_atteso c
      join punto_controllo p on p.id = c.punto_controllo_id
      join modello_registro m on m.id = p.modello_id
     where c.sede_id = ${sedeId}
       and c.finestra_inizio >= ${daIso}::timestamptz
       and c.finestra_inizio <= ${oraIso}::timestamptz
       and (c.stato = 'mancato' or (c.stato = 'atteso' and c.finestra_fine <= ${oraIso}::timestamptz))
     group by m.tipo`);
  const registrazioni = await tx.execute<{ tipo: string; n: number }>(sql`
    select m.tipo, count(*)::int as n
      from registrazione r
      join modello_registro m on m.id = r.modello_id
     where r.sede_id = ${sedeId}
       and r.eseguita_il >= ${daIso}::timestamptz and r.eseguita_il < ${oraIso}::timestamptz
       and not exists (select 1 from registrazione c where c.sostituisce_id = r.id)
     group by m.tipo`);
  const [pulizie] = await tx.execute<{ voci: number; senza: number }>(sql`
    select count(*)::int as voci,
           count(*) filter (where coalesce(btrim(v.prodotto), '') = '')::int as senza
      from voce_piano_pulizie v
      join punto_controllo p on p.id = v.punto_controllo_id
     where v.sede_id = ${sedeId} and p.attivo`);

  const perTipo: RegistriAutovalutazione['perTipo'] = {};
  const di = (tipo: string) => (perTipo[tipo] ??= { punti: 0, mancati: 0, registrazioni: 0 });
  let puntiValoriEsempio = 0;
  for (const r of punti) {
    di(r.tipo).punti = r.punti;
    puntiValoriEsempio += r.esempio;
  }
  for (const r of mancati) di(r.tipo).mancati = r.n;
  for (const r of registrazioni) di(r.tipo).registrazioni = r.n;
  return {
    perTipo,
    puntiValoriEsempio,
    vociPulizie: pulizie?.voci ?? 0,
    vociPulizieSenzaProdotto: pulizie?.senza ?? 0,
  };
}
