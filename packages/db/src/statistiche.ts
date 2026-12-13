/**
 * F-208 (corsia A): statistiche della sede su un periodo di date (fuso Europe/Rome). Query dentro
 * `withTenant` (RLS del tenant e `sede_scope`); la sede è sempre filtrata in modo esplicito. I
 * valori in euro li calcola l'api con `packages/shared/src/statistiche.ts` dai costi dei lotti.
 */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

/** Limite tecnico delle righe lette per una statistica. */
const LIMITE = 5000;

interface Periodo {
  sedeId: string;
  dal: string;
  al: string;
}

const nelPeriodo = (col: ReturnType<typeof sql>, p: Periodo) =>
  sql`${col} between ${p.dal}::date and ${p.al}::date`;
const giornoRoma = (col: string) => sql.raw(`(${col} at time zone 'Europe/Rome')::date`);

/** Lotti prodotti nel periodo, per prodotto e unità. */
export async function produzioneNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{
    prodotto: string;
    unita: string;
    lotti: number;
    quantita: number;
    bloccati: number;
  }>(sql`
    select r.nome as prodotto, lp.unita, count(*)::int as lotti,
      sum(lp.quantita)::float8 as quantita,
      count(*) filter (where lp.stato in ('bloccato', 'richiamato'))::int as bloccati
    from lotto_produzione lp
    join ricetta r on r.id = lp.ricetta_id
    where lp.sede_id = ${p.sedeId} and ${nelPeriodo(sql.raw('lp.prodotto_il'), p)}
    group by r.nome, lp.unita
    order by r.nome, lp.unita
    limit ${LIMITE}`);
  return [...righe];
}

/** Consumi di lotti ricevuti nei lotti prodotti nel periodo, con il costo del lotto. */
export async function consumiNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{
    materia: string;
    lotto_id: string;
    quantita: number;
    unita: string | null;
    costo_unitario: number | null;
    unita_costo: string | null;
  }>(sql`
    select m.nome as materia, l.id as lotto_id, c.quantita::float8 as quantita, l.unita,
      lc.costo_unitario::float8 as costo_unitario, lc.unita as unita_costo
    from lotto_produzione_consumo c
    join lotto_produzione lp on lp.id = c.lotto_produzione_id
    join lotto l on l.id = c.lotto_id
    join materia_prima m on m.id = l.materia_prima_id
    left join lotto_costo lc on lc.lotto_id = l.id
    where lp.sede_id = ${p.sedeId} and ${nelPeriodo(sql.raw('lp.prodotto_il'), p)}
    order by m.nome
    limit ${LIMITE}`);
  return [...righe];
}

/** Lotti ricevuti nel periodo con fornitore, consegna, esito e costo. */
export async function lottiRicevutiNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{
    fornitore: string | null;
    registrazione_id: string | null;
    quantita: number | null;
    unita: string | null;
    costo_unitario: number | null;
    unita_costo: string | null;
    respinto: boolean;
  }>(sql`
    select f.ragione_sociale as fornitore, l.registrazione_id, l.quantita::float8 as quantita,
      l.unita, lc.costo_unitario::float8 as costo_unitario, lc.unita as unita_costo,
      exists (select 1 from registrazione r
        where r.id = l.registrazione_id and r.esito = 'non_conforme') as respinto
    from lotto l
    left join fornitore f on f.id = l.fornitore_id
    left join lotto_costo lc on lc.lotto_id = l.id
    where l.sede_id = ${p.sedeId} and ${nelPeriodo(giornoRoma('l.ricevuto_il'), p)}
    order by f.ragione_sociale nulls last
    limit ${LIMITE}`);
  return [...righe];
}

/** Non conformità collegate alle consegne (con lotti) del periodo, per fornitore. */
export async function ncFornitoriNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{ fornitore: string | null; nc: number }>(sql`
    select f.ragione_sociale as fornitore, count(distinct nc.id)::int as nc
    from non_conformita nc
    join lotto l on l.registrazione_id = nc.registrazione_id
    left join fornitore f on f.id = l.fornitore_id
    where l.sede_id = ${p.sedeId} and nc.sede_id = ${p.sedeId}
      and ${nelPeriodo(giornoRoma('l.ricevuto_il'), p)}
    group by f.ragione_sociale`);
  return [...righe];
}

/** Spedizioni del periodo per cliente e unità. */
export async function clientiNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{
    cliente: string;
    unita: string;
    spedizioni: number;
    lotti: number;
    quantita: number;
  }>(sql`
    select c.ragione_sociale as cliente, lp.unita, count(distinct s.id)::int as spedizioni,
      count(distinct sr.lotto_produzione_id)::int as lotti, sum(sr.quantita)::float8 as quantita
    from spedizione s
    join cliente c on c.id = s.cliente_id
    join spedizione_riga sr on sr.spedizione_id = s.id
    join lotto_produzione lp on lp.id = sr.lotto_produzione_id
    where s.sede_id = ${p.sedeId} and ${nelPeriodo(sql.raw('s.spedita_il'), p)}
    group by c.ragione_sociale, lp.unita
    order by c.ragione_sociale, lp.unita
    limit ${LIMITE}`);
  return [...righe];
}

/** Richiami, ritiri e simulazioni aperti nel periodo. */
export async function richiamiNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{
    aperto_il: string | Date;
    chiuso_il: string | Date | null;
    tipo: string;
    origine_codice: string;
    motivo: string;
    lotti_bloccati: number;
  }>(sql`
    select aperto_il, chiuso_il, tipo, origine_codice, motivo, lotti_bloccati
    from richiamo
    where sede_id = ${p.sedeId} and ${nelPeriodo(giornoRoma('aperto_il'), p)}
    order by aperto_il
    limit ${LIMITE}`);
  return [...righe].map((r) => ({
    apertoIl: new Date(r.aperto_il),
    chiusoIl: r.chiuso_il ? new Date(r.chiuso_il) : null,
    tipo: r.tipo,
    origineCodice: r.origine_codice,
    motivo: r.motivo,
    lottiBloccati: r.lotti_bloccati,
  }));
}

/** Lotti prodotti nel periodo (per il costo effettivo), dal più vecchio. */
export async function lottiProdottiNelPeriodo(tx: Tx, p: Periodo) {
  const righe = await tx.execute<{
    id: string;
    codice: string;
    prodotto: string;
    prodotto_il: string;
    quantita: number;
    unita: string;
  }>(sql`
    select lp.id, lp.codice, r.nome as prodotto, lp.prodotto_il::text as prodotto_il,
      lp.quantita::float8 as quantita, lp.unita
    from lotto_produzione lp
    join ricetta r on r.id = lp.ricetta_id
    where lp.sede_id = ${p.sedeId} and ${nelPeriodo(sql.raw('lp.prodotto_il'), p)}
    order by lp.prodotto_il, lp.codice
    limit 1000`);
  return [...righe];
}
