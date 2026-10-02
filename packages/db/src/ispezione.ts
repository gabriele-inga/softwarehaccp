/** F-148: riepiloghi per la modalità ispezione, dentro `withTenant` (RLS su sede in ambito). */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

/**
 * Registrazioni del periodo per punto di controllo (solo l'ultima versione di ogni
 * registrazione: le correzioni sostituiscono l'originale).
 */
export async function riepilogoRegistri(tx: Tx, sedeId: string, da: Date, a: Date) {
  const righe = await tx.execute<{
    punto_id: string;
    punto: string;
    registro: string;
    numero: number;
    non_conformi: number;
    ultima: string | Date;
  }>(sql`
    select r.punto_controllo_id as punto_id, p.nome as punto, m.nome as registro,
           count(*)::int as numero,
           count(*) filter (where r.esito = 'non_conforme')::int as non_conformi,
           max(r.eseguita_il) as ultima
      from registrazione r
      join punto_controllo p on p.id = r.punto_controllo_id
      join modello_registro m on m.id = r.modello_id
     where r.sede_id = ${sedeId}
       and r.eseguita_il >= ${da.toISOString()} and r.eseguita_il < ${a.toISOString()}
       and not exists (select 1 from registrazione c where c.sostituisce_id = r.id)
     group by r.punto_controllo_id, p.nome, m.nome
     order by m.nome, p.nome`);
  return [...righe].map((r) => ({
    puntoId: r.punto_id,
    punto: r.punto,
    registro: r.registro,
    numero: r.numero,
    nonConformi: r.non_conformi,
    ultima: new Date(r.ultima),
  }));
}
