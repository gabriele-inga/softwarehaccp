/**
 * F-206: albero di tracciabilità dei lotti (a monte e a valle, più livelli) fino ai clienti,
 * dentro `withTenant`: la RLS limita tutto alle sedi in ambito. Si appoggia ai consumi dei lotti
 * di produzione (F-204), alle spedizioni (F-205) e alle preparazioni (F-143).
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { lottoProduzione } from './schema.js';

/** Massima profondità seguita (difesa contro catene anomale). */
const PROFONDITA = 20;

const comeLike = (q: string) => `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

/** Ricerca dei lotti della sede per codice (anche interno, F-240), materia prima, fornitore o prodotto. */
export async function cercaLottiTracciabili(tx: Tx, sedeId: string, q: string) {
  const like = comeLike(q);
  const materia = await tx.execute<{
    id: string;
    codice: string;
    materia: string;
    fornitore: string | null;
    ricevuto_il: string | Date;
    scadenza: string | null;
    esaurito_il: string | Date | null;
    bloccato_il: string | Date | null;
  }>(sql`
    select l.id, l.codice, mp.nome as materia, f.ragione_sociale as fornitore, l.ricevuto_il,
           l.scadenza::text as scadenza, l.esaurito_il, b.bloccato_il
      from lotto l
      join materia_prima mp on mp.id = l.materia_prima_id
      left join fornitore f on f.id = l.fornitore_id
      left join lotto_blocco b on b.lotto_id = l.id
      left join lotto_interno li on li.lotto_id = l.id
     where l.sede_id = ${sedeId}
       and (l.codice ilike ${like} or li.codice ilike ${like} or mp.nome ilike ${like}
            or f.ragione_sociale ilike ${like})
     order by l.ricevuto_il desc
     limit 30`);
  const produzione = await tx.execute<{
    id: string;
    codice: string;
    prodotto: string;
    prodotto_il: string;
    scadenza: string | null;
    stato: string;
  }>(sql`
    select lp.id, lp.codice, r.nome as prodotto, lp.prodotto_il::text as prodotto_il,
           lp.scadenza::text as scadenza, lp.stato
      from lotto_produzione lp
      join ricetta r on r.id = lp.ricetta_id
     where lp.sede_id = ${sedeId} and (lp.codice ilike ${like} or r.nome ilike ${like})
     order by lp.prodotto_il desc, lp.creato_il desc
     limit 30`);
  return {
    lottiMateria: [...materia].map((r) => ({
      id: r.id,
      codice: r.codice,
      materia: r.materia,
      fornitore: r.fornitore,
      ricevutoIl: new Date(r.ricevuto_il),
      scadenza: r.scadenza,
      stato: statoMateria(r.esaurito_il, r.bloccato_il),
    })),
    lottiProduzione: [...produzione].map((r) => ({
      id: r.id,
      codice: r.codice,
      prodotto: r.prodotto,
      prodottoIl: r.prodotto_il,
      scadenza: r.scadenza,
      stato: r.stato,
    })),
  };
}

export function statoMateria(
  esauritoIl: unknown,
  bloccatoIl: unknown,
): 'bloccato' | 'esaurito' | 'in_giacenza' {
  if (bloccatoIl !== null) return 'bloccato';
  return esauritoIl !== null ? 'esaurito' : 'in_giacenza';
}

/** Dati dell'origine: un lotto ricevuto della sede. */
export async function origineMateria(tx: Tx, sedeId: string, lottoId: string) {
  const [r] = await tx.execute<{
    id: string;
    codice: string;
    materia: string;
    fornitore: string | null;
    ricevuto_il: string | Date;
    scadenza: string | null;
    esaurito_il: string | Date | null;
    bloccato_il: string | Date | null;
  }>(sql`
    select l.id, l.codice, mp.nome as materia, f.ragione_sociale as fornitore, l.ricevuto_il,
           l.scadenza::text as scadenza, l.esaurito_il, b.bloccato_il
      from lotto l
      join materia_prima mp on mp.id = l.materia_prima_id
      left join fornitore f on f.id = l.fornitore_id
      left join lotto_blocco b on b.lotto_id = l.id
     where l.id = ${lottoId} and l.sede_id = ${sedeId}`);
  if (!r) return null;
  return {
    id: r.id,
    codice: r.codice,
    nome: r.materia,
    fornitore: r.fornitore,
    data: new Date(r.ricevuto_il).toISOString(),
    scadenza: r.scadenza,
    stato: statoMateria(r.esaurito_il, r.bloccato_il),
  };
}

/** Dati dell'origine: un lotto di produzione della sede. */
export async function origineProduzione(tx: Tx, sedeId: string, id: string) {
  const [r] = await tx.execute<{
    id: string;
    codice: string;
    prodotto: string;
    prodotto_il: string;
    scadenza: string | null;
    stato: string;
  }>(sql`
    select lp.id, lp.codice, r.nome as prodotto, lp.prodotto_il::text as prodotto_il,
           lp.scadenza::text as scadenza, lp.stato
      from lotto_produzione lp join ricetta r on r.id = lp.ricetta_id
     where lp.id = ${id} and lp.sede_id = ${sedeId}`);
  if (!r) return null;
  return {
    id: r.id,
    codice: r.codice,
    nome: r.prodotto,
    fornitore: null,
    data: r.prodotto_il,
    scadenza: r.scadenza,
    stato: r.stato,
  };
}

/**
 * A valle: lotti di produzione che hanno consumato l'origine, anche attraverso semilavorati.
 * Un lotto raggiunto da più strade compare una volta, al livello più vicino.
 */
export async function lottiAValle(
  tx: Tx,
  origine: { lottoId: string } | { lottoProduzioneId: string },
) {
  const inizio =
    'lottoId' in origine
      ? sql`c.lotto_id = ${origine.lottoId}`
      : sql`c.da_lotto_produzione_id = ${origine.lottoProduzioneId}`;
  const righe = await tx.execute<{
    id: string;
    padre_id: string;
    livello: number;
    quantita: string;
    codice: string;
    prodotto: string;
    prodotto_il: string;
    scadenza: string | null;
    stato: string;
  }>(sql`
    with recursive valle(id, padre_id, livello, quantita) as (
      select c.lotto_produzione_id, coalesce(c.lotto_id, c.da_lotto_produzione_id), 1, c.quantita
        from lotto_produzione_consumo c where ${inizio}
      union
      select c.lotto_produzione_id, c.da_lotto_produzione_id, v.livello + 1, c.quantita
        from lotto_produzione_consumo c join valle v on c.da_lotto_produzione_id = v.id
       where v.livello < ${PROFONDITA}
    )
    select distinct on (v.id) v.id, v.padre_id, v.livello::int as livello,
           v.quantita::text as quantita, lp.codice, r.nome as prodotto,
           lp.prodotto_il::text as prodotto_il, lp.scadenza::text as scadenza, lp.stato
      from valle v
      join lotto_produzione lp on lp.id = v.id
      join ricetta r on r.id = lp.ricetta_id
     order by v.id, v.livello`);
  return [...righe]
    .map((r) => ({
      id: r.id,
      padreId: r.padre_id,
      livello: r.livello,
      codice: r.codice,
      prodotto: r.prodotto,
      prodottoIl: r.prodotto_il,
      scadenza: r.scadenza,
      quantitaUsata: Number(r.quantita),
      stato: r.stato,
    }))
    .sort((a, b) => a.livello - b.livello || a.prodottoIl.localeCompare(b.prodottoIl));
}

/** A monte di un lotto di produzione: lotti consumati, con i semilavorati espansi. */
export async function lottiAMonte(tx: Tx, lottoProduzioneId: string) {
  const righe = await tx.execute<{
    lotto_id: string | null;
    da_id: string | null;
    padre_id: string;
    livello: number;
    quantita: string;
    codice: string;
    nome: string;
    fornitore: string | null;
    ricevuto_il: string | Date | null;
    scadenza: string | null;
    unita: string | null;
    stato: string;
  }>(sql`
    with recursive monte(lotto_id, da_id, padre_id, livello, quantita) as (
      select c.lotto_id, c.da_lotto_produzione_id, c.lotto_produzione_id, 1, c.quantita
        from lotto_produzione_consumo c where c.lotto_produzione_id = ${lottoProduzioneId}
      union
      select c.lotto_id, c.da_lotto_produzione_id, c.lotto_produzione_id, m.livello + 1, c.quantita
        from lotto_produzione_consumo c join monte m on c.lotto_produzione_id = m.da_id
       where m.livello < ${PROFONDITA}
    )
    select m.lotto_id, m.da_id, m.padre_id, m.livello::int as livello, m.quantita::text as quantita,
           coalesce(l.codice, lp.codice) as codice, coalesce(mp.nome, r.nome) as nome,
           f.ragione_sociale as fornitore, l.ricevuto_il,
           coalesce(l.scadenza, lp.scadenza)::text as scadenza, coalesce(l.unita, lp.unita) as unita,
           case when l.id is null then lp.stato
                when b.id is not null then 'bloccato'
                when l.esaurito_il is not null then 'esaurito'
                else 'in_giacenza' end as stato
      from monte m
      left join lotto l on l.id = m.lotto_id
      left join lotto_blocco b on b.lotto_id = l.id
      left join materia_prima mp on mp.id = l.materia_prima_id
      left join fornitore f on f.id = l.fornitore_id
      left join lotto_produzione lp on lp.id = m.da_id
      left join ricetta r on r.id = lp.ricetta_id
     where l.id is not null or lp.id is not null
     order by m.livello, 7, 6`);
  return [...righe].map((r) => ({
    tipo: r.lotto_id ? ('materia' as const) : ('produzione' as const),
    id: (r.lotto_id ?? r.da_id) as string,
    padreId: r.padre_id,
    livello: r.livello,
    codice: r.codice,
    nome: r.nome,
    fornitore: r.fornitore,
    ricevutoIl: r.ricevuto_il === null ? null : new Date(r.ricevuto_il),
    scadenza: r.scadenza,
    quantita: Number(r.quantita),
    unita: r.unita,
    stato: r.stato,
  }));
}

/** Spedizioni (con i recapiti del cliente) dei lotti di produzione indicati. */
export async function spedizioniDeiLotti(tx: Tx, lottiProduzione: readonly string[]) {
  if (lottiProduzione.length === 0) return [];
  const righe = await tx.execute<{
    spedizione_id: string;
    lotto_produzione_id: string;
    codice: string;
    unita: string;
    cliente_id: string;
    cliente: string;
    citta: string | null;
    email: string | null;
    telefono: string | null;
    spedita_il: string;
    documento: string | null;
    quantita: string;
  }>(sql`
    select s.id as spedizione_id, r.lotto_produzione_id, lp.codice, lp.unita, c.id as cliente_id,
           c.ragione_sociale as cliente, c.citta, c.email, c.telefono,
           s.spedita_il::text as spedita_il, s.documento, r.quantita::text as quantita
      from spedizione_riga r
      join spedizione s on s.id = r.spedizione_id
      join cliente c on c.id = s.cliente_id
      join lotto_produzione lp on lp.id = r.lotto_produzione_id
     where r.lotto_produzione_id in (${sql.join(
       lottiProduzione.map((id) => sql`${id}::uuid`),
       sql`, `,
     )})
     order by s.spedita_il desc, c.ragione_sociale, lp.codice`);
  return [...righe].map((r) => ({
    spedizioneId: r.spedizione_id,
    lottoProduzioneId: r.lotto_produzione_id,
    codiceLotto: r.codice,
    clienteId: r.cliente_id,
    cliente: r.cliente,
    citta: r.citta,
    email: r.email,
    telefono: r.telefono,
    speditaIl: r.spedita_il,
    documento: r.documento,
    quantita: Number(r.quantita),
    unita: r.unita,
  }));
}

/**
 * Blocco dei lotti ricevuti non ancora bloccati e dei lotti di produzione aperti o rilasciati
 * (stato `bloccato`), limitato alla sede. Restituisce i lotti effettivamente bloccati.
 */
export async function bloccaLottiCoinvolti(
  tx: Tx,
  sedeId: string,
  ids: { lotti: readonly string[]; produzioni: readonly string[] },
  blocco: {
    utenteId: string;
    motivo: string;
    /** F-244: il richiamo al consumatore porta i lotti prodotti (anche già bloccati) a `richiamato`. */
    statoProduzione?: 'bloccato' | 'richiamato';
  },
) {
  const richiamati = blocco.statoProduzione === 'richiamato';
  // Lotti ricevuti della sede non ancora bloccati (insert … select: la sede la filtra la query).
  const lotti =
    ids.lotti.length === 0
      ? []
      : [
          ...(await tx.execute<{ id: string; codice: string }>(sql`
            with nuovi as (
              insert into lotto_blocco (tenant_id, sede_id, lotto_id, motivo, bloccato_da)
              select l.tenant_id, l.sede_id, l.id, ${blocco.motivo}, ${blocco.utenteId}
                from lotto l
               where l.sede_id = ${sedeId}
                 and l.id in (${sql.join(
                   ids.lotti.map((id) => sql`${id}::uuid`),
                   sql`, `,
                 )})
              on conflict do nothing
              returning lotto_id
            )
            select n.lotto_id as id, l.codice from nuovi n join lotto l on l.id = n.lotto_id`)),
        ];
  const produzioni =
    ids.produzioni.length === 0
      ? []
      : await tx
          .update(lottoProduzione)
          .set({ stato: richiamati ? 'richiamato' : 'bloccato', aggiornatoIl: sql`now()` })
          .where(
            and(
              eq(lottoProduzione.sedeId, sedeId),
              inArray(lottoProduzione.id, [...ids.produzioni]),
              inArray(
                lottoProduzione.stato,
                richiamati ? ['aperto', 'rilasciato', 'bloccato'] : ['aperto', 'rilasciato'],
              ),
            ),
          )
          .returning({
            id: lottoProduzione.id,
            codice: lottoProduzione.codice,
            stato: lottoProduzione.stato,
          });
  return { lotti, produzioni };
}
