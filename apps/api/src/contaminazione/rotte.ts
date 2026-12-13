/**
 * Matrice della contaminazione crociata (F-321, corsia B; docs/06). Di sede: lettura con `piano`
 * in lettura sulla sede, scrittura con `piano` in scrittura. Righe mai cancellate (si
 * disattivano), ogni modifica nell'audit log. Il PDF è l'export `contaminazione_crociata`.
 * F-323: ogni riga può indicare il prodotto di pulizia (F-225) con il suo dosaggio.
 * Fonte: docs/ricerche/F-321-contaminazione-crociata.md
 */
import {
  audit,
  creaContaminazione,
  elencoContaminazioni,
  leggiContaminazione,
  leggiProdottoPulizia,
  leggiSede,
  leggiVocePulizie,
  modificaContaminazione,
  withTenant,
  type Db,
  type RigaContaminazione,
  type RigaProdottoPulizia,
  type Tx,
} from '@haccp/db';
import {
  pulizieRichieste,
  schemaContaminazione,
  schemaDatiContaminazione,
  schemaElencoContaminazioni,
  schemaErrore,
  schemaModificaContaminazione,
  schemaParametriSede,
  type CodiceAllergene,
  type Contaminazione,
  type MisuraContaminazione,
  type TipoContaminazione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

export function contaminazionePubblica(
  r: RigaContaminazione,
  superficie: string | null,
  prodotto: RigaProdottoPulizia | null,
): Contaminazione {
  return {
    id: r.id,
    sedeId: r.sedeId,
    sorgente: r.sorgente,
    destinazione: r.destinazione,
    tipo: r.tipo as TipoContaminazione,
    allergeni: r.allergeni as CodiceAllergene[],
    categoriaPericolo: r.categoriaPericolo as Contaminazione['categoriaPericolo'],
    misure: r.misure as MisuraContaminazione[],
    descrizioneMisure: r.descrizioneMisure,
    responsabile: r.responsabile,
    vocePulizia:
      r.vocePuliziaId && superficie !== null ? { id: r.vocePuliziaId, superficie } : null,
    prodottoPulizia:
      r.prodottoPuliziaId && prodotto
        ? {
            id: prodotto.id,
            nome: prodotto.nome,
            dosaggio: prodotto.dosaggio,
            tempoContattoMinuti: prodotto.tempoContattoMinuti,
            risciacquo: prodotto.risciacquo,
            attivo: prodotto.attivo,
          }
        : null,
    attiva: r.attiva,
  };
}

/** La voce del piano pulizie collegata deve essere della stessa sede. */
async function superficieVoce(tx: Tx, id: string | null, sedeId: string) {
  if (!id) return null;
  const v = await leggiVocePulizie(tx, id, sedeId);
  if (!v)
    throw new ErroreApi(400, 'VALIDAZIONE', 'Voce del piano pulizie non trovata', {
      vocePuliziaId: ['Voce del piano pulizie non trovata'],
    });
  return v.superficie;
}

/**
 * F-323: il prodotto di pulizia dell'azienda. Un prodotto nuovo deve essere attivo; quello già
 * collegato resta anche se poi viene disattivato (come per le voci del piano, F-225).
 */
async function prodottoCollegato(tx: Tx, id: string | null, giaCollegato: string | null) {
  if (!id) return null;
  const p = await leggiProdottoPulizia(tx, id);
  if (!p || (!p.attivo && id !== giaCollegato))
    throw new ErroreApi(400, 'VALIDAZIONE', 'Prodotto di pulizia non valido', {
      prodottoPuliziaId: ['Prodotto non trovato o disattivato'],
    });
  return p;
}

/** Per l'audit: i campi della riga, con l'id della voce del piano pulizie. */
const datiAudit = (r: RigaContaminazione) => ({
  sorgente: r.sorgente,
  destinazione: r.destinazione,
  tipo: r.tipo,
  allergeni: r.allergeni,
  categoriaPericolo: r.categoriaPericolo,
  misure: r.misure,
  descrizioneMisure: r.descrizioneMisure,
  responsabile: r.responsabile,
  vocePuliziaId: r.vocePuliziaId,
  prodottoPuliziaId: r.prodottoPuliziaId,
  attiva: r.attiva,
});

const pulita = (v: string | null | undefined) => v?.trim() || null;

export function rotteContaminazione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRiga = schemaParametriSede.extend({ id: z.uuid() });

  app.get(
    '/sedi/:sedeId/contaminazioni',
    {
      schema: {
        tags: ['piano'],
        summary: 'Matrice della contaminazione crociata della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoContaminazioni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'lettura', sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return elencoContaminazioni(tx, sedeId);
      });
      return { righe: righe.map((r) => contaminazionePubblica(r.riga, r.superficie, r.prodotto)) };
    },
  );

  app.post(
    '/sedi/:sedeId/contaminazioni',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuova coppia sorgente → destinazione con le misure',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiContaminazione,
        response: { 201: schemaContaminazione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const superficie = await superficieVoce(tx, b.vocePuliziaId ?? null, sedeId);
        const prodotto = await prodottoCollegato(tx, b.prodottoPuliziaId ?? null, null);
        const riga = await creaContaminazione(tx, ctx.tenantId, sedeId, {
          sorgente: b.sorgente,
          destinazione: b.destinazione,
          tipo: b.tipo,
          allergeni: b.tipo === 'allergene' ? (b.allergeni ?? []) : [],
          categoriaPericolo: b.categoriaPericolo,
          misure: b.misure,
          descrizioneMisure: pulita(b.descrizioneMisure),
          responsabile: pulita(b.responsabile),
          vocePuliziaId: b.vocePuliziaId ?? null,
          prodottoPuliziaId: b.prodottoPuliziaId ?? null,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'contaminazione_crociata',
          entitaId: riga.id,
          sedeId,
          dopo: datiAudit(riga),
        });
        return contaminazionePubblica(riga, superficie, prodotto);
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/sedi/:sedeId/contaminazioni/:id',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica o disattiva una coppia della matrice',
        security: [{ sessione: [] }],
        params: parametriRiga,
        body: schemaModificaContaminazione,
        response: { 200: schemaContaminazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, id } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiContaminazione(tx, id, sedeId);
        if (!prima) throw nonTrovato();
        const tipo = b.tipo ?? (prima.tipo as TipoContaminazione);
        const misure = b.misure ?? prima.misure;
        if (pulizieRichieste(tipo, misure))
          throw new ErroreApi(400, 'VALIDAZIONE', 'Serve la pulizia', {
            misure: [
              'Con attrezzature o contenitori condivisi per gli allergeni serve la pulizia con il controllo dei residui visibili',
            ],
          });
        const vocePuliziaId = b.vocePuliziaId === undefined ? prima.vocePuliziaId : b.vocePuliziaId;
        const superficie = await superficieVoce(tx, vocePuliziaId, sedeId);
        const prodottoPuliziaId =
          b.prodottoPuliziaId === undefined ? prima.prodottoPuliziaId : b.prodottoPuliziaId;
        const prodotto = await prodottoCollegato(tx, prodottoPuliziaId, prima.prodottoPuliziaId);
        const allergeni = tipo === 'allergene' ? (b.allergeni ?? prima.allergeni) : [];
        const dopo = await modificaContaminazione(tx, id, sedeId, {
          ...(b.sorgente === undefined ? {} : { sorgente: b.sorgente }),
          ...(b.destinazione === undefined ? {} : { destinazione: b.destinazione }),
          ...(b.categoriaPericolo === undefined ? {} : { categoriaPericolo: b.categoriaPericolo }),
          ...(b.descrizioneMisure === undefined
            ? {}
            : { descrizioneMisure: pulita(b.descrizioneMisure) }),
          ...(b.responsabile === undefined ? {} : { responsabile: pulita(b.responsabile) }),
          ...(b.attiva === undefined ? {} : { attiva: b.attiva }),
          tipo,
          misure,
          allergeni,
          vocePuliziaId,
          prodottoPuliziaId,
          aggiornatoDa: ctx.userId,
        });
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'contaminazione_crociata',
          entitaId: id,
          sedeId,
          prima: datiAudit(prima),
          dopo: datiAudit(dopo),
        });
        return contaminazionePubblica(dopo, superficie, prodotto);
      });
    },
  );
}
