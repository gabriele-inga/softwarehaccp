/**
 * F-346: lettura dell'elenco delle aziende dai riepiloghi già calcolati (docs/12-crm.md §2.3,
 * §4). Solo tabelle dello schema `crm`, solo conteggi per azienda: nessun dato di singoli utenti
 * (S-46, S-47). I giorni sono stringhe `AAAA-MM-GG` senza ora.
 */
import type postgres from 'postgres';
import type { Sql } from '../contesto.js';
import { ORA_MS } from '../orologio.js';
import { SOGLIE } from '../utilizzo/soglie.js';
import type { Filtri } from './filtri.js';

export interface RigaElenco {
  id: string;
  ragioneSociale: string;
  piva: string | null;
  comuni: string[];
  sediAttive: number;
  stato: string;
  piano: string;
  iscrittaIl: string;
  ultimoAccesso: string | null;
  utentiAttivi7: number;
  utentiAttivi30: number;
  operazioni7: number;
  indicatore: string | null;
  indicatoreRegola: number | null;
  indicatoreNumeri: Record<string, number>;
  fineProva: string | null;
  statoCommerciale: string;
  etichette: { id: string; nome: string; colore: string }[];
}

export interface Conteggi {
  tutte: number;
  inScadenza: number;
  daRichiamare: number;
}

type Frammento = postgres.PendingQuery<postgres.Row[]>;

/**
 * Forma in cui si confrontano testo cercato e dati: senza maiuscole, senza accenti (composti o
 * scomposti) e con un solo apostrofo. La stessa per i due lati, dentro la query.
 */
const confrontabile = (sql: Sql, testo: Frammento): Frammento => sql`
  pg_catalog.lower(pg_catalog.regexp_replace(
    normalize(pg_catalog.replace(${testo}, '’', ''''), NFD), '[\\u0300-\\u036f]', '', 'g'))`;

const inScadenza = (sql: Sql, oggi: string): Frammento => sql`
  (r.stato = 'prova' and s.fine_prova <= ${oggi}::date + ${SOGLIE.inScadenza}::integer)`;
/** Non entrano da tempo: regola 1 o 2 dell'indicatore. */
const daRichiamare = (sql: Sql): Frammento => sql`
  (r.stato in ('prova', 'attivo') and r.indicatore_regola in (1, 2))`;

const DA = (sql: Sql): Frammento => sql`
  crm.riepilogo_azienda r left join crm.azienda_scheda s on s.azienda_id = r.azienda_id`;

function condizioni(sql: Sql, f: Filtri, oggi: string): Frammento {
  const c = [sql`true`];
  if (f.cerca) {
    // `strpos` e non `like`: `%`, `_` e `\` sono testo come gli altri (S-34).
    // Di soli accenti non resta niente da cercare: nessun risultato, non tutte le aziende.
    const cercato = sql`nullif(${confrontabile(sql, sql`${f.cerca}::text`)}, '')`;
    c.push(sql`(
      pg_catalog.strpos(${confrontabile(sql, sql`r.ragione_sociale`)}, ${cercato}) > 0
      or pg_catalog.strpos(coalesce(r.piva, ''), ${cercato}) > 0
      or exists (select 1 from pg_catalog.unnest(r.comuni) as c(nome)
                 where pg_catalog.strpos(${confrontabile(sql, sql`c.nome`)}, ${cercato}) > 0))`);
  }
  if (f.stato) c.push(sql`r.stato = ${f.stato}`);
  if (f.piano) c.push(sql`r.piano = ${f.piano}`);
  if (f.indicatore === 'non_valutato') c.push(sql`r.indicatore is null`);
  else if (f.indicatore) c.push(sql`r.indicatore = ${f.indicatore}`);
  // Senza scheda commerciale vale `nuovo`, come il valore iniziale della colonna.
  if (f.statoCommerciale) {
    c.push(sql`coalesce(s.stato_commerciale, 'nuovo') = ${f.statoCommerciale}`);
  }
  if (f.etichetta) {
    c.push(sql`exists (select 1 from crm.azienda_etichetta ae
                       where ae.azienda_id = r.azienda_id and ae.etichetta_id = ${f.etichetta})`);
  }
  if (f.vista === 'in_scadenza') c.push(inScadenza(sql, oggi));
  if (f.vista === 'da_richiamare') c.push(daRichiamare(sql));
  return c.reduce((tutte, una) => sql`${tutte} and ${una}`);
}

