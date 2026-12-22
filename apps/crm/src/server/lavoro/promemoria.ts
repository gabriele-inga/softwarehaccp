/**
 * F-350: promemoria (docs/12-crm.md §4). Le viste dipendono dal giorno di Roma. Nel registro mai
 * il titolo (S-60): solo che è cambiato.
 */
import { aggiungiGiorni, dataLocale } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { nomiAziende } from '../aziende/nomi.js';
import { trovaAzienda } from '../aziende/scheda.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { ErroreCrm } from '../errori.js';
import { ORA_MS, piu } from '../orologio.js';
import { LettureRecenti, registra } from '../registro.js';
import { giorno, leggi, schemaId, schemaVuoto } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import {
  almenoUnoOltreVersione,
  campiCambiati,
  chiaveInvio,
  chiaveUsata,
  controllaAssegnatario,
  controllaVersione,
  modifica,
  nonTrovato,
  riga,
  soloCampi,
  versione,
  type Tx,
} from './comuni.js';
import { schemaTestoNota, scriviNota } from './note.js';

export const VISTE_PROMEMORIA = ['scaduti', 'oggi', 'prossimi', 'tutti', 'fatti'] as const;
const MASSIMO_RIGHE = 200;
const GIORNI_PROSSIMI = 7;
const GIORNI_FATTI = 30;

const titolo = riga(200);
export const schemaPromemoria = z.strictObject({
  titolo,
  scadenza: giorno,
  assegnatarioId: z.uuid(),
  chiave: chiaveInvio,
});
export const schemaPromemoriaParziale = z
  .strictObject({
    titolo: titolo.optional(),
    scadenza: giorno.optional(),
    assegnatarioId: z.uuid().optional(),
    stato: z.enum(['aperto', 'annullato']).optional(),
    versione,
  })
  .refine(almenoUnoOltreVersione);
export const schemaCompleta = z.strictObject({ esito: schemaTestoNota.optional() });
export const schemaVista = z.strictObject({
  vista: z.enum(VISTE_PROMEMORIA).default('tutti'),
  assegnatarioId: z.uuid().optional(),
  aziendaId: z.uuid().optional(),
});

interface RigaPromemoria {
  id: string;
  aziendaId: string;
  titolo: string;
  scadenza: string;
  stato: string;
  assegnatarioId: string;
  assegnatario: string;
  assegnatarioAttivo: boolean;
  creatoIl: Date;
  completatoIl: Date | null;
  completatoDaId: string | null;
  completatoDa: string | null;
  versione: number;
}

const SELEZIONE = (sql: Sql) => sql`
  select p.id, p.azienda_id as "aziendaId", p.titolo, p.scadenza::text as "scadenza", p.stato,
    p.assegnatario_id as "assegnatarioId", a.nome as "assegnatario",
    (a.disattivato_il is null and a.password_hash is not null
      and a.totp_attivato_il is not null) as "assegnatarioAttivo",
    p.creato_il as "creatoIl", p.completato_il as "completatoIl",
    p.completato_da as "completatoDaId", c.nome as "completatoDa", p.versione
  from crm.promemoria p join crm.operatore a on a.id = p.assegnatario_id
    left join crm.operatore c on c.id = p.completato_da`;

const mostra = (p: RigaPromemoria, nome: string | null) => ({
  id: p.id,
  azienda: { id: p.aziendaId, nome },
  titolo: p.titolo,
  scadenza: p.scadenza,
  stato: p.stato,
  assegnatario: { id: p.assegnatarioId, nome: p.assegnatario, attivo: p.assegnatarioAttivo },
  creatoIl: p.creatoIl.toISOString(),
  completatoIl: p.completatoIl?.toISOString() ?? null,
  completatoDa: p.completatoDaId ? { id: p.completatoDaId, nome: p.completatoDa } : null,
  versione: p.versione,
});

async function leggiUno(tx: Tx, id: string) {
  const [p] = await tx<RigaPromemoria[]>`${SELEZIONE(tx)} where p.id = ${id}`;
  if (!p) throw nonTrovato();
  return mostra(p, (await nomiAziende(tx, [p.aziendaId])).get(p.aziendaId) ?? null);
}

/** Il promemoria con la riga già bloccata: stato e valori di prima sono quelli veri. */
async function riserva(tx: Tx, id: string): Promise<RigaPromemoria> {
  // Prima il blocco, poi la lettura: insieme, se un altro ha appena cambiato l'assegnatario, la
  // riga unita a quello di prima sparirebbe e sembrerebbe che il promemoria non c'è.
  await tx`select 1 from crm.promemoria where id = ${id} for update`;
  const [p] = await tx<RigaPromemoria[]>`${SELEZIONE(tx)} where p.id = ${id}`;
  if (!p) throw nonTrovato();
  return p;
}

