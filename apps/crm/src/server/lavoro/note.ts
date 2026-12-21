/**
 * F-350: note su un'azienda (docs/12-crm.md §4). Tutti gli operatori le leggono; le modifica e le
 * elimina solo chi le ha scritte. Quelle di un operatore disattivato le elimina chiunque. Nel registro mai il testo (S-60).
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { trovaAzienda } from '../aziende/scheda.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { ErroreCrm, ErroreValidazione } from '../errori.js';
import { LettureRecenti, registra } from '../registro.js';
import { leggi, schemaId, schemaVuoto } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import {
  campiCambiati,
  chiaveInvio,
  chiaveUsata,
  modifica,
  nonTrovato,
  testoNota,
  type Tx,
} from './comuni.js';

export const TIPI_NOTA = ['telefonata', 'email', 'demo', 'accordo', 'altro'] as const;
const NOTE_PER_VOLTA = 50;

export const schemaTestoNota = z.strictObject({ tipo: z.enum(TIPI_NOTA), testo: testoNota });
export const schemaNota = z.strictObject({ ...schemaTestoNota.shape, chiave: chiaveInvio });
const schemaElenco = z.strictObject({ primaDi: z.uuid().optional() });

interface RigaNota {
  id: string;
  azienda_id: string;
  tipo: string;
  testo: string;
  autore_id: string;
  autore: string;
  /** Disattivato, non solo in attesa di una password nuova: le note di chi aspetta restano sue. */
  autore_disattivato: boolean;
  creato_il: Date;
  modificata_il: Date | null;
  eliminata_il: Date | null;
}

const mostra = (n: RigaNota, operatoreId: string) => ({
  id: n.id,
  tipo: n.tipo,
  testo: n.testo,
  autore: { id: n.autore_id, nome: n.autore },
  creataIl: n.creato_il.toISOString(),
  modificataIl: n.modificata_il?.toISOString() ?? null,
  modificabile: n.autore_id === operatoreId,
  eliminabile: n.autore_id === operatoreId || n.autore_disattivato,
});
export type NotaMostrata = ReturnType<typeof mostra>;

const COLONNE = (sql: Sql) => sql`
  n.id, n.azienda_id, n.tipo, n.testo, n.autore_id, o.nome as autore,
  o.disattivato_il is not null as autore_disattivato, n.creato_il,
  n.modificata_il, n.eliminata_il`;
const DA = (sql: Sql) => sql`crm.nota n join crm.operatore o on o.id = n.autore_id`;

export interface NotaNuova {
  aziendaId: string;
  tipo: string;
  testo: string;
  operatoreId: string;
  adesso: Date;
  chiave?: string;
}

/** Scrive la nota. `null` se l'operatore ha già usato la stessa chiave. */
export async function scriviNota(tx: Tx, n: NotaNuova): Promise<NotaMostrata | null> {
  const [nuova] = await tx<{ id: string }[]>`
    insert into crm.nota (azienda_id, tipo, testo, autore_id, creato_il, chiave_invio)
    values (${n.aziendaId}, ${n.tipo}, ${n.testo}, ${n.operatoreId}, ${n.adesso},
      ${n.chiave ?? null})
    on conflict do nothing returning id`;
  if (!nuova) return null;
  const [r] = await tx<RigaNota[]>`
    select ${COLONNE(tx)} from ${DA(tx)} where n.id = ${nuova.id}`;
  return r ? mostra(r, n.operatoreId) : null;
}

/** La nota bloccata, se c'è ancora e chi chiede può cambiarla o eliminarla. */
async function riserva(
  tx: Tx,
  id: string,
  operatoreId: string,
  permesso: 'modificabile' | 'eliminabile',
): Promise<RigaNota> {
  const [n] = await tx<RigaNota[]>`
    select ${COLONNE(tx)} from ${DA(tx)} where n.id = ${id} and n.eliminata_il is null
    for update of n`;
  if (!n) throw nonTrovato();
  if (!mostra(n, operatoreId)[permesso]) {
    throw new ErroreCrm(403, 'NON_TUA', 'Una nota la cambia solo chi l’ha scritta');
  }
  return n;
}

