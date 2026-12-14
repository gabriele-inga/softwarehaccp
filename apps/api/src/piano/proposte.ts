/**
 * Proposte di aggiornamento del piano (F-152, docs/06): una modifica della configurazione
 * (nuovo punto di controllo, attrezzatura, modello di registro, fornitore) crea una proposta per
 * ogni piano interessato (aziendale o della stessa sede). Il piano in vigore non cambia: la
 * proposta si accoglie preparando una revisione in bozza (da approvare con F-064) o si ignora.
 */
import {
  audit,
  copiaContenutoVersione,
  creaProposte,
  creaVersionePiano,
  elencoPiani,
  gestisciProposte,
  leggiPiano,
  leggiProposta,
  proposteAperte,
  versioniPiano,
  withTenant,
  type Db,
  type RigaProposta,
  type Tx,
} from '@haccp/db';
import {
  can,
  EVENTI_PROPOSTA,
  schemaElencoProposte,
  schemaErrore,
  schemaPreparaRevisione,
  schemaProposta,
  schemaVoceVersionePiano,
  type EventoProposta,
  type Proposta,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { soloVersioneInVigore } from './in-vigore.js';
import { versioniPubbliche } from './revisioni.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const parametriPiano = z.object({ tenantId: z.uuid(), pianoId: z.uuid() });

const propostaPubblica = (r: RigaProposta): Proposta => ({
  id: r.id,
  // F-228: anche le modifiche decise in un riesame periodico.
  evento: z
    .enum(['punto_controllo', 'attrezzatura', 'modello_registro', 'fornitore', 'riesame'])
    .parse(r.evento),
  entitaId: r.entitaId,
  descrizione: r.descrizione,
  sezioni: r.sezioni,
  creataIl: r.creatoIl.toISOString(),
});

/**
 * Una proposta per ogni piano interessato: aziendali e (se la modifica è di una sede) quelli
 * della stessa sede. Nella transazione della modifica, senza toccare i piani.
 */
export async function proponiAggiornamento(
  tx: Tx,
  ctx: ContestoRichiesta,
  d: { evento: EventoProposta; entitaId: string; sedeId: string | null; descrizione: string },
): Promise<void> {
  const piani = (await elencoPiani(tx)).filter(
    (p) => p.sedeId === null || d.sedeId === null || p.sedeId === d.sedeId,
  );
  await creaProposte(
    tx,
    piani.map((p) => ({
      tenantId: ctx.tenantId,
      pianoId: p.id,
      evento: d.evento,
      entitaTipo: d.evento,
      entitaId: d.entitaId,
      descrizione: d.descrizione,
      sezioni: [...EVENTI_PROPOSTA[d.evento]],
    })),
  );
}

async function pianoVisibile(tx: Tx, ctx: ContestoRichiesta, pianoId: string) {
  const p = await leggiPiano(tx, pianoId);
  if (!p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
  // F-332: le proposte riguardano la prossima revisione, non la versione in vigore.
  if (soloVersioneInVigore(ctx)) throw nonTrovato();
  return p;
}

export function rotteProposte(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/piani/:pianoId/proposte',
    {
      schema: {
        tags: ['piano'],
        summary: 'Proposte di aggiornamento aperte del piano',
        security: [{ sessione: [] }],
        params: parametriPiano,
        response: { 200: schemaElencoProposte, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await pianoVisibile(tx, ctx, req.params.pianoId);
        return { proposte: (await proposteAperte(tx, p.id)).map(propostaPubblica) };
      });
    },
  );

  app.post(
    '/piani/:pianoId/proposte/prepara',
    {
      schema: {
        tags: ['piano'],
        summary:
          'Accoglie le proposte nella revisione in bozza (preparandola dall’approvata se manca)',
        security: [{ sessione: [] }],
        params: parametriPiano,
        body: schemaPreparaRevisione,
        response: { 200: schemaVoceVersionePiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await pianoVisibile(tx, ctx, req.params.pianoId);
        richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
        const aperte = await proposteAperte(tx, p.id);
        const scelte = aperte.filter((x) => req.body.proposte.includes(x.id));
        if (scelte.length !== req.body.proposte.length) {
          throw new ErroreApi(422, 'PROPOSTA_NON_VALIDA', 'Proposta inesistente o già gestita');
        }
        const versioni = await versioniPiano(tx, p.id);
        if (versioni.some((v) => v.stato === 'in_approvazione')) {
          throw new ErroreApi(
            409,
            'REVISIONE_IN_APPROVAZIONE',
            'Una revisione è in approvazione: riportala in bozza o attendi l’esito',
          );
        }
        const note = scelte.map((x) => `- ${x.descrizione}`).join('\n');
        let bozza = versioni.find((v) => v.stato === 'bozza');
        if (!bozza) {
          const base = versioni.find((v) => v.stato === 'approvata') ?? versioni[0];
          bozza = await creaVersionePiano(tx, {
            tenantId: ctx.tenantId,
            pianoId: p.id,
            numero: Math.max(0, ...versioni.map((v) => v.numero)) + 1,
            noteRevisione: `Aggiornamenti proposti:\n${note}`,
          });
          if (base) await copiaContenutoVersione(tx, ctx.tenantId, base.id, bozza.id);
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'piano_versione',
            entitaId: bozza.id,
            sedeId: p.sedeId,
            dopo: { pianoId: p.id, numero: bozza.numero, copiaDi: base?.numero ?? null },
          });
        }
        await gestisciProposte(
          tx,
          scelte.map((x) => x.id),
          { stato: 'accolta', utenteId: ctx.userId, versioneId: bozza.id },
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'accogli_proposte',
          entitaTipo: 'piano_versione',
          entitaId: bozza.id,
          sedeId: p.sedeId,
          dopo: { proposte: scelte.map((x) => x.id) },
        });
        const [pubblica] = await versioniPubbliche(tx, [bozza]);
        if (!pubblica) throw nonTrovato();
        return pubblica;
      });
    },
  );

  app.post(
    '/proposte/:propostaId/ignora',
    {
      schema: {
        tags: ['piano'],
        summary: 'Ignora una proposta di aggiornamento',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), propostaId: z.uuid() }),
        response: { 200: schemaProposta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiProposta(tx, req.params.propostaId);
        if (!r) throw nonTrovato();
        const p = await pianoVisibile(tx, ctx, r.pianoId);
        richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
        if (r.stato !== 'aperta') {
          throw new ErroreApi(409, 'PROPOSTA_GESTITA', 'La proposta è già stata gestita');
        }
        await gestisciProposte(tx, [r.id], {
          stato: 'ignorata',
          utenteId: ctx.userId,
          versioneId: null,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'ignora',
          entitaTipo: 'proposta_piano',
          entitaId: r.id,
          sedeId: p.sedeId,
          prima: { stato: 'aperta' },
          dopo: { stato: 'ignorata', descrizione: r.descrizione },
        });
        return propostaPubblica(r);
      });
    },
  );
}
