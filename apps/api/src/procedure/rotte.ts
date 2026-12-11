/**
 * Procedure operative dell'azienda (F-231, docs/06).
 *
 * - Catalogo: i 26 modelli del §22 delle Linee guida stanno in `@haccp/shared`
 *   (`CATALOGO_PROCEDURE`), strutturali e marcati "esempio"; adottarne uno ne copia il testo in
 *   una procedura dell'azienda (aziendale o di una sede) da adattare.
 * - Testo di lavoro: in `bozza` si modifica (`piano` in scrittura); l'approvazione con la firma
 *   (F-058, azione `approva`, `piano` in approvazione `A`) crea una versione in sola aggiunta, che
 *   diventa quella in vigore. Una modifica successiva riporta il testo in bozza senza toccare la
 *   versione in vigore.
 * - Collegamenti: chiavi delle sezioni del piano, modelli di registro e punti di controllo
 *   (della sede della procedura; aziendale ⇒ di qualsiasi sede dell'ambito).
 * - Il Dipendente (piano: "solo versione in vigore") vede solo le procedure approvate, con il
 *   testo approvato. Tutte le scritture nell'audit.
 */
import {
  aggiornaProcedura,
  audit,
  creaProcedura,
  creaVersioneProcedura,
  elencoPiani,
  elencoProcedure,
  leggiFirma,
  leggiProcedura,
  modelliRegistroDaTemplate,
  modelliRegistroPerId,
  nomiUtenti,
  puntiControlloPerId,
  sezioniVersione,
  versioniInVigore,
  versioniPiano,
  versioniProcedura,
  withTenant,
  type Db,
  type RigaProcedura,
  type RigaVersioneProcedura,
  type Tx,
} from '@haccp/db';
import {
  can,
  modelloProcedura,
  schemaApprovaProcedura,
  schemaArchiviaProcedura,
  schemaDatiProcedura,
  schemaElencoProcedure,
  schemaErrore,
  schemaFiltroProcedure,
  schemaNuovaProcedura,
  schemaParametriProcedura,
  schemaProcedura,
  schemaSezioniProcedura,
  SEZIONI_PIANO_PARTENZA,
  sezioniVuote,
  TIPOLOGIE_ATTIVITA,
  VERSIONE_CATALOGO_PROCEDURE,
  type ContenutoProcedura,
  type ElencoProcedure,
  type Procedura,
  type RiepilogoProcedura,
  type StatoProcedura,
  type TipologiaAttivita,
  type VersioneProcedura,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contenutoProcedura, hashCanonico } from '../firme/servizio.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

/** Il Dipendente legge il piano "solo nella versione in vigore" (docs/08). */
const soloInVigore = (ctx: ContestoRichiesta) => ctx.ruolo === 'dipendente';

const tipologieDi = (v: readonly string[]): TipologiaAttivita[] =>
  v.filter((x): x is TipologiaAttivita => (TIPOLOGIE_ATTIVITA as readonly string[]).includes(x));

type ContenutoGrezzo = ReturnType<typeof contenutoProcedura>;

const schemaContenutoGrezzo = z.object({
  titolo: z.string(),
  tipologie: z.array(z.string()),
  sezioni: schemaSezioniProcedura,
  sezioniPiano: z.array(z.string()),
  modelliRegistro: z.array(z.uuid()),
  puntiControllo: z.array(z.uuid()),
});

/** Titoli delle sezioni del piano: dal piano in vigore della sede (o aziendale), poi standard. */
async function titoliSezioniPiano(tx: Tx, sedeId: string | null): Promise<Map<string, string>> {
  const titoli = new Map(SEZIONI_PIANO_PARTENZA.map((s) => [s.chiave, s.titolo]));
  const piani = (await elencoPiani(tx)).filter((p) => p.sedeId === null || p.sedeId === sedeId);
  // Prima l'aziendale, poi quello della sede (che vince).
  piani.sort((a, b) => (a.sedeId === null ? -1 : 0) - (b.sedeId === null ? -1 : 0));
  for (const p of piani) {
    const v = (await versioniPiano(tx, p.id)).find((x) => x.stato === 'approvata');
    if (!v) continue;
    for (const s of await sezioniVersione(tx, v.id)) titoli.set(s.chiave, s.titolo);
  }
  return titoli;
}

