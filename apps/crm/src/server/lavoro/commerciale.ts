/** F-350: dati commerciali, etichette e referenti di un'azienda (docs/12-crm.md §4). */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { STATI_COMMERCIALI } from '../aziende/filtri.js';
import {
  commercialeDi,
  etichetteDi,
  referentiDi,
  trovaAzienda,
  type Referente,
} from '../aziende/scheda.js';
import type { Dipendenze } from '../contesto.js';
import { ErroreCrm } from '../errori.js';
import { MASSIMO_ETICHETTE } from '../etichette/rotte.js';
import { registra } from '../registro.js';
import { giorno, leggi, schemaId } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import {
  almenoUno,
  almenoUnoOltreVersione,
  campiCambiati,
  controllaAssegnatario,
  controllaVersione,
  modifica,
  nonTrovato,
  riga,
  riservaAzienda,
  schemaElimina,
  soloCampi,
  versione,
  type Tx,
} from './comuni.js';

/** Escono tutti insieme nella scheda, senza pagine. */
export const MASSIMO_REFERENTI = 50;
const MASSIMO_ETICHETTE_AZIENDA = 20;

export const schemaCommerciale = z
  .strictObject({
    statoCommerciale: z.enum(STATI_COMMERCIALI).optional(),
    fineProva: giorno.nullable().optional(),
    assegnatarioId: z.uuid().nullable().optional(),
  })
  .refine(almenoUno);

const idEtichette = z.array(z.uuid()).max(MASSIMO_ETICHETTE).default([]);
/** Solo le differenze: una pagina vecchia non toglie un'etichetta appena messa da un altro. */
export const schemaEtichetteAzienda = z
  .strictObject({ aggiungi: idEtichette, togli: idEtichette })
  .refine(({ aggiungi, togli }) => {
    const tutte = [...aggiungi, ...togli];
    return tutte.length > 0 && new Set(tutte).size === tutte.length;
  });

/** Cifre, spazi e i segni usati nei numeri; almeno tre cifre. */
const telefono = riga(40).refine(
  (t) => /^[0-9+()./ -]+$/.test(t) && t.replaceAll(/[^0-9]/g, '').length >= 3,
);
const campiReferente = {
  nome: riga(200),
  ruolo: riga(120).nullable(),
  telefono: telefono.nullable(),
  email: riga(254).pipe(z.email()).nullable(),
  principale: z.boolean(),
};
export const schemaReferente = z.strictObject({
  nome: campiReferente.nome,
  ruolo: campiReferente.ruolo.default(null),
  telefono: campiReferente.telefono.default(null),
  email: campiReferente.email.default(null),
  principale: campiReferente.principale.default(false),
});
export const schemaReferenteParziale = z
  .strictObject({
    nome: campiReferente.nome.optional(),
    ruolo: campiReferente.ruolo.optional(),
    telefono: campiReferente.telefono.optional(),
    email: campiReferente.email.optional(),
    principale: campiReferente.principale.optional(),
    versione,
  })
  .refine(almenoUnoOltreVersione);

interface DatiCommerciali {
  statoCommerciale: string;
  fineProva: string | null;
  assegnatarioId: string | null;
}

/** Il referente con la riga e il turno della sua azienda già presi. */
async function riservaReferente(
  tx: Tx,
  id: string,
): Promise<{ aziendaId: string; prima: Referente }> {
  const [di] = await tx<{ azienda_id: string }[]>`
    select azienda_id from crm.referente where id = ${id}`;
  if (!di) throw nonTrovato();
  await riservaAzienda(tx, di.azienda_id);
  const [prima] = await tx<Referente[]>`
    select id, nome, ruolo, telefono, email, principale, versione from crm.referente
    where id = ${id} and eliminato_il is null for update`;
  if (!prima) throw nonTrovato();
  return { aziendaId: di.azienda_id, prima };
}

/** Uno solo per azienda: gli altri smettono di esserlo prima, con il turno già preso. */
const togliPrincipale = (tx: Tx, aziendaId: string, adesso: Date) => tx`
  update crm.referente set principale = false, aggiornato_il = ${adesso}
  where azienda_id = ${aziendaId} and principale and eliminato_il is null`;

