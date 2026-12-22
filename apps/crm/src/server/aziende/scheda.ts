/**
 * F-348: scheda di un'azienda (docs/12-crm.md §4). Anagrafica, stato, piano, sedi e attività sono
 * letti dal programma al momento; i numeri sono quelli dell'ultimo calcolo, gli stessi
 * dell'elenco. Solo conteggi e giorni: nessuna ora, nessuna persona, nessun contenuto (S-46, S-47).
 */
import { crm } from '@haccp/db';
import { aggiungiGiorni, dataLocale } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { nomeConferma } from '../cambi/nome.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { eccezioniMostrabili } from '../eccezioni.js';
import { ErroreCrm, ErroreValidazione } from '../errori.js';
import { LettureRecenti, registra } from '../registro.js';
import { giorno, leggi, schemaId } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import { calcolatoIl, statoCalcolo } from './elenco.js';

export const PERIODI = ['7', '30', '90', '365'] as const;
const SETTIMANE = 12;
/** Limite della funzione del database, che conta a ritroso da oggi. */
const SETTIMANE_MASSIME = 53;
const GIORNI_ATTIVITA = { predefiniti: 7, massimi: 31 } as const;
/** Quanti giorni si guardano per volta cercando l'ultimo giorno con operazioni. */
const GIORNI_INDIETRO = 400;

const schemaUtilizzo = z.strictObject({ periodo: z.enum(PERIODI).default('30') });
const schemaAttivita = z.strictObject({
  dal: giorno.optional(),
  al: giorno.optional(),
  modulo: z.enum(crm.MODULI_CRM).optional(),
});

export async function trovaAzienda(sql: Sql, id: string): Promise<crm.AziendaCrm> {
  const a = await crm.aziendaCrm(sql, id);
  if (!a) throw new ErroreCrm(404, 'NON_TROVATO', 'Risorsa non trovata');
  return a;
}

interface Riepilogo {
  ultimoAccesso: string | null;
  ultimaOperazione: string | null;
  utentiAttivi7: number;
  utentiAttivi30: number;
  utentiTotali: number;
  operazioni7: number;
  operazioni30: number;
  spazioByte: number;
  indicatore: string | null;
  indicatoreRegola: number | null;
  indicatoreNumeri: Record<string, number>;
  passi: Record<'sede' | 'invito' | 'giro' | 'registrazione', string | null>;
}

/** `null` se l'azienda è nata dopo l'ultimo calcolo. */
async function riepilogoDi(sql: Sql, id: string): Promise<Riepilogo | null> {
  const [r] = await sql<Riepilogo[]>`
    select ultimo_accesso::text as "ultimoAccesso", ultima_operazione::text as "ultimaOperazione",
      utenti_attivi_7 as "utentiAttivi7", utenti_attivi_30 as "utentiAttivi30",
      utenti_totali as "utentiTotali", operazioni_7 as "operazioni7",
      operazioni_30 as "operazioni30", spazio_byte as "spazioByte", indicatore as "indicatore",
      indicatore_regola as "indicatoreRegola", indicatore_numeri as "indicatoreNumeri",
      pg_catalog.jsonb_build_object('sede', passo_sede, 'invito', passo_invito,
        'giro', passo_giro, 'registrazione', passo_registrazione) as "passi"
    from crm.riepilogo_azienda where azienda_id = ${id}`;
  return r ? { ...r, spazioByte: Number(r.spazioByte) } : null;
}

export interface Commerciale {
  statoCommerciale: string;
  fineProva: string | null;
  /** Resta scritto anche se intanto è stato disattivato: la pagina lo dice. */
  assegnatario: { id: string; nome: string; attivo: boolean } | null;
}

export async function commercialeDi(sql: Sql, id: string): Promise<Commerciale> {
  const [r] = await sql<
    { stato: string; fine: string | null; a: string | null; n: string; attivo: boolean }[]
  >`
    select s.stato_commerciale as stato, s.fine_prova::text as fine, o.id as a, o.nome as n,
      (o.disattivato_il is null and o.password_hash is not null
        and o.totp_attivato_il is not null) as attivo
    from crm.azienda_scheda s left join crm.operatore o on o.id = s.assegnatario_id
    where s.azienda_id = ${id}`;
  return {
    // Senza scheda vale `nuovo`, come nell'elenco.
    statoCommerciale: r?.stato ?? 'nuovo',
    fineProva: r?.fine ?? null,
    assegnatario: r?.a ? { id: r.a, nome: r.n, attivo: r.attivo } : null,
  };
}