/** Collegamenti risolti con i nomi (quelli non più visibili si omettono). */
async function contenutoPubblico(
  tx: Tx,
  sedeId: string | null,
  c: z.infer<typeof schemaContenutoGrezzo>,
  titoli: Map<string, string>,
): Promise<ContenutoProcedura> {
  const modelli = new Map(
    (await modelliRegistroPerId(tx, c.modelliRegistro)).map((m) => [m.id, m]),
  );
  const punti = new Map((await puntiControlloPerId(tx, c.puntiControllo)).map((p) => [p.id, p]));
  return {
    titolo: c.titolo,
    tipologie: tipologieDi(c.tipologie),
    sezioni: c.sezioni,
    sezioniPiano: c.sezioniPiano.map((k) => ({ chiave: k, titolo: titoli.get(k) ?? k })),
    modelliRegistro: c.modelliRegistro.flatMap((id) => {
      const m = modelli.get(id);
      return m ? [{ id, nome: m.nome }] : [];
    }),
    puntiControllo: c.puntiControllo.flatMap((id) => {
      const p = punti.get(id);
      return p && (sedeId === null || p.sedeId === sedeId)
        ? [{ id, nome: p.nome, sedeId: p.sedeId }]
        : [];
    }),
  };
}

async function versioniPubbliche(
  tx: Tx,
  p: RigaProcedura,
  righe: readonly RigaVersioneProcedura[],
  titoli: Map<string, string>,
): Promise<VersioneProcedura[]> {
  const nomi = await nomiUtenti(
    tx,
    righe.map((v) => v.approvataDa),
  );
  const risultato: VersioneProcedura[] = [];
  for (const v of righe) {
    const f = await leggiFirma(tx, v.firmaId);
    risultato.push({
      id: v.id,
      numero: v.numero,
      approvataIl: v.approvataIl.toISOString(),
      approvataDa: nomi.get(v.approvataDa) ?? '',
      metodoFirma: (f?.metodo ?? 'conferma_autenticata') as VersioneProcedura['metodoFirma'],
      contenuto: await contenutoPubblico(
        tx,
        p.sedeId,
        schemaContenutoGrezzo.parse(v.contenuto),
        titoli,
      ),
    });
  }
  return risultato;
}

async function dettaglio(tx: Tx, ctx: ContestoRichiesta, p: RigaProcedura): Promise<Procedura> {
  const titoli = await titoliSezioniPiano(tx, p.sedeId);
  const versioni = await versioniPubbliche(tx, p, await versioniProcedura(tx, p.id), titoli);
  const inVigore = versioni[0] ?? null;
  const soloApprovata = soloInVigore(ctx);
  if (soloApprovata && !inVigore) throw nonTrovato();
  const modello = p.modelloCodice ? modelloProcedura(p.modelloCodice) : undefined;
  const nomi = await nomiUtenti(tx, [p.creataDa]);
  return {
    id: p.id,
    sedeId: p.sedeId,
    modello: modello
      ? {
          codice: modello.codice,
          titolo: modello.titolo,
          versioneCatalogo: p.modelloVersione ?? VERSIONE_CATALOGO_PROCEDURE,
        }
      : null,
    stato: soloApprovata ? 'approvata' : (p.stato as StatoProcedura),
    archiviata: p.archiviata,
    contenuto:
      soloApprovata && inVigore
        ? inVigore.contenuto
        : await contenutoPubblico(tx, p.sedeId, contenutoProcedura(p), titoli),
    inVigore,
    versioni: soloApprovata ? (inVigore ? [inVigore] : []) : versioni,
    creataDa: nomi.get(p.creataDa) ?? '',
    aggiornataIl: p.aggiornatoIl.toISOString(),
    puoScrivere: can(ctx, 'piano', 'scrittura', p.sedeId),
    puoApprovare: !p.archiviata && can(ctx, 'piano', 'approvazione', p.sedeId),
  };
}