export function rotteNote(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  app.get('/api/aziende/:id/note', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { primaDi } = leggi(schemaElenco, req.query);
    await trovaAzienda(d.sql, id);
    if (primaDi) {
      // Vale anche se nel frattempo è stata eliminata: serve solo a sapere da dove riprendere.
      const r = await d.sql`
        select 1 from crm.nota where id = ${primaDi} and azienda_id = ${id}`;
      if (r.length !== 1) throw new ErroreValidazione();
    }
    const trovate = await d.sql<RigaNota[]>`
      select ${COLONNE(d.sql)} from ${DA(d.sql)}
      where n.azienda_id = ${id} and n.eliminata_il is null
        ${
          primaDi
            ? d.sql`and (n.creato_il, n.id) < (
                select p.creato_il, p.id from crm.nota p where p.id = ${primaDi})`
            : d.sql``
        }
      order by n.creato_il desc, n.id desc limit ${NOTE_PER_VOLTA + 1}`;
    const note = trovate.slice(0, NOTE_PER_VOLTA);
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'GET /api/aziende/:id/note',
        parametri: [id, primaDi ?? null],
        adesso: d.orologio(),
      },
      () =>
        registra(d.sql, req, {
          azione: 'note.consultate',
          operatoreId: s.operatoreId,
          aziendaId: id,
          dettagli: { righe: note.length },
        }),
    );
    return {
      note: note.map((n) => mostra(n, s.operatoreId)),
      altre: trovate.length > NOTE_PER_VOLTA,
    };
  });

  app.post('/api/aziende/:id/note', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { tipo, testo, chiave } = leggi(schemaNota, req.body);
    const r = await modifica(d, async (tx) => {
      await trovaAzienda(tx, id);
      const nota = await scriviNota(tx, {
        aziendaId: id,
        tipo,
        testo,
        operatoreId: s.operatoreId,
        adesso: d.orologio(),
        chiave,
      });
      if (nota) {
        await registra(tx, req, {
          azione: 'nota.creata',
          operatoreId: s.operatoreId,
          aziendaId: id,
          dettagli: { nota: nota.id, tipo },
        });
        return { nota, creata: true };
      }
      // Stesso invio arrivato due volte: si risponde con la nota già scritta, se è proprio quella.
      const [gia] = await tx<RigaNota[]>`
        select ${COLONNE(tx)} from ${DA(tx)}
        where n.autore_id = ${s.operatoreId} and n.chiave_invio = ${chiave}`;
      const stessa =
        gia?.eliminata_il === null &&
        gia.azienda_id === id &&
        gia.tipo === tipo &&
        gia.testo === testo;
      if (!stessa) throw chiaveUsata();
      return { nota: mostra(gia, s.operatoreId), creata: false };
    });
    return reply.code(r.creata ? 201 : 200).send(r.nota);
  });

  app.put('/api/note/:id', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const nuovi = leggi(schemaTestoNota, req.body);
    return modifica(d, async (tx) => {
      const prima = await riserva(tx, id, s.operatoreId, 'modificabile');
      const campi = campiCambiati<Pick<RigaNota, 'tipo' | 'testo'>>(prima, nuovi);
      if (campi.length === 0) return mostra(prima, s.operatoreId);
      const adesso = d.orologio();
      await tx`update crm.nota set tipo = ${nuovi.tipo}, testo = ${nuovi.testo},
        modificata_il = ${adesso} where id = ${id}`;
      await registra(tx, req, {
        azione: 'nota.modificata',
        operatoreId: s.operatoreId,
        aziendaId: prima.azienda_id,
        dettagli: { nota: id, campi },
      });
      return mostra({ ...prima, ...nuovi, modificata_il: adesso }, s.operatoreId);
    });
  });

  app.delete('/api/note/:id', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    leggi(schemaVuoto, req.body);
    await modifica(d, async (tx) => {
      const n = await riserva(tx, id, s.operatoreId, 'eliminabile');
      // La data vera la mette il database.
      await tx`update crm.nota set eliminata_il = ${d.orologio()} where id = ${id}`;
      await registra(tx, req, {
        azione: 'nota.eliminata',
        operatoreId: s.operatoreId,
        aziendaId: n.azienda_id,
        dettagli: { nota: id, tipo: n.tipo, autoreId: n.autore_id },
      });
    });
    return reply.code(204).send();
  });
}
