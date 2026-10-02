/** Sintesi di un'azienda per "I miei clienti" (F-023): dentro `withTenant`, nell'ambito sedi. */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

export interface SintesiCliente {
  sedi: number;
  punti: number;
  puntiDaConfigurare: number;
  ncAperte: number;
  /** F-075: controlli mancati negli ultimi 7 giorni. */
  mancati: number;
  /** F-075: documenti, attestati e manutenzioni scaduti o nel preavviso. */
  scadenze: number;
}

export async function sintesiCliente(tx: Tx): Promise<SintesiCliente> {
  const [r] = await tx.execute<{
    sedi: number;
    punti: number;
    incompleti: number;
    nc: number;
    mancati: number;
    scadenze: number;
  }>(sql`
    select
      (select count(*)::int from sede where archiviata_il is null) as sedi,
      (select count(*)::int from punto_controllo where attivo) as punti,
      (select count(*)::int from punto_controllo where attivo and not configurato) as incompleti,
      (select count(*)::int from non_conformita
        where stato not in ('chiusa', 'annullata')) as nc,
      (select count(*)::int from controllo_atteso
        where finestra_inizio >= now() - interval '7 days'
          and (stato = 'mancato' or (stato = 'atteso' and finestra_fine <= now()))) as mancati,
      (select count(*)::int from documento d join categoria_documento c on c.id = d.categoria_id
        where d.stato = 'attivo' and d.scadenza is not null
          and d.scadenza <= (now() at time zone 'Europe/Rome')::date
            + coalesce(c.preavviso_scadenza_giorni, 0))
      + (select count(*)::int from attestato_formazione a join addetto x on x.id = a.addetto_id
        where a.attivo and x.attivo and a.scade_il is not null
          and a.scade_il <= (now() at time zone 'Europe/Rome')::date + coalesce(a.preavviso_giorni, 0))
      + (select count(*)::int from manutenzione_piano p join attrezzatura t on t.id = p.attrezzatura_id
        where p.attivo and t.attiva
          and p.prossima_il <= (now() at time zone 'Europe/Rome')::date
            + coalesce(p.preavviso_giorni, 0)) as scadenze`);
  return {
    sedi: r?.sedi ?? 0,
    punti: r?.punti ?? 0,
    puntiDaConfigurare: r?.incompleti ?? 0,
    ncAperte: r?.nc ?? 0,
    mancati: r?.mancati ?? 0,
    scadenze: r?.scadenze ?? 0,
  };
}