export interface Referente {
  id: string;
  nome: string;
  ruolo: string | null;
  telefono: string | null;
  email: string | null;
  principale: boolean;
  /** Quella da rimandare per cambiarlo o eliminarlo (F-356). */
  versione: number;
}

/** Il principale per primo, senza gli eliminati. */
export async function referentiDi(sql: Sql, id: string): Promise<Referente[]> {
  const righe = await sql<Referente[]>`
    select id, nome, ruolo, telefono, email, principale, versione from crm.referente
    where azienda_id = ${id} and eliminato_il is null
    order by principale desc, creato_il, id`;
  return [...righe];
}

export async function etichetteDi(
  sql: Sql,
  id: string,
): Promise<{ id: string; nome: string; colore: string }[]> {
  const righe = await sql<{ id: string; nome: string; colore: string }[]>`
    select e.id, e.nome, e.colore
    from crm.azienda_etichetta ae join crm.etichetta e on e.id = ae.etichetta_id
    where ae.azienda_id = ${id} order by pg_catalog.lower(e.nome), e.id`;
  return [...righe];
}

/** Ultimo giorno con operazioni prima di `dal`, a ritroso fino all'iscrizione. */
async function giornoPrecedente(
  sql: Sql,
  a: crm.AziendaCrm,
  dal: string,
  oggi: string,
  modulo: crm.ModuloCrm | undefined,
): Promise<string | null> {
  const prima = aggiungiGiorni(dal, -1);
  let al = prima < oggi ? prima : oggi;
  while (al >= a.iscrittaIl) {
    const da = aggiungiGiorni(al, -GIORNI_INDIETRO);
    const righe = await crm.operazioniGiornaliereCrm(sql, { dal: da, al, aziendaId: a.aziendaId });
    const ultima = righe.findLast((r) => !modulo || crm.moduloCrm(r.entitaTipo) === modulo);
    if (ultima) return ultima.giorno;
    al = aggiungiGiorni(da, -1);
  }
  return null;
}

/** Somma per modulo, dal più usato; a parità in ordine di nome. */
const perModulo = (somme: Map<string, number>): { modulo: string; operazioni: number }[] =>
  [...somme]
    .map(([modulo, operazioni]) => ({ modulo, operazioni }))
    .sort((a, b) => b.operazioni - a.operazioni || (a.modulo < b.modulo ? -1 : 1));

const totale = (voci: { operazioni: number }[]): number =>
  voci.reduce((n, v) => n + v.operazioni, 0);

