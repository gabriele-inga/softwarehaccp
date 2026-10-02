/**
 * Manutenzioni (F-048, docs/06): piani per attrezzatura (frequenza configurabile, prossima data)
 * e interventi programmati o straordinari con esito, esecutore e allegati. Un intervento
 * programmato sposta la prossima data del piano; con esito negativo si può aprire una NC.
 */
import {
  audit,
  creaPianoManutenzione,
  inserisciIntervento,
  leggiAttrezzatura,
  leggiFile,
  leggiFornitore,
  leggiPianoManutenzione,
  modificaPianoManutenzione,
  pianiAttivi,
  withTenant,
  type Db,
  type RigaIntervento,
  type RigaPianoManutenzione,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  prossimaData,
  statoScadenza,
  schemaErrore,
  schemaFrequenzaManutenzione,
  schemaIntervento,
  schemaModificaPianoManutenzione,
  schemaNuovoIntervento,
  schemaNuovoPianoManutenzione,
  schemaParametriAttrezzatura,
  schemaParametriPianoManutenzione,
  schemaPianoManutenzione,
  type Intervento,
  type PianoManutenzione,
  type Scadenza,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { puoLeggereAttrezzature } from './rotte.js';
import { apriNc } from '../nc/servizio.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

export const pianoPubblico = (p: RigaPianoManutenzione): PianoManutenzione => ({
  id: p.id,
  attrezzaturaId: p.attrezzaturaId,
  descrizione: p.descrizione,
  frequenza: schemaFrequenzaManutenzione.parse(p.frequenza),
  prossimaIl: p.prossimaIl,
  preavvisoGiorni: p.preavvisoGiorni,
  fornitoreId: p.fornitoreId,
  attivo: p.attivo,
});

export const interventoPubblico = (i: RigaIntervento): Intervento => ({
  id: i.id,
  attrezzaturaId: i.attrezzaturaId,
  pianoId: i.pianoId,
  tipo: i.tipo as Intervento['tipo'],
  eseguitoIl: i.eseguitoIl,
  eseguitoDaTesto: i.eseguitoDaTesto,
  esito: i.esito as Intervento['esito'],
  note: i.note,
  allegati: i.allegati,
  ncId: i.ncId,
});

/** I piani sono configurazione: manutenzioni o registri in gestione. */
function richiediGestionePiani(ctx: ContestoRichiesta, sedeId: string) {
  if (!can(ctx, 'config_registri', 'gestione', sedeId))
    richiedi(ctx, 'manutenzioni', 'gestione', sedeId);
}

async function attrezzaturaOppure404(tx: Tx, id: string, sedeId: string) {
  const a = await leggiAttrezzatura(tx, id, sedeId);
  if (!a) throw nonTrovato();
  return a;
}

async function controllaFornitore(tx: Tx, fornitoreId: string | null | undefined) {
  if (fornitoreId && !(await leggiFornitore(tx, fornitoreId))) {
    throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
  }
}

/** F-157: piani scaduti o nel preavviso, per chi può vedere le attrezzature della loro sede. */
export async function scadenzeManutenzioni(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  tutte = false,
): Promise<Scadenza[]> {
  const oggi = dataLocale(new Date());
  const righe = await pianiAttivi(tx, sede);
  return righe.flatMap(({ piano: p, attrezzatura }) => {
    const stato = statoScadenza(p.prossimaIl, p.preavvisoGiorni, oggi);
    return puoLeggereAttrezzature(ctx, p.sedeId) &&
      (stato === 'in_scadenza' || stato === 'scaduto' || (tutte && stato === 'valido'))
      ? [
          {
            tipo: 'manutenzione' as const,
            id: p.id,
            attrezzaturaId: p.attrezzaturaId,
            titolo: `${attrezzatura}: ${p.descrizione}`,
            sedeId: p.sedeId,
            scadenza: p.prossimaIl,
            stato,
          },
        ]
      : [];
  });
}

export function rotteManutenzioni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId/piani',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Nuovo piano di manutenzione (frequenza e prossima data, nessun default)',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
        body: schemaNuovoPianoManutenzione,
        response: { 201: schemaPianoManutenzione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      richiediGestionePiani(ctx, sedeId);
      const b = req.body;
      const piano = await withTenant(db, contestoDb(ctx), async (tx) => {
        await attrezzaturaOppure404(tx, attrezzaturaId, sedeId);
        await controllaFornitore(tx, b.fornitoreId);
        const p = pianoPubblico(
          await creaPianoManutenzione(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            attrezzaturaId,
            descrizione: b.descrizione,
            frequenza: b.frequenza,
            prossimaIl: b.prossimaIl,
            preavvisoGiorni: b.preavvisoGiorni ?? null,
            fornitoreId: b.fornitoreId ?? null,
          }),
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'manutenzione_piano',
          entitaId: p.id,
          sedeId,
          dopo: { ...p },
        });
        return p;
      });
      return reply.code(201).send(piano);
    },
  );

  app.patch(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId/piani/:pianoId',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Modifica o disattiva un piano di manutenzione',
        security: [{ sessione: [] }],
        params: schemaParametriPianoManutenzione,
        body: schemaModificaPianoManutenzione,
        response: { 200: schemaPianoManutenzione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId, pianoId } = req.params;
      richiediGestionePiani(ctx, sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await attrezzaturaOppure404(tx, attrezzaturaId, sedeId);
        const prima = await leggiPianoManutenzione(tx, pianoId, attrezzaturaId);
        if (!prima) throw nonTrovato();
        await controllaFornitore(tx, b.fornitoreId);
        const riga = await modificaPianoManutenzione(tx, pianoId, {
          ...(b.descrizione === undefined ? {} : { descrizione: b.descrizione }),
          ...(b.frequenza === undefined ? {} : { frequenza: b.frequenza }),
          ...(b.prossimaIl === undefined ? {} : { prossimaIl: b.prossimaIl }),
          ...(b.fornitoreId === undefined ? {} : { fornitoreId: b.fornitoreId }),
          ...(b.preavvisoGiorni === undefined ? {} : { preavvisoGiorni: b.preavvisoGiorni }),
          ...(b.attivo === undefined ? {} : { attivo: b.attivo }),
        });
        if (!riga) throw nonTrovato();
        const [p, d] = [pianoPubblico(prima), pianoPubblico(riga)];
        const chiavi = (Object.keys(d) as (keyof PianoManutenzione)[]).filter(
          (k) => JSON.stringify(p[k]) !== JSON.stringify(d[k]),
        );
        if (chiavi.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'manutenzione_piano',
            entitaId: pianoId,
            sedeId,
            prima: Object.fromEntries(chiavi.map((k) => [k, p[k]])),
            dopo: Object.fromEntries(chiavi.map((k) => [k, d[k]])),
          });
        }
        return d;
      });
    },
  );

  app.post(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId/interventi',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Registra un intervento (il programmato aggiorna la prossima data del piano)',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
        body: schemaNuovoIntervento,
        response: { 201: schemaIntervento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      richiedi(ctx, 'manutenzioni', 'scrittura', sedeId);
      const b = req.body;
      if (b.apriNc) richiedi(ctx, 'nc', 'scrittura', sedeId);
      const intervento = await withTenant(db, contestoDb(ctx), async (tx) => {
        const a = await attrezzaturaOppure404(tx, attrezzaturaId, sedeId);
        const piano = b.pianoId ? await leggiPianoManutenzione(tx, b.pianoId, a.id) : null;
        if (b.pianoId && !piano?.attivo) {
          throw new ErroreApi(
            422,
            'PIANO_NON_VALIDO',
            'Piano di manutenzione inesistente o non attivo',
          );
        }
        for (const fileId of b.allegati ?? []) {
          const f = await leggiFile(tx, fileId);
          if (f?.stato !== 'caricato' || f.funzionalita !== 'manutenzioni' || f.sedeId !== sedeId) {
            throw new ErroreApi(
              422,
              'ALLEGATO_NON_VALIDO',
              'Allegato non caricato o di un’altra sede',
            );
          }
        }
        const nc = b.apriNc
          ? await apriNc(tx, ctx, {
              sedeId,
              origine: 'manuale',
              titolo: `${a.nome}: intervento di manutenzione con esito negativo`,
              descrizione: [piano?.descrizione, b.note].filter(Boolean).join(' — ') || null,
              rilevataIl: new Date(`${b.eseguitoIl}T12:00:00Z`),
            })
          : null;
        const riga = await inserisciIntervento(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          attrezzaturaId: a.id,
          pianoId: piano?.id ?? null,
          tipo: b.tipo,
          eseguitoIl: b.eseguitoIl,
          eseguitoDaTesto: b.eseguitoDaTesto,
          esito: b.esito,
          note: b.note ?? null,
          allegati: b.allegati ?? [],
          ncId: nc?.id ?? null,
          registratoDa: ctx.userId,
        });
        const pubblico = interventoPubblico(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'manutenzione_intervento',
          entitaId: riga.id,
          sedeId,
          dopo: { ...pubblico },
        });
        if (piano) {
          const prossimaIl = prossimaData(
            b.eseguitoIl,
            schemaFrequenzaManutenzione.parse(piano.frequenza),
          );
          await modificaPianoManutenzione(tx, piano.id, { prossimaIl });
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'manutenzione_piano',
            entitaId: piano.id,
            sedeId,
            prima: { prossimaIl: piano.prossimaIl },
            dopo: { prossimaIl, interventoId: riga.id },
          });
        }
        return pubblico;
      });
      return reply.code(201).send(intervento);
    },
  );
}
