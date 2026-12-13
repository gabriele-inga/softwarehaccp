/**
 * Modalità ispezione (F-148, docs/06): vista unica della sede in sola lettura con piano in
 * vigore, registri del periodo, NC, documenti e attestati validi, DDT e lotti. Ogni sezione
 * compare solo con il permesso di lettura della sua funzione; l'avvio va nell'audit.
 */
import {
  audit,
  contaStoricoPulizie,
  elencoDdt,
  elencoLotti,
  elencoNc,
  elencoPiani,
  leggiSede,
  riepilogoRegistri,
  storicoPulizie,
  verificheDelPeriodo,
  versioniPiano,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  can,
  dataLocale,
  giornoLocale,
  GIORNI_ISPEZIONE_PREDEFINITI,
  haFunzione,
  MAX_PULIZIE_ISPEZIONE,
  schemaEsitoVoce,
  schemaErrore,
  schemaIspezione,
  schemaParametriSede,
  schemaPeriodoIspezione,
  type Ispezione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { documentiValidi } from '../documenti/rotte.js';
import { ErroreApi } from '../errori.js';
import { anagraficaIspezione } from '../dati-legali/rotte.js';
import { attestatiValidi } from '../formazione/rotte.js';
import { manualeIspezione } from '../manuali/rotte.js';
import { procedureInVigore } from '../procedure/rotte.js';
import { riepilogoRiesame } from '../riesame/rotte.js';
import { analisiIspezione } from '../analisi/rotte.js';
import { esecuzionePubblica } from '../registri/piano-pulizie.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

/** Giorno di calendario spostato di `n` giorni. */
function spostaGiorno(giorno: string, n: number): string {
  const d = new Date(`${giorno}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function rotteIspezione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/ispezione',
    {
      schema: {
        tags: ['ispezione'],
        summary: 'Vista per l’ispezione della sede in un periodo (predefinito quello della sede)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaPeriodoIspezione,
        response: { 200: schemaIspezione, ...errori },
      },
    },
    async (req): Promise<Ispezione> => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const vede = (f: Parameters<typeof can>[1]) => can(ctx, f, 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const sede = await leggiSede(tx, sedeId);
        if (!sede) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const al = req.query.al ?? dataLocale(new Date());
        const dal =
          req.query.dal ??
          spostaGiorno(al, 1 - (sede.giorniIspezione ?? GIORNI_ISPEZIONE_PREDEFINITI));
        const da = giornoLocale(dal).inizio;
        const a = giornoLocale(al).fine;

        let piani: Ispezione['piani'] = null;
        if (vede('piano')) {
          piani = [];
          for (const p of await elencoPiani(tx)) {
            if (p.sedeId !== null && p.sedeId !== sedeId) continue;
            const v = (await versioniPiano(tx, p.id)).find((x) => x.stato === 'approvata');
            if (v)
              piani.push({
                id: p.id,
                titolo: p.titolo,
                aziendale: p.sedeId === null,
                versione: v.numero,
                approvataIl: v.approvataIl?.toISOString() ?? null,
                // F-228: ultimo riesame firmato e prossima scadenza.
                riesame: await riepilogoRiesame(tx, p),
              });
          }
        }
        let nc: Ispezione['nc'] = null;
        if (vede('nc')) {
          const voci = new Map(
            [
              ...(await elencoNc(tx, sedeId, { stato: 'attive' })),
              ...(await elencoNc(tx, sedeId, { da, a })),
            ].map((n) => [n.id, n]),
          );
          nc = [...voci.values()]
            .sort((x, y) => y.rilevataIl.getTime() - x.rilevataIl.getTime())
            .map((n) => ({
              id: n.id,
              codice: n.codice,
              titolo: n.titolo,
              stato: n.stato as NonNullable<Ispezione['nc']>[number]['stato'],
              rilevataIl: n.rilevataIl.toISOString(),
            }));
        }
        return {
          sedeId,
          dal,
          al,
          piani,
          // F-231: procedure operative in vigore della sede e aziendali.
          procedure: vede('piano') ? await procedureInVigore(tx, ctx, sedeId) : null,
          registri: (await riepilogoRegistri(tx, sedeId, da, a)).map((r) => ({
            ...r,
            ultima: r.ultima.toISOString(),
          })),
          nc,
          // F-173: pulizie e sanificazioni del periodo, con addetto e inserimenti tardivi.
          pulizie: {
            voci: (await storicoPulizie(tx, { sedeId, da, a, limite: MAX_PULIZIE_ISPEZIONE }))
              .slice(0, MAX_PULIZIE_ISPEZIONE)
              .map(esecuzionePubblica),
            totale: await contaStoricoPulizie(tx, { sedeId, da, a }),
          },
          // F-222: esiti delle analisi di laboratorio campionate nel periodo (registri).
          analisi: await analisiIspezione(tx, sedeId, dal, al),
          documenti: vede('documenti') ? await documentiValidi(tx, ctx, sedeId) : null,
          // F-174: manuale HACCP della sede in evidenza.
          manuale: vede('documenti') ? await manualeIspezione(tx, ctx, sedeId) : null,
          // F-171: titolare, sede legale, REA, PEC e SCIA della sede con gli allegati.
          anagrafica: vede('anagrafica') ? await anagraficaIspezione(tx, ctx, sedeId) : null,
          attestati: vede('formazione') ? await attestatiValidi(tx, ctx, sedeId) : null,
          ddt: (await elencoDdt(tx, sedeId, { dal, al })).map((d) => ({
            id: d.ddt.id,
            numero: d.ddt.numero,
            data: d.ddt.data,
            fornitore: d.fornitore,
          })),
          lottiInGiacenza: (await elencoLotti(tx, sedeId, { giacenza: true })).length,
          // F-163: audit interni del periodo, se inclusi nel piano dell'azienda.
          verifiche:
            vede('piano') && haFunzione(ctx, 'audit_interni')
              ? (await verificheDelPeriodo(tx, sedeId, { dal, al, da, a })).map((v) => ({
                  id: v.id,
                  titolo: v.titolo,
                  pianificataIl: v.pianificataIl,
                  stato:
                    v.stato === 'completata' ? ('completata' as const) : ('pianificata' as const),
                  eseguitaIl: v.eseguitaIl?.toISOString() ?? null,
                  nonConformi: Object.values(
                    z.record(z.string(), schemaEsitoVoce).parse(v.esiti),
                  ).filter((e) => e.esito === 'non_conforme').length,
                }))
              : null,
        };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/ispezione/avvio',
    {
      schema: {
        tags: ['ispezione'],
        summary: 'Registra nell’audit l’attivazione della modalità ispezione',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaPeriodoIspezione.optional(),
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId)))
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        await audit(tx, contestoAudit(ctx), {
          azione: 'avvio_ispezione',
          entitaTipo: 'sede',
          entitaId: sedeId,
          sedeId,
          dopo: { dal: req.body?.dal ?? null, al: req.body?.al ?? null },
        });
      });
      return reply.code(204).send(null);
    },
  );
}