const chiuso = () =>
  new ErroreCrm(409, 'PROMEMORIA_CHIUSO', 'Questo promemoria è già chiuso: riaprilo per cambiarlo');

export function rottePromemoria(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  app.get('/api/promemoria', async (req) => {
    const s = sessioneDi(req);
    const f = leggi(schemaVista, req.query);
    const adesso = d.orologio();
    const oggi = dataLocale(adesso);
    const fino = aggiungiGiorni(oggi, GIORNI_PROSSIMI);
    const { sql } = d;
    const filtri = sql`
      ${f.assegnatarioId ? sql`and p.assegnatario_id = ${f.assegnatarioId}` : sql``}
      ${f.aziendaId ? sql`and p.azienda_id = ${f.aziendaId}` : sql``}`;
    const viste = {
      scaduti: sql`p.stato = 'aperto' and p.scadenza < ${oggi}::date`,
      oggi: sql`p.stato = 'aperto' and p.scadenza = ${oggi}::date`,
      prossimi: sql`p.stato = 'aperto' and p.scadenza > ${oggi}::date and p.scadenza <= ${fino}::date`,
      tutti: sql`p.stato = 'aperto'`,
      fatti: sql`p.stato = 'completato'
        and p.completato_il > ${piu(adesso, -GIORNI_FATTI * 24 * ORA_MS)}`,
    };
    const trovati = await sql<RigaPromemoria[]>`
      ${SELEZIONE(sql)} where ${viste[f.vista]} ${filtri}
      order by ${
        f.vista === 'fatti' ? sql`p.completato_il desc, p.id` : sql`p.scadenza, p.creato_il, p.id`
      }
      limit ${MASSIMO_RIGHE + 1}`;
    const [conteggi] = await sql<{ scaduti: number; oggi: number; prossimi: number }[]>`
      select count(*) filter (where ${viste.scaduti})::int as "scaduti",
        count(*) filter (where ${viste.oggi})::int as "oggi",
        count(*) filter (where ${viste.prossimi})::int as "prossimi"
      from crm.promemoria p where true ${filtri}`;
    const righe = trovati.slice(0, MASSIMO_RIGHE);
    const nomi = await nomiAziende(sql, [...new Set(righe.map((p) => p.aziendaId))]);
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'GET /api/promemoria',
        parametri: f,
        adesso,
        automatica: req.automatica,
      },
      () =>
        registra(sql, req, {
          azione: 'promemoria.consultati',
          operatoreId: s.operatoreId,
          aziendaId: f.aziendaId ?? null,
          dettagli: {
            vista: f.vista,
            ...(f.assegnatarioId ? { assegnatario: f.assegnatarioId } : {}),
            righe: righe.length,
          },
        }),
    );
    return {
      promemoria: righe.map((p) => mostra(p, nomi.get(p.aziendaId) ?? null)),
      altri: trovati.length > MASSIMO_RIGHE,
      conteggi: conteggi ?? { scaduti: 0, oggi: 0, prossimi: 0 },
      oggi,
    };
  });

  app.post('/api/aziende/:id/promemoria', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const p = leggi(schemaPromemoria, req.body);
    const r = await modifica(d, async (tx) => {
      await trovaAzienda(tx, id);
      const giaInviato = async () => {
        const [gia] = await tx<
          {
            id: string;
            azienda: string;
            titolo: string;
            scadenza: string;
            assegnatario: string;
          }[]
        >`
          select id, azienda_id as azienda, titolo, scadenza::text as scadenza,
            assegnatario_id as assegnatario
          from crm.promemoria where creato_da = ${s.operatoreId} and chiave_invio = ${p.chiave}`;
        if (!gia) return null;
        const stesso =
          gia.azienda === id &&
          gia.titolo === p.titolo &&
          gia.scadenza === p.scadenza &&
          gia.assegnatario === p.assegnatarioId;
        if (!stesso) throw chiaveUsata();
        return { promemoria: await leggiUno(tx, gia.id), creato: false };
      };
      const prima = await giaInviato();
      if (prima) return prima;
      await controllaAssegnatario(tx, p.assegnatarioId);
      const [nuovo] = await tx<{ id: string }[]>`
        insert into crm.promemoria
          (azienda_id, titolo, scadenza, assegnatario_id, creato_da, creato_il, chiave_invio)
        values (${id}, ${p.titolo}, ${p.scadenza}, ${p.assegnatarioId}, ${s.operatoreId},
          ${d.orologio()}, ${p.chiave})
        on conflict do nothing returning id`;
      if (!nuovo) {
        // Il gemello è arrivato nello stesso istante: adesso la sua riga si vede.
        const gemello = await giaInviato();
        if (!gemello) throw chiaveUsata();
        return gemello;
      }
      await registra(tx, req, {
        azione: 'promemoria.creato',
        operatoreId: s.operatoreId,
        aziendaId: id,
        dettagli: {
          promemoria: nuovo.id,
          scadenza: p.scadenza,
          assegnatarioId: p.assegnatarioId,
        },
      });
      return { promemoria: await leggiUno(tx, nuovo.id), creato: true };
    });
    return reply.code(r.creato ? 201 : 200).send(r.promemoria);
  });

  app.put('/api/promemoria/:id', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { versione: vista, ...nuovi } = leggi(schemaPromemoriaParziale, req.body);
    const promemoria = await modifica(d, async (tx) => {
      const prima = await riserva(tx, id);
      const campi = campiCambiati<RigaPromemoria>(prima, nuovi);
      // Uno annullato non compare in nessuna vista: si può solo riaprire, o annullare di nuovo.
      const riapre = nuovi.stato === 'aperto';
      const giaAnnullato = nuovi.stato === 'annullato' && campi.length === 0;
      if (prima.stato === 'completato') throw chiuso();
      if (prima.stato === 'annullato' && !riapre && !giaAnnullato) throw chiuso();
      // Già com'è chiesto: niente da scrivere e nessun dato in risposta, qualunque sia la versione.
      if (campi.length === 0) return null;
      controllaVersione(prima, vista);
      const dopo = { ...prima, ...soloCampi<RigaPromemoria>({ ...prima, ...nuovi }, campi) };
      if (campi.includes('assegnatarioId')) await controllaAssegnatario(tx, dopo.assegnatarioId);
      await tx`
        update crm.promemoria set titolo = ${dopo.titolo}, scadenza = ${dopo.scadenza},
          assegnatario_id = ${dopo.assegnatarioId}, stato = ${dopo.stato}
        where id = ${id}`;
      const mostrabili = campi.filter((c) => c !== 'titolo');
      await registra(tx, req, {
        azione: 'promemoria.modificato',
        operatoreId: s.operatoreId,
        aziendaId: prima.aziendaId,
        dettagli: {
          promemoria: id,
          campi,
          prima: soloCampi(prima, mostrabili) as Record<string, string>,
          dopo: soloCampi(dopo, mostrabili) as Record<string, string>,
        },
      });
      return leggiUno(tx, id);
    });
    return promemoria ?? reply.code(204).send();
  });

  app.post('/api/promemoria/:id/completa', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { esito } = leggi(schemaCompleta, req.body);
    return modifica(d, async (tx) => {
      const p = await riserva(tx, id);
      if (p.stato !== 'aperto') throw chiuso();
      const adesso = d.orologio();
      // La nota nasce qui, sull'azienda del promemoria: il suo id non arriva mai da fuori.
      const nota = esito
        ? await scriviNota(tx, {
            aziendaId: p.aziendaId,
            ...esito,
            operatoreId: s.operatoreId,
            adesso,
          })
        : null;
      await tx`
        update crm.promemoria set stato = 'completato', completato_il = ${adesso},
          completato_da = ${s.operatoreId}, nota_esito_id = ${nota?.id ?? null}
        where id = ${id}`;
      await registra(tx, req, {
        azione: 'promemoria.completato',
        operatoreId: s.operatoreId,
        aziendaId: p.aziendaId,
        dettagli: { promemoria: id, conEsito: nota !== null, nota: nota?.id ?? null },
      });
      return { promemoria: await leggiUno(tx, id), nota };
    });
  });

  app.post('/api/promemoria/:id/riapri', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    leggi(schemaVuoto, req.body);
    return modifica(d, async (tx) => {
      const p = await riserva(tx, id);
      if (p.stato !== 'completato') {
        throw new ErroreCrm(409, 'PROMEMORIA_NON_CHIUSO', 'Questo promemoria non è completato');
      }
      // La nota d'esito resta tra quelle dell'azienda, non più collegata.
      await tx`
        update crm.promemoria set stato = 'aperto', completato_il = null, completato_da = null,
          nota_esito_id = null
        where id = ${id}`;
      await registra(tx, req, {
        azione: 'promemoria.riaperto',
        operatoreId: s.operatoreId,
        aziendaId: p.aziendaId,
        dettagli: { promemoria: id },
      });
      return { promemoria: await leggiUno(tx, id) };
    });
  });
}
