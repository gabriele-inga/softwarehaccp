/**
 * F-346, F-350: etichette (docs/12-crm.md §4). Nel registro solo l'id: il nome è testo libero
 * (S-60).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Dipendenze } from '../contesto.js';
import { ErroreCrm } from '../errori.js';
import { campiCambiati, modifica, nonTrovato, riga, type Tx } from '../lavoro/comuni.js';
import { LettureRecenti, registra } from '../registro.js';
import { leggi, schemaId, schemaVuoto } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';

/** Nomi dei colori del tema. */
export const COLORI_ETICHETTA = ['successo', 'attenzione', 'critico', 'info', 'neutro'] as const;
/** Escono tutte insieme, senza pagine. */
export const MASSIMO_ETICHETTE = 100;
export const schemaEtichetta = z.strictObject({ nome: riga(40), colore: z.enum(COLORI_ETICHETTA) });

/** Chiave del blocco: le etichette si creano e si rinominano una alla volta. */
const BLOCCO_ETICHETTE = 7_346_002;

interface Etichetta {
  id: string;
  nome: string;
  colore: string;
}

/** Con il turno preso, il controllo del nome doppio vale fino alla fine. */
async function riservaNome(tx: Tx, nome: string, tranne: string | null): Promise<void> {
  await tx`select pg_catalog.pg_advisory_xact_lock(${BLOCCO_ETICHETTE})`;
  const doppia = await tx`
    select 1 from crm.etichetta
    where pg_catalog.lower(pg_catalog.btrim(nome)) = pg_catalog.lower(pg_catalog.btrim(${nome}))
      and (${tranne}::uuid is null or id <> ${tranne}::uuid)`;
  if (doppia.length > 0) {
    throw new ErroreCrm(409, 'ETICHETTA_DOPPIA', 'Esiste già un’etichetta con questo nome');
  }
}

const quanteAziende = async (tx: Tx, id: string): Promise<number> => {
  const [r] = await tx<{ n: number }[]>`
    select count(*)::int as n from crm.azienda_etichetta where etichetta_id = ${id}`;
  return r?.n ?? 0;
};

export function rotteEtichette(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  app.get('/api/etichette', async (req) => {
    const s = sessioneDi(req);
    const righe = await d.sql<(Etichetta & { aziende: number })[]>`
      select e.id, e.nome, e.colore, (select count(*)::int from crm.azienda_etichetta ae
        where ae.etichetta_id = e.id) as aziende
      from crm.etichetta e order by pg_catalog.lower(e.nome), e.id`;
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'GET /api/etichette',
        adesso: d.orologio(),
        automatica: req.automatica,
      },
      () =>
        registra(d.sql, req, {
          azione: 'etichette.consultate',
          operatoreId: s.operatoreId,
          dettagli: { righe: righe.length },
        }),
    );
    return { etichette: [...righe] };
  });

  app.post('/api/etichette', async (req, reply) => {
    const s = sessioneDi(req);
    const { nome, colore } = leggi(schemaEtichetta, req.body);
    const creata = await modifica(d, async (tx) => {
      await riservaNome(tx, nome, null);
      const [n] = await tx<{ n: number }[]>`select count(*)::int as n from crm.etichetta`;
      if ((n?.n ?? 0) >= MASSIMO_ETICHETTE) {
        throw new ErroreCrm(409, 'TROPPE_ETICHETTE', 'Ci sono già troppe etichette');
      }
      const [e] = await tx<Etichetta[]>`
        insert into crm.etichetta (nome, colore, creato_il)
        values (${nome}, ${colore}, ${d.orologio()}) returning id, nome, colore`;
      if (!e) throw new Error('etichetta non creata');
      await registra(tx, req, {
        azione: 'etichetta.creata',
        operatoreId: s.operatoreId,
        dettagli: { etichetta: e.id, colore },
      });
      return { ...e, aziende: 0 };
    });
    return reply.code(201).send(creata);
  });

  app.put('/api/etichette/:id', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const nuovi = leggi(schemaEtichetta, req.body);
    return modifica(d, async (tx) => {
      await riservaNome(tx, nuovi.nome, id);
      const [prima] = await tx<Etichetta[]>`
        select id, nome, colore from crm.etichetta where id = ${id} for no key update`;
      if (!prima) throw nonTrovato();
      const campi = campiCambiati<Etichetta>(prima, nuovi);
      if (campi.length > 0) {
        await tx`update crm.etichetta set nome = ${nuovi.nome}, colore = ${nuovi.colore}
          where id = ${id}`;
        await registra(tx, req, {
          azione: 'etichetta.modificata',
          operatoreId: s.operatoreId,
          dettagli: { etichetta: id, campi },
        });
      }
      return { id, ...nuovi, aziende: await quanteAziende(tx, id) };
    });
  });

  app.delete('/api/etichette/:id', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    leggi(schemaVuoto, req.body);
    await modifica(d, async (tx) => {
      // Chi la sta assegnando la tiene bloccata: dopo questa riga il numero è quello vero.
      const r = await tx`select 1 from crm.etichetta where id = ${id} for update`;
      if (r.length !== 1) throw nonTrovato();
      const aziende = await quanteAziende(tx, id);
      await tx`delete from crm.etichetta where id = ${id}`;
      await registra(tx, req, {
        azione: 'etichetta.eliminata',
        operatoreId: s.operatoreId,
        dettagli: { etichetta: id, aziende },
      });
    });
    return reply.code(204).send();
  });
}