/** Ordine scelto o, senza scelta, quello di partenza della vista. A parità decide l'id. */
function ordine(sql: Sql, f: Filtri): Frammento {
  const verso = (predefinito: 'asc' | 'desc'): Frammento =>
    (f.direzione ?? predefinito) === 'asc' ? sql`asc` : sql`desc`;
  // «Mai entrata» sta con chi manca da più tempo: prima in ordine crescente, ultima decrescente.
  const maiPiuLontano = (predefinito: 'asc' | 'desc'): Frammento =>
    (f.direzione ?? predefinito) === 'asc' ? sql`asc nulls first` : sql`desc nulls last`;
  const scelto = (): Frammento => {
    switch (f.ordina) {
      case 'nome':
        return sql`${confrontabile(sql, sql`r.ragione_sociale`)} ${verso('asc')}`;
      case 'iscrizione':
        return sql`r.iscritta_il ${verso('asc')}`;
      case 'ultimo_accesso':
        return sql`r.ultimo_accesso ${maiPiuLontano('asc')}`;
      case 'indicatore':
        return sql`case r.indicatore when 'a_rischio' then 1 when 'da_seguire' then 2
                     when 'buono' then 3 else 4 end ${verso('asc')}`;
      case 'fine_prova':
        return sql`s.fine_prova ${verso('asc')} nulls last`;
      case undefined:
        if (f.vista === 'in_scadenza') return sql`s.fine_prova ${verso('asc')} nulls last`;
        if (f.vista === 'da_richiamare') {
          return sql`coalesce(r.ultimo_accesso, r.iscritta_il) ${verso('asc')}`;
        }
        return sql`r.ultimo_accesso ${maiPiuLontano('desc')}`;
    }
  };
  return sql`${scelto()}, r.azienda_id`;
}

/** Righe dell'elenco con i filtri dati; `pagina` assente = tutte (esportazione). */
export async function righeElenco(
  sql: Sql,
  f: Filtri,
  oggi: string,
  pagina?: { quante: number; salta: number },
): Promise<RigaElenco[]> {
  const righe = await sql<RigaElenco[]>`
    select r.azienda_id as "id", r.ragione_sociale as "ragioneSociale", r.piva as "piva",
      r.comuni as "comuni", r.sedi_attive as "sediAttive", r.stato as "stato",
      r.piano as "piano", r.iscritta_il::text as "iscrittaIl",
      r.ultimo_accesso::text as "ultimoAccesso", r.utenti_attivi_7 as "utentiAttivi7",
      r.utenti_attivi_30 as "utentiAttivi30", r.operazioni_7 as "operazioni7",
      r.indicatore as "indicatore", r.indicatore_regola as "indicatoreRegola",
      r.indicatore_numeri as "indicatoreNumeri", s.fine_prova::text as "fineProva",
      coalesce(s.stato_commerciale, 'nuovo') as "statoCommerciale",
      coalesce((
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('id', e.id, 'nome', e.nome, 'colore', e.colore)
          order by pg_catalog.lower(e.nome), e.id)
        from crm.azienda_etichetta ae join crm.etichetta e on e.id = ae.etichetta_id
        where ae.azienda_id = r.azienda_id), '[]'::jsonb) as "etichette"
    from ${DA(sql)}
    where ${condizioni(sql, f, oggi)}
    order by ${ordine(sql, f)}
    ${pagina ? sql`limit ${pagina.quante} offset ${pagina.salta}` : sql``}`;
  return [...righe];
}

/**
 * F-357: scadenza del promemoria aperto più vicino, di chiunque sia, per le aziende date. Letta al
 * momento e non dal riepilogo. Solo la data: titolo e assegnatario non escono da qui.
 */
export async function prossimiPromemoria(
  sql: Sql,
  aziende: readonly string[],
): Promise<Map<string, string>> {
  if (aziende.length === 0) return new Map();
  const righe = await sql<{ id: string; scadenza: string }[]>`
    select azienda_id as id, min(scadenza)::text as scadenza from crm.promemoria
    where azienda_id = any(${[...aziende]}::uuid[]) and stato = 'aperto'
    group by azienda_id`;
  return new Map(righe.map((r) => [r.id, r.scadenza]));
}

/** Quante aziende rispettano vista e filtri. */
export async function contaElenco(sql: Sql, f: Filtri, oggi: string): Promise<number> {
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from ${DA(sql)} where ${condizioni(sql, f, oggi)}`;
  return r?.n ?? 0;
}

/** Aziende di ogni vista, senza ricerca né filtri. */
export async function contaViste(sql: Sql, oggi: string): Promise<Conteggi> {
  const [r] = await sql<Conteggi[]>`
    select count(*)::int as "tutte",
      count(*) filter (where ${inScadenza(sql, oggi)})::int as "inScadenza",
      count(*) filter (where ${daRichiamare(sql)})::int as "daRichiamare"
    from ${DA(sql)}`;
  return r ?? { tutte: 0, inScadenza: 0, daRichiamare: 0 };
}

/**
 * Istante a cui si riferiscono i numeri: l'inizio dell'ultimo calcolo riuscito (vale anche se non
 * c'è nessuna azienda). `null` se non sono mai stati calcolati.
 */
export async function calcolatoIl(sql: Sql): Promise<Date | null> {
  const [r] = await sql<{ il: Date | null }[]>`
    select max(iniziato_il) as il from crm.calcolo where esito = 'ok'`;
  return r?.il ?? null;
}

/** Un calcolo dei riepiloghi più vecchio di così è «vecchio» (docs/12-crm.md §3.4). */
const RIEPILOGO_VECCHIO_MS = 2 * ORA_MS;

export const statoCalcolo = (calcolato: Date | null, adesso: Date) => ({
  calcolatoIl: calcolato?.toISOString() ?? null,
  riepilogoVecchio:
    calcolato === null || adesso.getTime() - calcolato.getTime() > RIEPILOGO_VECCHIO_MS,
});
