/**
 * Igiene del personale (F-220, corsia B): disponibilità degli addetti alla manipolazione degli
 * alimenti (Reg. CE 852/2004, All. II, cap. VIII, punto 2). Dato relativo alla salute: lo vedono
 * e lo gestiscono solo Amministratore e Responsabile HACCP (accesso selettivo, art. 2-septies
 * d.lgs. 196/2003), per gli addetti delle proprie sedi; l'addetto vede il proprio stato e può
 * segnalare di non essere disponibile. Motivo da elenco chiuso, niente diagnosi; l'audit e le
 * notifiche non contengono il motivo, le notifiche nemmeno il nome
 * (docs/ricerche/F-220-igiene-personale.md).
 */
import {
  accodaNotifica,
  addettoDiUtente,
  apriNonDisponibilita,
  audit,
  cancellaNonDisponibilita,
  chiudiNonDisponibilita,
  elencoAddetti,
  leggiAddetto,
  leggiConservazioneIgiene,
  leggiNonDisponibilita,
  nonDisponibilitaInCorso,
  periodiNonDisponibilita,
  salvaConservazioneIgiene,
  withTenant,
  type Db,
  type RigaAddetto,
  type RigaNonDisponibilita,
  type Tx,
} from '@haccp/db';
import {
  dataLocale,
  MOTIVI_NON_DISPONIBILITA,
  RUOLI_IDONEITA,
  schemaChiudiNonDisponibilita,
  schemaDisponibilitaPersonale,
  schemaErrore,
  schemaImpostazioniIgienePersonale,
  schemaMiaDisponibilita,
  schemaNuovaNonDisponibilita,
  schemaParametriTenant,
  schemaPeriodoNonDisponibilita,
  type MotivoNonDisponibilita,
  type PeriodoNonDisponibilita,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, type ContestoRichiesta } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const negato = () =>
  new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');

/** Solo Amministratore e Responsabile HACCP (accesso selettivo ai dati relativi alla salute). */
function richiediGestore(ctx: ContestoRichiesta) {
  if (!(RUOLI_IDONEITA as readonly string[]).includes(ctx.ruolo)) throw negato();
}

/** Come gli addetti: chi vede solo alcune sedi vede gli addetti senza sede o di una sua sede. */
const visibile = (ctx: ContestoRichiesta, a: RigaAddetto) =>
  ctx.sedi === '*' || a.sedi.length === 0 || a.sedi.some((s) => ctx.sedi.includes(s));

const motivo = (m: string): MotivoNonDisponibilita =>
  (MOTIVI_NON_DISPONIBILITA as readonly string[]).includes(m)
    ? (m as MotivoNonDisponibilita)
    : 'altro';

const giorni = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;

function pubblico(
  r: RigaNonDisponibilita,
  addetti: readonly RigaAddetto[],
  oggi: string,
  conservazione: number | null,
): PeriodoNonDisponibilita {
  const a = addetti.find((x) => x.id === r.addettoId);
  return {
    id: r.id,
    addettoId: r.addettoId,
    addetto: a ? `${a.nome} ${a.cognome}` : '',
    motivo: motivo(r.motivo),
    segnalataDaAddetto: r.segnalataDaAddetto,
    dal: r.dal,
    al: r.al,
    daCancellare:
      r.al !== null && conservazione !== null && giorni(oggi) - giorni(r.al) > conservazione,
  };
}

/** Nell'audit solo addetto e date: il motivo resta nella tabella ad accesso selettivo. */
const fotografia = (r: RigaNonDisponibilita) => ({
  addettoId: r.addettoId,
  dal: r.dal,
  al: r.al,
  segnalataDaAddetto: r.segnalataDaAddetto,
});