export function rotteCommerciale(app: FastifyInstance, d: Dipendenze): void {
  app.put('/api/aziende/:id/commerciale', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const nuovi = leggi(schemaCommerciale, req.body);
    return modifica(d, async (tx) => {
      await trovaAzienda(tx, id);
      await riservaAzienda(tx, id);
      const [prima] = await tx<DatiCommerciali[]>`
        select stato_commerciale as "statoCommerciale", fine_prova::text as "fineProva",
          assegnatario_id as "assegnatarioId"
        from crm.azienda_scheda where azienda_id = ${id}`;
      if (!prima) throw nonTrovato();
      const campi = campiCambiati<DatiCommerciali>(prima, nuovi);
      if (campi.length > 0) {
        const dopo = { ...prima, ...soloCampi<DatiCommerciali>({ ...prima, ...nuovi }, campi) };
        // Chi era già scritto può restare anche se nel frattempo è stato disattivato.
        if (campi.includes('assegnatarioId') && dopo.assegnatarioId) {
          await controllaAssegnatario(tx, dopo.assegnatarioId);
        }
        await tx`
          update crm.azienda_scheda set stato_commerciale = ${dopo.statoCommerciale},
            fine_prova = ${dopo.fineProva}, assegnatario_id = ${dopo.assegnatarioId},
            aggiornato_il = ${d.orologio()}, aggiornato_da = ${s.operatoreId}
          where azienda_id = ${id}`;
        await registra(tx, req, {
          azione: 'azienda.commerciale_modificata',
          operatoreId: s.operatoreId,
          aziendaId: id,
          dettagli: { campi, prima: soloCampi(prima, campi), dopo: soloCampi(dopo, campi) },
        });
      }
      return commercialeDi(tx, id);
    });
  });

  app.put('/api/aziende/:id/etichette', async (req) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { aggiungi, togli } = leggi(schemaEtichetteAzienda, req.body);
    return modifica(d, async (tx) => {
      await trovaAzienda(tx, id);
      await riservaAzienda(tx, id);
      // Bloccate contro l'eliminazione fino alla fine: o ci sono tutte, o non si cambia niente.
      const esistenti = await tx`
        select id from crm.etichetta where id = any(${aggiungi}::uuid[]) order by id for key share`;
      if (esistenti.length !== aggiungi.length) throw nonTrovato();
      const prima = (await etichetteDi(tx, id)).map((e) => e.id);
      const aggiunte = aggiungi.filter((e) => !prima.includes(e));
      const tolte = togli.filter((e) => prima.includes(e));
      if (
        aggiunte.length > 0 &&
        prima.length + aggiunte.length - tolte.length > MASSIMO_ETICHETTE_AZIENDA
      ) {
        throw new ErroreCrm(409, 'TROPPE_ETICHETTE', 'Questa azienda ha già troppe etichette');
      }
      if (aggiunte.length + tolte.length > 0) {
        await tx`delete from crm.azienda_etichetta
          where azienda_id = ${id} and etichetta_id = any(${tolte}::uuid[])`;
        await tx`insert into crm.azienda_etichetta (azienda_id, etichetta_id)
          select ${id}::uuid, x from unnest(${aggiunte}::uuid[]) as x`;
        await registra(tx, req, {
          azione: 'azienda.etichette_modificate',
          operatoreId: s.operatoreId,
          aziendaId: id,
          dettagli: { aggiunte, tolte },
        });
      }
      return { etichette: await etichetteDi(tx, id) };
    });
  });

  app.post('/api/aziende/:id/referenti', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const r = leggi(schemaReferente, req.body);
    const creato = await modifica(d, async (tx) => {
      await trovaAzienda(tx, id);
      await riservaAzienda(tx, id);
      if ((await referentiDi(tx, id)).length >= MASSIMO_REFERENTI) {
        throw new ErroreCrm(409, 'TROPPI_REFERENTI', 'Questa azienda ha già troppi referenti');
      }
      const adesso = d.orologio();
      if (r.principale) await togliPrincipale(tx, id, adesso);
      const [nuovo] = await tx<Referente[]>`
        insert into crm.referente
          (azienda_id, nome, ruolo, telefono, email, principale, creato_il, aggiornato_il, creato_da)
        values (${id}, ${r.nome}, ${r.ruolo}, ${r.telefono}, ${r.email}, ${r.principale},
          ${adesso}, ${adesso}, ${s.operatoreId})
        returning id, nome, ruolo, telefono, email, principale, versione`;
      if (!nuovo) throw new Error('referente non creato');
      await registra(tx, req, {
        azione: 'referente.creato',
        operatoreId: s.operatoreId,
        aziendaId: id,
        dettagli: { referente: nuovo.id },
      });
      return nuovo;
    });
    return reply.code(201).send(creato);
  });

  app.put('/api/referenti/:id', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { versione: vista, ...nuovi } = leggi(schemaReferenteParziale, req.body);
    const referente = await modifica(d, async (tx) => {
      const { aziendaId, prima } = await riservaReferente(tx, id);
      const campi = campiCambiati<Referente>(prima, nuovi);
      // Già com'è chiesto: niente da scrivere e nessun dato in risposta, qualunque sia la versione.
      if (campi.length === 0) return null;
      controllaVersione(prima, vista);
      const dopo: Referente = { ...prima, ...soloCampi<Referente>({ ...prima, ...nuovi }, campi) };
      const adesso = d.orologio();
      if (campi.includes('principale') && dopo.principale) {
        await togliPrincipale(tx, aziendaId, adesso);
      }
      const [salvato] = await tx<Referente[]>`
        update crm.referente set nome = ${dopo.nome}, ruolo = ${dopo.ruolo},
          telefono = ${dopo.telefono}, email = ${dopo.email}, principale = ${dopo.principale},
          aggiornato_il = ${adesso}
        where id = ${id}
        returning id, nome, ruolo, telefono, email, principale, versione`;
      if (!salvato) throw nonTrovato();
      await registra(tx, req, {
        azione: 'referente.modificato',
        operatoreId: s.operatoreId,
        aziendaId,
        dettagli: { referente: id, campi },
      });
      return salvato;
    });
    return referente ?? reply.code(204).send();
  });

  app.delete('/api/referenti/:id', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    const { versione: vista } = leggi(schemaElimina, req.body);
    await modifica(d, async (tx) => {
      const { aziendaId, prima } = await riservaReferente(tx, id);
      controllaVersione(prima, vista);
      await tx`update crm.referente set eliminato_il = ${d.orologio()} where id = ${id}`;
      await registra(tx, req, {
        azione: 'referente.eliminato',
        operatoreId: s.operatoreId,
        aziendaId,
        dettagli: { referente: id },
      });
    });
    return reply.code(204).send();
  });
}