/** Procedura visibile a chi chiede (`piano` in lettura sulla sua sede), 404 altrimenti. */
async function proceduraVisibile(tx: Tx, ctx: ContestoRichiesta, id: string) {
  const p = await leggiProcedura(tx, id);
  if (!p || !can(ctx, 'piano', 'lettura', p.sedeId)) throw nonTrovato();
  return p;
}

/** Collegamenti scritti: modelli dell'azienda, punti della sede (aziendale ⇒ visibili). */
async function controllaCollegamenti(
  tx: Tx,
  sedeId: string | null,
  b: z.output<typeof schemaDatiProcedura>,
) {
  const modelli = new Set((await modelliRegistroPerId(tx, b.modelliRegistro)).map((m) => m.id));
  if (b.modelliRegistro.some((id) => !modelli.has(id))) {
    throw new ErroreApi(422, 'MODELLO_NON_VALIDO', 'Modello di registro non trovato');
  }
  const punti = new Map((await puntiControlloPerId(tx, b.puntiControllo)).map((p) => [p.id, p]));
  for (const id of b.puntiControllo) {
    const p = punti.get(id);
    if (!p || (sedeId !== null && p.sedeId !== sedeId)) {
      throw new ErroreApi(
        422,
        'PUNTO_NON_VALIDO',
        'Punto di controllo non trovato nella sede della procedura',
      );
    }
  }
}

/** Riepilogo per l'elenco (manuale e ispezione usano `inVigore`). */
function riepilogo(
  ctx: ContestoRichiesta,
  p: RigaProcedura,
  v: RigaVersioneProcedura | undefined,
): RiepilogoProcedura {
  const titoloInVigore = v ? schemaContenutoGrezzo.parse(v.contenuto).titolo : null;
  const solo = soloInVigore(ctx);
  return {
    id: p.id,
    titolo: solo && titoloInVigore ? titoloInVigore : p.titolo,
    sedeId: p.sedeId,
    modelloCodice: p.modelloCodice,
    tipologie: tipologieDi(p.tipologie),
    stato: solo ? 'approvata' : (p.stato as StatoProcedura),
    archiviata: p.archiviata,
    inVigore:
      v && titoloInVigore !== null
        ? { numero: v.numero, titolo: titoloInVigore, approvataIl: v.approvataIl.toISOString() }
        : null,
    aggiornataIl: p.aggiornatoIl.toISOString(),
  };
}

/**
 * F-231: procedure visibili della sede (e aziendali) con una versione in vigore, per la modalità
 * ispezione e il manuale. Chi chiama verifica `piano` in lettura sulla sede.
 */
export async function procedureInVigore(
  tx: Tx,
  ctx: ContestoRichiesta,
  sedeId: string,
): Promise<
  { id: string; titolo: string; aziendale: boolean; versione: number; approvataIl: string }[]
> {
  const vigenti = await versioniInVigore(tx);
  return (await elencoProcedure(tx)).flatMap((p) => {
    const v = vigenti.get(p.id);
    if (!v || p.archiviata) return [];
    if (p.sedeId !== null && p.sedeId !== sedeId) return [];
    if (!can(ctx, 'piano', 'lettura', p.sedeId)) return [];
    return [
      {
        id: p.id,
        titolo: schemaContenutoGrezzo.parse(v.contenuto).titolo,
        aziendale: p.sedeId === null,
        versione: v.numero,
        approvataIl: v.approvataIl.toISOString(),
      },
    ];
  });
}