export function rotteIgienePersonale(
  istanza: FastifyInstance,
  {
    db,
    smistaNotifiche = () => Promise.resolve(),
    adesso = () => new Date(),
  }: { db: Db; smistaNotifiche?: (tenantId: string) => Promise<void>; adesso?: () => Date },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = z.object({ tenantId: z.uuid(), periodoId: z.uuid() });

  /** Avviso al responsabile: senza nome né motivo, solo il collegamento all'app. */
  const avvisa = (tx: Tx, ctx: ContestoRichiesta, r: RigaNonDisponibilita) =>
    accodaNotifica(tx, {
      tenantId: ctx.tenantId,
      sedeId: null,
      evento: 'personale.non_disponibile',
      chiave: `idoneita:${r.id}`,
      titolo: 'Disponibilità del personale da verificare',
      corpo: 'Un addetto non è disponibile alla manipolazione degli alimenti.',
      link: `/t/${ctx.tenantId}/personale/disponibilita`,
      ruoli: [...RUOLI_IDONEITA],
      escludi: [ctx.userId],
    });

  async function apri(
    tx: Tx,
    ctx: ContestoRichiesta,
    d: { addettoId: string; motivo: string; dal: string; segnalataDaAddetto: boolean },
  ) {
    if (await nonDisponibilitaInCorso(tx, d.addettoId)) {
      throw new ErroreApi(409, 'GIA_NON_DISPONIBILE', 'L’addetto è già segnato non disponibile');
    }
    const r = await apriNonDisponibilita(tx, {
      ...d,
      tenantId: ctx.tenantId,
      registratoDa: ctx.userId,
    });
    await audit(tx, contestoAudit(ctx), {
      azione: 'crea',
      entitaTipo: 'idoneita_manipolazione',
      entitaId: r.id,
      dopo: fotografia(r),
    });
    await avvisa(tx, ctx, r);
    return r;
  }

  app.get(
    '/personale/disponibilita',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Disponibilità alla manipolazione degli addetti (Amministratore e Responsabile)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaDisponibilitaPersonale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediGestore(ctx);
      const oggi = dataLocale(adesso());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const conservazione = await leggiConservazioneIgiene(tx);
        const tutti = await elencoAddetti(tx, {});
        const visibili = tutti.filter((a) => visibile(ctx, a));
        const periodi = (await periodiNonDisponibilita(tx))
          .filter((p) => visibili.some((a) => a.id === p.addettoId))
          .map((p) => pubblico(p, tutti, oggi, conservazione));
        return {
          impostazioni: { conservazioneGiorni: conservazione },
          addetti: visibili
            .filter((a) => a.attivo)
            .map((a) => ({
              addettoId: a.id,
              nome: `${a.nome} ${a.cognome}`,
              inCorso: periodi.find((p) => p.addettoId === a.id && p.al === null) ?? null,
            })),
          storico: periodi.filter((p) => p.al !== null),
        };
      });
    },
  );

  app.post(
    '/personale/disponibilita',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Segna un addetto non disponibile alla manipolazione da una data',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNuovaNonDisponibilita,
        response: { 201: schemaPeriodoNonDisponibilita, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiediGestore(ctx);
      const oggi = dataLocale(adesso());
      if (req.body.dal > oggi)
        throw new ErroreApi(422, 'DATA_NEL_FUTURO', 'La data non può essere nel futuro');
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const a = await leggiAddetto(tx, req.body.addettoId);
        if (!a || !visibile(ctx, a)) throw nonTrovato();
        const nuovo = await apri(tx, ctx, { ...req.body, segnalataDaAddetto: false });
        return pubblico(nuovo, [a], oggi, null);
      });
      await smistaNotifiche(ctx.tenantId);
      return reply.code(201).send(r);
    },
  );

  app.post(
    '/personale/disponibilita/:periodoId/chiudi',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'L’addetto è di nuovo disponibile dalla data indicata',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaChiudiNonDisponibilita,
        response: { 200: schemaPeriodoNonDisponibilita, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediGestore(ctx);
      const oggi = dataLocale(adesso());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiNonDisponibilita(tx, req.params.periodoId);
        const a = prima ? await leggiAddetto(tx, prima.addettoId) : null;
        if (!prima || !a || !visibile(ctx, a)) throw nonTrovato();
        if (prima.al !== null) throw new ErroreApi(409, 'GIA_CHIUSO', 'Il periodo è già chiuso');
        if (req.body.al < prima.dal || req.body.al > oggi)
          throw new ErroreApi(422, 'DATA_NON_VALIDA', 'Data non valida');
        const dopo = await chiudiNonDisponibilita(tx, prima.id, req.body.al, ctx.userId);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'idoneita_manipolazione',
          entitaId: dopo.id,
          prima: fotografia(prima),
          dopo: fotografia(dopo),
        });
        return pubblico(dopo, [a], oggi, null);
      });
    },
  );

  app.delete(
    '/personale/disponibilita/:periodoId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Cancella un periodo chiuso (fine della conservazione)',
        security: [{ sessione: [] }],
        params: parametri,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiediGestore(ctx);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiNonDisponibilita(tx, req.params.periodoId);
        const a = prima ? await leggiAddetto(tx, prima.addettoId) : null;
        if (!prima || !a || !visibile(ctx, a)) throw nonTrovato();
        if (prima.al === null)
          throw new ErroreApi(409, 'PERIODO_IN_CORSO', 'Prima chiudi il periodo');
        await cancellaNonDisponibilita(tx, prima.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'idoneita_manipolazione',
          entitaId: prima.id,
          prima: fotografia(prima),
        });
      });
      return reply.code(204).send(null);
    },
  );

  app.put(
    '/personale/disponibilita/impostazioni',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Conservazione dei periodi chiusi (giorni dopo la fine, o nessuna)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaImpostazioniIgienePersonale,
        response: { 200: schemaImpostazioniIgienePersonale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      // La conservazione la decide il titolare (Amministratore).
      if (ctx.ruolo !== 'admin') throw negato();
      const { conservazioneGiorni } = req.body;
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiConservazioneIgiene(tx);
        await salvaConservazioneIgiene(tx, ctx.tenantId, conservazioneGiorni);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'impostazioni_igiene_personale',
          entitaId: ctx.tenantId,
          prima: { conservazioneGiorni: prima },
          dopo: { conservazioneGiorni },
        });
      });
      return { conservazioneGiorni };
    },
  );

  app.get(
    '/personale/disponibilita/mia',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'La propria disponibilità alla manipolazione',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaMiaDisponibilita, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const a = await addettoDiUtente(tx, ctx.userId);
        if (!a) return { addetto: false, nonDisponibileDal: null };
        const r = await nonDisponibilitaInCorso(tx, a.id);
        return { addetto: true, nonDisponibileDal: r?.dal ?? null };
      });
    },
  );

  app.post(
    '/personale/disponibilita/segnalazione',
    {
      schema: {
        tags: ['anagrafica'],
        summary:
          'L’addetto segnala di non poter manipolare alimenti (cap. VIII, punto 2): avvisa il responsabile',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 201: schemaMiaDisponibilita, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const oggi = dataLocale(adesso());
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const a = await addettoDiUtente(tx, ctx.userId);
        if (!a?.attivo)
          throw new ErroreApi(422, 'ADDETTO_NON_COLLEGATO', 'Non sei collegato a un addetto');
        return apri(tx, ctx, {
          addettoId: a.id,
          motivo: 'sintomi_segnalati',
          dal: oggi,
          segnalataDaAddetto: true,
        });
      });
      await smistaNotifiche(ctx.tenantId);
      return reply.code(201).send({ addetto: true, nonDisponibileDal: r.dal });
    },
  );
}
