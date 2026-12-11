/**
 * Menu per il cartello e la scheda allergeni (F-320, corsia B; docs/06). Lettura con gli stessi
 * permessi delle ricette, scrittura con `config_registri`. Gli allergeni dei piatti vengono
 * dalle ricette (F-303); il menu conserva l'impronta SHA-256 dell'ultima versione stampata e
 * risulta «da ristampare» quando il contenuto cambia. Il PDF è l'export `allergeni_menu`, che
 * decide la versione alla richiesta (`versioneDaStampare`).
 * Fonte: docs/ricerche/F-320-allergeni-comunicazione.md
 */
import { createHash } from 'node:crypto';
import {
  audit,
  creaMenuAllergeni,
  datiGrafoRicette,
  elencoMenuAllergeni,
  leggiMenuAllergeni,
  modificaMenuAllergeni,
  salvaVociMenuAllergeni,
  vociMenuAllergeni,
  withTenant,
  type Db,
  type RigaMenuAllergeni,
  type Tx,
  type VoceMenuAllergeni,
} from '@haccp/db';
import {
  piattiMenu,
  schemaDatiMenuAllergeni,
  schemaElencoMenuAllergeni,
  schemaErrore,
  schemaMenuAllergeni,
  schemaModificaMenuAllergeni,
  schemaParametriTenant,
  testoImprontaMenu,
  type DatiGrafoRicette,
  type MenuAllergeni,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 409: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const nomeDuplicato = () =>
  new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già un menu con questo nome');

const impronta = (m: Pick<RigaMenuAllergeni, 'nome' | 'note'>, piatti: MenuAllergeni['piatti']) =>
  createHash('sha256').update(testoImprontaMenu(m, piatti)).digest('hex');

function pubblico(
  m: RigaMenuAllergeni,
  voci: readonly VoceMenuAllergeni[],
  grafo: DatiGrafoRicette,
): MenuAllergeni {
  const piatti = piattiMenu(voci, grafo);
  return {
    id: m.id,
    nome: m.nome,
    note: m.note,
    attivo: m.attivo,
    versione: m.versione,
    stampatoIl: m.stampatoIl?.toISOString() ?? null,
    daRistampare: m.improntaStampata !== null && m.improntaStampata !== impronta(m, piatti),
    piatti,
  };
}

/** Per l'audit: solo i dati scritti dall'operatore. */
const datiAudit = (m: RigaMenuAllergeni, voci: readonly VoceMenuAllergeni[]) => ({
  nome: m.nome,
  note: m.note,
  attivo: m.attivo,
  voci: voci.map((v) => ({ ricettaId: v.ricettaId, sostituzioni: v.sostituzioni })),
});

async function leggiCompleto(tx: Tx, id: string) {
  const m = await leggiMenuAllergeni(tx, id);
  if (!m) throw nonTrovato();
  const voci = await vociMenuAllergeni(tx, id);
  return { m, voci };
}

/** Le ricette indicate devono esistere nell'azienda (la RLS nasconde quelle altrui). */
function controllaRicette(grafo: DatiGrafoRicette, voci: readonly { ricettaId: string }[]) {
  const note = new Set(grafo.ricette.map((r) => r.id));
  const mancanti = voci.filter((v) => !note.has(v.ricettaId));
  if (mancanti.length > 0)
    throw new ErroreApi(400, 'VALIDAZIONE', 'Ricetta non trovata', {
      voci: ['Ricetta non trovata'],
    });
}

const normalizza = (
  voci: readonly { ricettaId: string; sostituzioni?: string | null | undefined }[],
): VoceMenuAllergeni[] =>
  voci.map((v) => ({ ricettaId: v.ricettaId, sostituzioni: v.sostituzioni?.trim() || null }));

/**
 * F-320: versione da stampare. Se il contenuto è cambiato dall'ultima stampa (o non è mai stato
 * stampato) la versione sale di uno e si registrano impronta e data, con audit.
 */
export async function versioneDaStampare(tx: Tx, ctx: ContestoRichiesta, menuId: string) {
  const { m, voci } = await leggiCompleto(tx, menuId);
  const piatti = piattiMenu(voci, await datiGrafoRicette(tx));
  const attuale = impronta(m, piatti);
  if (attuale === m.improntaStampata && m.stampatoIl)
    return { menuId: m.id, versione: m.versione, stampatoIl: m.stampatoIl.toISOString() };
  const dopo = await modificaMenuAllergeni(tx, m.id, {
    versione: m.versione + 1,
    improntaStampata: attuale,
    stampatoIl: new Date(),
  });
  if (!dopo?.stampatoIl) throw nonTrovato();
  await audit(tx, contestoAudit(ctx), {
    azione: 'nuova_versione',
    entitaTipo: 'menu_allergeni',
    entitaId: m.id,
    prima: { versione: m.versione },
    dopo: { versione: dopo.versione },
  });
  return { menuId: m.id, versione: dopo.versione, stampatoIl: dopo.stampatoIl.toISOString() };
}

export function rotteMenuAllergeni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriMenu = z.object({ tenantId: z.uuid(), menuId: z.uuid() });

  app.get(
    '/allergeni/menu',
    {
      schema: {
        tags: ['allergeni'],
        summary: 'Menu con i piatti, gli allergeni e lo stato della stampa',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoMenuAllergeni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const grafo = await datiGrafoRicette(tx);
        const voci = await vociMenuAllergeni(tx);
        const menu = await elencoMenuAllergeni(tx);
        return {
          menu: menu.map((m) =>
            pubblico(
              m,
              voci.filter((v) => v.menuId === m.id),
              grafo,
            ),
          ),
        };
      });
    },
  );

  app.get(
    '/allergeni/menu/:menuId',
    {
      schema: {
        tags: ['allergeni'],
        summary: 'Un menu con i piatti e gli allergeni',
        security: [{ sessione: [] }],
        params: parametriMenu,
        response: { 200: schemaMenuAllergeni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { m, voci } = await leggiCompleto(tx, req.params.menuId);
        return pubblico(m, voci, await datiGrafoRicette(tx));
      });
    },
  );

  app.post(
    '/allergeni/menu',
    {
      schema: {
        tags: ['allergeni'],
        summary: 'Nuovo menu (carta, banco o vetrina) per il cartello allergeni',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiMenuAllergeni,
        response: { 201: schemaMenuAllergeni, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      const voci = normalizza(b.voci);
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const grafo = await datiGrafoRicette(tx);
        controllaRicette(grafo, voci);
        const m = await creaMenuAllergeni(tx, {
          tenantId: ctx.tenantId,
          nome: b.nome,
          note: b.note?.trim() || null,
          aggiornatoDa: ctx.userId,
        });
        if (!m) throw nomeDuplicato();
        await salvaVociMenuAllergeni(tx, ctx.tenantId, m.id, voci);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'menu_allergeni',
          entitaId: m.id,
          dopo: datiAudit(m, voci),
        });
        return pubblico(m, voci, grafo);
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/allergeni/menu/:menuId',
    {
      schema: {
        tags: ['allergeni'],
        summary: 'Modifica, riordina o disattiva un menu',
        security: [{ sessione: [] }],
        params: parametriMenu,
        body: schemaModificaMenuAllergeni,
        response: { 200: schemaMenuAllergeni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiCompleto(tx, req.params.menuId);
        const grafo = await datiGrafoRicette(tx);
        const voci = b.voci === undefined ? prima.voci : normalizza(b.voci);
        if (b.voci !== undefined) controllaRicette(grafo, voci);
        if (b.nome !== undefined && b.nome !== prima.m.nome) {
          const altri = await elencoMenuAllergeni(tx);
          if (altri.some((x) => x.id !== prima.m.id && x.nome === b.nome)) throw nomeDuplicato();
        }
        const m = await modificaMenuAllergeni(tx, prima.m.id, {
          ...(b.nome === undefined ? {} : { nome: b.nome }),
          ...(b.note === undefined ? {} : { note: b.note?.trim() || null }),
          ...(b.attivo === undefined ? {} : { attivo: b.attivo }),
          aggiornatoDa: ctx.userId,
        });
        if (!m) throw nonTrovato();
        if (b.voci !== undefined) await salvaVociMenuAllergeni(tx, ctx.tenantId, m.id, voci);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'menu_allergeni',
          entitaId: m.id,
          prima: datiAudit(prima.m, prima.voci),
          dopo: datiAudit(m, voci),
        });
        return pubblico(m, voci, grafo);
      });
    },
  );
}