export function rotteProcedure(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/procedure',
    {
      schema: {
        tags: ['piano'],
        summary: 'Procedure operative visibili (aziendali e delle sedi), con la versione in vigore',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid() }),
        querystring: schemaFiltroProcedure,
        response: { 200: schemaElencoProcedure, ...errori },
      },
    },
    async (req): Promise<ElencoProcedure> => {
      const ctx = contesto(req);
      const f = req.query;
      if (f.sede) richiedi(ctx, 'piano', 'lettura', f.sede);
      else richiedi(ctx, 'piano', 'lettura', null);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const vigenti = await versioniInVigore(tx);
        const procedure = (await elencoProcedure(tx)).flatMap((p) => {
          if (f.sede && p.sedeId !== null && p.sedeId !== f.sede) return [];
          if (!can(ctx, 'piano', 'lettura', p.sedeId)) return [];
          if (p.archiviata && f.archiviate !== true) return [];
          const v = vigenti.get(p.id);
          if ((f.inVigore === true || soloInVigore(ctx)) && !v) return [];
          if (f.tipologia && !p.tipologie.includes(f.tipologia)) return [];
          return [riepilogo(ctx, p, v)];
        });
        return { procedure, puoScrivere: can(ctx, 'piano', 'scrittura', f.sede ?? null) };
      });
    },
  );

  app.post(
    '/procedure',
    {
      schema: {
        tags: ['piano'],
        summary: 'Adotta un modello del catalogo (o crea una procedura vuota) in bozza',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid() }),
        body: schemaNuovaProcedura,
        response: { 201: schemaProcedura, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      richiedi(ctx, 'piano', 'scrittura', b.sedeId);
      const modello = b.modelloCodice ? modelloProcedura(b.modelloCodice) : undefined;
      const titolo = b.titolo ?? modello?.titolo;
      if (!titolo) throw new ErroreApi(400, 'TITOLO_OBBLIGATORIO', 'Indica il titolo');
      const risposta = await withTenant(db, contestoDb(ctx), async (tx) => {
        // Registri proposti: i modelli attivi dell'azienda nati dai template del modello.
        const modelliRegistro = modello
          ? (await modelliRegistroDaTemplate(tx, modello.templateRegistro)).map((m) => m.id)
          : [];
        const p = await creaProcedura(tx, {
          tenantId: ctx.tenantId,
          sedeId: b.sedeId,
          modelloCodice: modello?.codice ?? null,
          modelloVersione: modello ? VERSIONE_CATALOGO_PROCEDURE : null,
          titolo,
          tipologie: modello ? [...modello.tipologie] : [],
          sezioni: modello ? { ...modello.sezioni } : sezioniVuote(),
          sezioniPiano: modello ? [...modello.sezioniPiano] : [],
          modelliRegistro,
          puntiControllo: [],
          creataDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'procedura',
          entitaId: p.id,
          sedeId: p.sedeId,
          dopo: {
            modelloCodice: p.modelloCodice,
            modelloVersione: p.modelloVersione,
            titolo: p.titolo,
            sedeId: p.sedeId,
          },
        });
        return dettaglio(tx, ctx, p);
      });
      return reply.code(201).send(risposta);
    },
  );

  app.get(
    '/procedure/:proceduraId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Procedura con testo di lavoro, versione in vigore e storico delle versioni',
        security: [{ sessione: [] }],
        params: schemaParametriProcedura,
        response: { 200: schemaProcedura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) =>
        dettaglio(tx, ctx, await proceduraVisibile(tx, ctx, req.params.proceduraId)),
      );
    },
  );

  app.put(
    '/procedure/:proceduraId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica il testo di lavoro (una procedura approvata torna in bozza)',
        security: [{ sessione: [] }],
        params: schemaParametriProcedura,
        body: schemaDatiProcedura,
        response: { 200: schemaProcedura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await proceduraVisibile(tx, ctx, req.params.proceduraId);
        richiedi(ctx, 'piano', 'scrittura', p.sedeId);
        if (p.archiviata) {
          throw new ErroreApi(
            409,
            'PROCEDURA_ARCHIVIATA',
            'Ripristina la procedura per modificarla',
          );
        }
        await controllaCollegamenti(tx, p.sedeId, b);
        const nuovi = {
          titolo: b.titolo,
          tipologie: [...new Set(b.tipologie)],
          sezioni: b.sezioni,
          sezioniPiano: [...new Set(b.sezioniPiano)],
          modelliRegistro: [...new Set(b.modelliRegistro)],
          puntiControllo: [...new Set(b.puntiControllo)],
        };
        const prima = contenutoProcedura(p);
        const confronto = contenutoProcedura({ ...p, ...nuovi });
        const cambiato = hashCanonico(prima) !== hashCanonico(confronto);
        const dopo = await aggiornaProcedura(tx, p.id, {
          ...nuovi,
          // Una modifica sostanziale riporta in bozza (la versione in vigore resta).
          ...(cambiato ? { stato: 'bozza' } : {}),
        });
        if (!dopo) throw nonTrovato();
        if (cambiato) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'procedura',
            entitaId: p.id,
            sedeId: p.sedeId,
            prima: { ...prima, stato: p.stato },
            dopo: { ...contenutoProcedura(dopo), stato: dopo.stato },
          });
        }
        return dettaglio(tx, ctx, dopo);
      });
    },
  );

  app.post(
    '/procedure/:proceduraId/approva',
    {
      schema: {
        tags: ['piano'],
        summary: 'Approva il testo di lavoro con la propria firma: nuova versione in vigore',
        security: [{ sessione: [] }],
        params: schemaParametriProcedura,
        body: schemaApprovaProcedura,
        response: { 200: schemaProcedura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await proceduraVisibile(tx, ctx, req.params.proceduraId);
        richiedi(ctx, 'piano', 'approvazione', p.sedeId);
        if (p.archiviata) {
          throw new ErroreApi(
            409,
            'PROCEDURA_ARCHIVIATA',
            'Ripristina la procedura per approvarla',
          );
        }
        if (p.stato === 'approvata') {
          throw new ErroreApi(409, 'GIA_APPROVATA', 'Questo testo è già la versione in vigore');
        }
        const contenuto: ContenutoGrezzo = contenutoProcedura(p);
        const f = await leggiFirma(tx, req.body.firmaId);
        if (
          f?.entitaTipo !== 'procedura' ||
          f.entitaId !== p.id ||
          f.azione !== 'approva' ||
          f.utenteId !== ctx.userId ||
          f.hashContenuto !== hashCanonico(contenuto)
        ) {
          throw new ErroreApi(422, 'FIRMA_OBBLIGATORIA', 'Serve la tua firma sul testo attuale');
        }
        const precedenti = await versioniProcedura(tx, p.id);
        const numero = (precedenti[0]?.numero ?? 0) + 1;
        const v = await creaVersioneProcedura(tx, {
          tenantId: ctx.tenantId,
          proceduraId: p.id,
          sedeId: p.sedeId,
          numero,
          contenuto,
          firmaId: f.id,
          approvataDa: ctx.userId,
        });
        const dopo = await aggiornaProcedura(tx, p.id, { stato: 'approvata' });
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'approva',
          entitaTipo: 'procedura',
          entitaId: p.id,
          sedeId: p.sedeId,
          prima: { stato: p.stato, versioneInVigore: precedenti[0]?.numero ?? null },
          dopo: { stato: 'approvata', versioneInVigore: numero, versioneId: v.id, firmaId: f.id },
        });
        return dettaglio(tx, ctx, dopo);
      });
    },
  );

  app.post(
    '/procedure/:proceduraId/archiviazione',
    {
      schema: {
        tags: ['piano'],
        summary: 'Archivia o ripristina una procedura (non si cancella)',
        security: [{ sessione: [] }],
        params: schemaParametriProcedura,
        body: schemaArchiviaProcedura,
        response: { 200: schemaProcedura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await proceduraVisibile(tx, ctx, req.params.proceduraId);
        richiedi(ctx, 'piano', 'scrittura', p.sedeId);
        if (p.archiviata === req.body.archiviata) return dettaglio(tx, ctx, p);
        const dopo = await aggiornaProcedura(tx, p.id, { archiviata: req.body.archiviata });
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: req.body.archiviata ? 'archivia' : 'ripristina',
          entitaTipo: 'procedura',
          entitaId: p.id,
          sedeId: p.sedeId,
          prima: { archiviata: p.archiviata },
          dopo: { archiviata: dopo.archiviata },
        });
        return dettaglio(tx, ctx, dopo);
      });
    },
  );
}