export function rotteScheda(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  app.get('/api/aziende/:id', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const adesso = d.orologio();
    const r = await d.sql.begin('isolation level repeatable read read only', async (tx) => {
      const a = await trovaAzienda(tx, id);
      return {
        azienda: {
          id: a.aziendaId,
          ragioneSociale: a.ragioneSociale,
          // Il testo da scrivere per confermare un cambio (F-353).
          nomeConferma: nomeConferma(a),
          piva: a.piva,
          tipologiaAttivita: a.tipologiaAttivita,
          stato: a.stato,
          piano: a.piano,
          eccezioni: eccezioniMostrabili(a.featureFlags),
          iscrittaIl: a.iscrittaIl,
          sedi: (await crm.sediCrm(tx, id)).map((x) => ({
            nome: x.nome,
            comune: x.comune,
            provincia: x.provincia,
            archiviata: x.archiviata,
          })),
        },
        riepilogo: await riepilogoDi(tx, id),
        commerciale: await commercialeDi(tx, id),
        referenti: await referentiDi(tx, id),
        etichette: await etichetteDi(tx, id),
        oggi: dataLocale(adesso),
        ...statoCalcolo(await calcolatoIl(tx), adesso),
      };
    });
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'GET /api/aziende/:id',
        parametri: id,
        adesso,
        automatica: req.automatica,
      },
      () =>
        registra(d.sql, req, {
          azione: 'azienda.aperta',
          operatoreId: s.operatoreId,
          aziendaId: id,
        }),
    );
    return r;
  });

  app.get('/api/aziende/:id/utilizzo', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { periodo } = leggi(schemaUtilizzo, req.query);
    const adesso = d.orologio();
    const r = await d.sql.begin('isolation level repeatable read read only', async (tx) => {
      await trovaAzienda(tx, id);
      const calcolato = await calcolatoIl(tx);
      // I giorni partono da quello del calcolo: i totali sono gli stessi dell'elenco.
      const fine = dataLocale(calcolato ?? adesso);
      const somme = await tx<{ modulo: string; n: number }[]>`
        select modulo, sum(operazioni)::int as n from crm.utilizzo_giornaliero
        where azienda_id = ${id} and giorno > ${fine}::date - ${Number(periodo)}::integer
          and giorno <= ${fine}::date
        group by modulo having sum(operazioni) > 0`;
      const settimane = await tx<{ dal: string; n: number; finoAOggi: number }[]>`
        select w.dal::date::text as dal, coalesce(sum(u.operazioni), 0)::int as n,
          (pg_catalog.date_trunc('week', now() at time zone 'Europe/Rome')::date
            - w.dal::date) / 7 + 1 as "finoAOggi"
        from pg_catalog.generate_series(
          pg_catalog.date_trunc('week', ${fine}::date::timestamp)
            - ${SETTIMANE - 1}::integer * interval '7 days',
          pg_catalog.date_trunc('week', ${fine}::date::timestamp), interval '7 days') as w(dal)
        left join crm.utilizzo_giornaliero u
          on u.azienda_id = ${id} and u.giorno >= w.dal::date and u.giorno < w.dal::date + 7
        group by w.dal order by w.dal`;
      // Di norma 12; di più se l'ultimo calcolo è di una settimana passata.
      const daLeggere = Math.min(Math.max(settimane[0]?.finoAOggi ?? 1, 1), SETTIMANE_MASSIME);
      const attivi = new Map(
        (await crm.utentiAttiviSettimanaliCrm(tx, id, daLeggere)).map((x) => [
          x.settimana,
          x.utentiAttivi,
        ]),
      );
      const voci = perModulo(new Map(somme.map((x) => [x.modulo, x.n])));
      return {
        perModulo: voci,
        totale: totale(voci),
        settimane: settimane.map((x) => ({
          dal: x.dal,
          operazioni: x.n,
          utentiAttivi: attivi.get(x.dal) ?? 0,
        })),
        calcolatoIl: calcolato?.toISOString() ?? null,
      };
    });
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'GET /api/aziende/:id/utilizzo',
        parametri: [id, periodo],
        adesso,
      },
      () =>
        registra(d.sql, req, {
          azione: 'azienda.utilizzo_consultato',
          operatoreId: s.operatoreId,
          aziendaId: id,
          dettagli: { periodo: Number(periodo) },
        }),
    );
    return r;
  });

  app.get('/api/aziende/:id/attivita', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const f = leggi(schemaAttivita, req.query);
    const adesso = d.orologio();
    const oggi = dataLocale(adesso);
    const al = f.al ?? oggi;
    const dal = f.dal ?? aggiungiGiorni(al, 1 - GIORNI_ATTIVITA.predefiniti);
    if (dal > al || aggiungiGiorni(dal, GIORNI_ATTIVITA.massimi - 1) < al) {
      throw new ErroreValidazione();
    }
    const r = await d.sql.begin('isolation level repeatable read read only', async (tx) => {
      const a = await trovaAzienda(tx, id);
      const giorni = new Map<string, Map<string, number>>();
      for (const x of await crm.operazioniGiornaliereCrm(tx, { dal, al, aziendaId: id })) {
        const modulo = crm.moduloCrm(x.entitaTipo);
        if (f.modulo && modulo !== f.modulo) continue;
        const somme = giorni.get(x.giorno) ?? new Map<string, number>();
        somme.set(modulo, (somme.get(modulo) ?? 0) + x.operazioni);
        giorni.set(x.giorno, somme);
      }
      return {
        dal,
        al,
        giorni: [...giorni]
          .sort(([x], [y]) => (x < y ? 1 : -1))
          .map(([g, somme]) => {
            const voci = perModulo(somme);
            return { giorno: g, operazioni: totale(voci), voci };
          }),
        precedente: await giornoPrecedente(tx, a, dal, oggi, f.modulo),
      };
    });
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'GET /api/aziende/:id/attivita',
        parametri: [id, dal, al, f.modulo ?? null],
        adesso,
      },
      () =>
        registra(d.sql, req, {
          azione: 'azienda.attivita_consultata',
          operatoreId: s.operatoreId,
          aziendaId: id,
          dettagli: {
            dal,
            al,
            ...(f.modulo ? { modulo: f.modulo } : {}),
            giorni: r.giorni.length,
          },
        }),
    );
    return r;
  });
}
