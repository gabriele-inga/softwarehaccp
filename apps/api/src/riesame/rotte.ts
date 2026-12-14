/**
 * Riesame periodico documentato del piano HACCP e del manuale (F-228, docs/06).
 *
 * - Scadenza configurata sul piano (intervallo, prossimo riesame, preavviso): nessun default,
 *   senza configurazione nulla scade. Configurarla richiede `piano` in gestione.
 * - Registro: il riesame nasce in `bozza` (`piano` in scrittura) e si modifica finché non viene
 *   firmato; la conferma con la firma (F-058, azione `conferma`) richiede l'approvazione `A` sul
 *   piano. Alla firma: le proposte collegate (F-152) con esito "nessuna modifica" si chiudono come
 *   ignorate; con "modifiche necessarie" nasce una proposta aperta con le modifiche decise (le
 *   collegate restano aperte e si accolgono insieme nella revisione); il prossimo riesame si
 *   ricalcola dall'intervallo.
 * - Scadenze unificate, dashboard e avvisi del worker (`piano.riesame_scaduto`).
 * Tutto nell'audit; la sede è quella del piano (aziendale ⇒ qualsiasi sede dell'ambito).
 */
import {
  aggiornaRiesame,
  audit,
  configuraRiesamePiano,
  creaProposte,
  creaRiesame,
  elencoManuali,
  elencoPiani,
  gestisciProposte,
  leggiDocumento,
  leggiFile,
  leggiFirma,
  leggiPiano,
  leggiProposta,
  leggiRiesame,
  leggiVersioneDocumento,
  leggiVersionePiano,
  nomiUtenti,
  proposteAperte,
  riesamiPiano,
  ultimoRiesameFirmato,
  versioniDocumento,
  versioniPiano,
  withTenant,
  type Db,
  type RigaPiano,
  type RigaRiesame,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  prossimaData,
  schemaConfermaRiesame,
  schemaConfigurazioneRiesame,
  schemaDatiRiesame,
  schemaErrore,
  schemaFrequenzaManutenzione,
  schemaParametriRiesame,
  schemaRegistroRiesame,
  schemaRiesame,
  statoScadenzaRiesame,
  type EsitoRiesame,
  type ManualeRiesame,
  type Proposta,
  type RegistroRiesame,
  type RiepilogoRiesame,
  type Riesame,
  type Scadenza,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contenutoRiesame, hashCanonico } from '../firme/servizio.js';
import { soloVersioneInVigore, versioneLeggibile } from '../piano/in-vigore.js';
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
const parametriPiano = z.object({ tenantId: z.uuid(), pianoId: z.uuid() });
const intervalloDi = (v: unknown) => (v === null ? null : schemaFrequenzaManutenzione.parse(v));

const configurazioneDi = (p: RigaPiano) => ({
  intervallo: intervalloDi(p.riesameIntervallo),
  prossimoIl: p.riesameProssimoIl,
  preavvisoGiorni: p.riesamePreavvisoGiorni,
});

/** Piano visibile a chi chiede (`piano` in lettura sulla sua sede), 404 altrimenti. */
async function pianoVisibile(tx: Tx, ctx: ContestoRichiesta, pianoId: string) {
  const p = await leggiPiano(tx, pianoId);
  if (!p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
  return p;
}

async function riesameVisibile(tx: Tx, ctx: ContestoRichiesta, riesameId: string) {
  const r = await leggiRiesame(tx, riesameId);
  if (!r) throw nonTrovato();
  return { r, p: await pianoVisibile(tx, ctx, r.pianoId) };
}

const propostaPubblica = (r: Awaited<ReturnType<typeof proposteAperte>>[number]): Proposta => ({
  id: r.id,
  evento: r.evento as Proposta['evento'],
  entitaId: r.entitaId,
  descrizione: r.descrizione,
  sezioni: r.sezioni,
  creataIl: r.creatoIl.toISOString(),
});

/** Riesami nel formato dell'api, con nomi, versioni, proposte e firma. */
async function riesamiPubblici(tx: Tx, righe: readonly RigaRiesame[]): Promise<Riesame[]> {
  const firme = new Map(
    (
      await Promise.all(righe.flatMap((r) => (r.firmaId ? [leggiFirma(tx, r.firmaId)] : [])))
    ).flatMap((f) => (f ? [[f.id, f] as const] : [])),
  );
  const nomi = await nomiUtenti(tx, [
    ...righe.map((r) => r.registratoDa),
    ...[...firme.values()].map((f) => f.utenteId),
  ]);
  const risultato: Riesame[] = [];
  for (const r of righe) {
    const pv = r.pianoVersioneId ? await leggiVersionePiano(tx, r.pianoVersioneId) : null;
    const mv = r.manualeVersioneId ? await leggiVersioneDocumento(tx, r.manualeVersioneId) : null;
    const md = mv ? await leggiDocumento(tx, mv.documentoId) : null;
    const proposte = [];
    for (const id of r.proposte) {
      const x = await leggiProposta(tx, id);
      if (x) proposte.push({ id: x.id, descrizione: x.descrizione, stato: x.stato });
    }
    const f = r.firmaId ? firme.get(r.firmaId) : undefined;
    risultato.push({
      id: r.id,
      pianoId: r.pianoId,
      stato: r.stato as Riesame['stato'],
      eseguitoIl: r.eseguitoIl,
      esito: r.esito as EsitoRiesame,
      eseguitoDaTesto: r.eseguitoDaTesto,
      modifiche: r.modifiche,
      note: r.note,
      pianoVersione: pv ? { id: pv.id, numero: pv.numero } : null,
      // Il manuale si mostra solo a chi vede la sua sede (RLS su documento_versione).
      manualeVersione:
        mv && md ? { id: mv.id, documentoId: md.id, titolo: md.titolo, numero: mv.numero } : null,
      proposte,
      propostaId: r.propostaId,
      allegati: r.allegati,
      registratoDa: nomi.get(r.registratoDa) ?? '',
      firma: f
        ? {
            id: f.id,
            utente: nomi.get(f.utenteId) ?? '',
            firmataIl: f.firmataIl.toISOString(),
            metodo: f.metodo as 'conferma_autenticata' | 'grafometrica',
          }
        : null,
    });
  }
  return risultato;
}

/**
 * F-258: il Dipendente legge il registro dei riesami «solo nella versione in vigore» (docs/08,
 * stessa regola di F-332): niente riesami in bozza, nessuna proposta e, come versione del
 * piano, solo quella in vigore. Gli altri ruoli con la lettura vedono tutto.
 */
const perIlLettoreRighe = (ctx: ContestoRichiesta, righe: readonly RigaRiesame[]) =>
  soloVersioneInVigore(ctx) ? righe.filter((r) => r.stato !== 'bozza') : righe;

function perIlLettore(
  ctx: ContestoRichiesta,
  riesami: Riesame[],
  leggibili: readonly { id: string }[],
): Riesame[] {
  if (!soloVersioneInVigore(ctx)) return riesami;
  const inVigore = new Set(leggibili.map((v) => v.id));
  return riesami.map((r) => ({
    ...r,
    proposte: [],
    propostaId: null,
    pianoVersione: r.pianoVersione && inVigore.has(r.pianoVersione.id) ? r.pianoVersione : null,
  }));
}

/** Versioni dei manuali selezionabili: della sede del piano (aziendale ⇒ sedi visibili). */
async function manualiSelezionabili(
  tx: Tx,
  ctx: ContestoRichiesta,
  p: RigaPiano,
): Promise<ManualeRiesame[]> {
  const elenco: ManualeRiesame[] = [];
  for (const m of await elencoManuali(tx)) {
    if (p.sedeId !== null && m.sedeId !== p.sedeId) continue;
    if (!can(ctx, 'documenti', 'lettura', m.sedeId) || ctx.ruolo === 'dipendente') continue;
    const d = await leggiDocumento(tx, m.documentoId);
    if (!d) continue;
    for (const v of await versioniDocumento(tx, d.id)) {
      elenco.push({
        versioneId: v.id,
        documentoId: d.id,
        titolo: d.titolo,
        sedeId: m.sedeId,
        numero: v.numero,
        stato: v.stato,
        inVigore: d.versioneCorrenteId === v.id && v.stato === 'approvata',
      });
    }
  }
  return elenco;
}

/** Controlli dei collegamenti del riesame (versione, manuale, proposte, allegati). */
async function controllaCollegamenti(
  tx: Tx,
  ctx: ContestoRichiesta,
  p: RigaPiano,
  b: z.output<typeof schemaDatiRiesame>,
  proposteGia: readonly string[] = [],
) {
  if (b.pianoVersioneId) {
    const v = await leggiVersionePiano(tx, b.pianoVersioneId);
    if (v?.pianoId !== p.id) {
      throw new ErroreApi(422, 'VERSIONE_NON_VALIDA', 'Versione di un altro piano');
    }
  }
  if (b.manualeVersioneId) {
    const ammesse = await manualiSelezionabili(tx, ctx, p);
    if (!ammesse.some((m) => m.versioneId === b.manualeVersioneId)) {
      throw new ErroreApi(
        422,
        'MANUALE_NON_VALIDO',
        'Versione del manuale non trovata per la sede del piano',
      );
    }
  }
  const aperte = new Set((await proposteAperte(tx, p.id)).map((x) => x.id));
  for (const id of b.proposte ?? []) {
    if (!aperte.has(id) && !proposteGia.includes(id)) {
      throw new ErroreApi(422, 'PROPOSTA_NON_VALIDA', 'Proposta inesistente o già gestita');
    }
  }
  for (const fileId of b.allegati ?? []) {
    const f = await leggiFile(tx, fileId);
    if (
      f?.stato !== 'caricato' ||
      f.funzionalita !== 'piano' ||
      (f.sedeId !== null && f.sedeId !== p.sedeId)
    ) {
      throw new ErroreApi(
        422,
        'ALLEGATO_NON_VALIDO',
        'Allegato non caricato per il piano o di un’altra sede',
      );
    }
  }
}

const campiRiesame = (b: z.output<typeof schemaDatiRiesame>) => ({
  eseguitoIl: b.eseguitoIl,
  esito: b.esito,
  eseguitoDaTesto: b.eseguitoDaTesto,
  modifiche: b.modifiche ?? null,
  note: b.note ?? null,
  pianoVersioneId: b.pianoVersioneId ?? null,
  manualeVersioneId: b.manualeVersioneId ?? null,
  proposte: [...new Set(b.proposte ?? [])],
  allegati: [...new Set(b.allegati ?? [])],
});

/** F-228: riepilogo del riesame del piano (modalità ispezione, preparazione al controllo). */
export async function riepilogoRiesame(tx: Tx, p: RigaPiano): Promise<RiepilogoRiesame> {
  const ultimo = await ultimoRiesameFirmato(tx, p.id);
  return {
    ultimoIl: ultimo?.eseguitoIl ?? null,
    esito: (ultimo?.esito as EsitoRiesame | undefined) ?? null,
    prossimoIl: p.riesameProssimoIl,
    stato: statoScadenzaRiesame(configurazioneDi(p), dataLocale(new Date())),
  };
}

/** F-228: riesami in scadenza o scaduti dei piani visibili (aziendali e della sede). */
export async function scadenzeRiesami(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  tutte = false,
): Promise<Scadenza[]> {
  const oggi = dataLocale(new Date());
  return (await elencoPiani(tx)).flatMap((p) => {
    if (!p.riesameProssimoIl) return [];
    if (sede && p.sedeId !== null && p.sedeId !== sede) return [];
    if (!can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) return [];
    const stato = statoScadenzaRiesame(configurazioneDi(p), oggi);
    const mostra =
      stato === 'in_scadenza' || stato === 'scaduto' || (tutte && stato === 'in_corso');
    return mostra
      ? [
          {
            tipo: 'riesame' as const,
            id: p.id,
            titolo: p.titolo,
            sedeId: p.sedeId,
            scadenza: p.riesameProssimoIl,
            stato: stato === 'in_corso' ? ('valido' as const) : stato,
          },
        ]
      : [];
  });
}

export function rotteRiesame(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/piani/:pianoId/riesame',
    {
      schema: {
        tags: ['piano'],
        summary: 'Riesame periodico del piano: scadenza, registro, proposte aperte e manuali',
        security: [{ sessione: [] }],
        params: parametriPiano,
        response: { 200: schemaRegistroRiesame, ...errori },
      },
    },
    async (req): Promise<RegistroRiesame> => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await pianoVisibile(tx, ctx, req.params.pianoId);
        const sede = p.sedeId ?? undefined;
        const configurazione = configurazioneDi(p);
        const versioni = (await versioniPiano(tx, p.id)).filter((v) => versioneLeggibile(ctx, v));
        // F-258: per il Dipendente un piano senza versione in vigore non esiste (come in F-332).
        if (soloVersioneInVigore(ctx) && versioni.length === 0) throw nonTrovato();
        return {
          piano: { id: p.id, titolo: p.titolo, sedeId: p.sedeId },
          configurazione,
          stato: statoScadenzaRiesame(configurazione, dataLocale(new Date())),
          puoScrivere: can(ctx, 'piano', 'scrittura', sede),
          puoConfigurare: can(ctx, 'piano', 'gestione', sede),
          puoFirmare: can(ctx, 'piano', 'approvazione', sede),
          riesami: perIlLettore(
            ctx,
            await riesamiPubblici(tx, perIlLettoreRighe(ctx, await riesamiPiano(tx, p.id))),
            versioni,
          ),
          // F-332: il Dipendente non vede proposte né versioni diverse da quella in vigore.
          proposteAperte: soloVersioneInVigore(ctx)
            ? []
            : (await proposteAperte(tx, p.id)).map(propostaPubblica),
          versioniPiano: versioni.map((v) => ({ id: v.id, numero: v.numero, stato: v.stato })),
          manuali: await manualiSelezionabili(tx, ctx, p),
        };
      });
    },
  );

  app.patch(
    '/piani/:pianoId/riesame/configurazione',
    {
      schema: {
        tags: ['piano'],
        summary: 'Configura la scadenza del riesame del piano (nessun valore predefinito)',
        security: [{ sessione: [] }],
        params: parametriPiano,
        body: schemaConfigurazioneRiesame,
        response: { 200: schemaRegistroRiesame.shape.configurazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await pianoVisibile(tx, ctx, req.params.pianoId);
        richiedi(ctx, 'piano', 'gestione', p.sedeId ?? undefined);
        const prima = configurazioneDi(p);
        const dopo = await configuraRiesamePiano(tx, p.id, {
          ...(b.intervallo === undefined ? {} : { riesameIntervallo: b.intervallo }),
          ...(b.prossimoIl === undefined ? {} : { riesameProssimoIl: b.prossimoIl }),
          ...(b.preavvisoGiorni === undefined ? {} : { riesamePreavvisoGiorni: b.preavvisoGiorni }),
        });
        if (!dopo) throw nonTrovato();
        const nuova = configurazioneDi(dopo);
        await audit(tx, contestoAudit(ctx), {
          azione: 'configura_riesame',
          entitaTipo: 'piano',
          entitaId: p.id,
          sedeId: p.sedeId,
          prima,
          dopo: nuova,
        });
        return nuova;
      });
    },
  );

  app.post(
    '/piani/:pianoId/riesami',
    {
      schema: {
        tags: ['piano'],
        summary: 'Registra un riesame in bozza (da confermare con la firma)',
        security: [{ sessione: [] }],
        params: parametriPiano,
        body: schemaDatiRiesame,
        response: { 201: schemaRiesame, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await pianoVisibile(tx, ctx, req.params.pianoId);
        richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
        if (b.eseguitoIl > dataLocale(new Date())) {
          throw new ErroreApi(422, 'DATA_FUTURA', 'Il riesame non può essere nel futuro');
        }
        if ((await riesamiPiano(tx, p.id)).some((x) => x.stato === 'bozza')) {
          throw new ErroreApi(
            409,
            'RIESAME_IN_BOZZA',
            'C’è già un riesame in bozza: completalo o firmalo',
          );
        }
        await controllaCollegamenti(tx, ctx, p, b);
        const nuovo = await creaRiesame(tx, {
          tenantId: ctx.tenantId,
          pianoId: p.id,
          ...campiRiesame(b),
          registratoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'riesame_piano',
          entitaId: nuovo.id,
          sedeId: p.sedeId,
          dopo: { pianoId: p.id, ...campiRiesame(b) },
        });
        const [pubblico] = await riesamiPubblici(tx, [nuovo]);
        if (!pubblico) throw nonTrovato();
        return pubblico;
      });
      return reply.code(201).send(r);
    },
  );

  app.put(
    '/riesami/:riesameId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica un riesame ancora in bozza',
        security: [{ sessione: [] }],
        params: schemaParametriRiesame,
        body: schemaDatiRiesame,
        response: { 200: schemaRiesame, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { r, p } = await riesameVisibile(tx, ctx, req.params.riesameId);
        richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
        if (r.stato !== 'bozza') {
          throw new ErroreApi(409, 'RIESAME_FIRMATO', 'Il riesame firmato non si modifica');
        }
        if (b.eseguitoIl > dataLocale(new Date())) {
          throw new ErroreApi(422, 'DATA_FUTURA', 'Il riesame non può essere nel futuro');
        }
        await controllaCollegamenti(tx, ctx, p, b);
        const dopo = await aggiornaRiesame(tx, r.id, campiRiesame(b));
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'riesame_piano',
          entitaId: r.id,
          sedeId: p.sedeId,
          prima: contenutoRiesame(r),
          dopo: contenutoRiesame(dopo),
        });
        const [pubblico] = await riesamiPubblici(tx, [dopo]);
        if (!pubblico) throw nonTrovato();
        return pubblico;
      });
    },
  );

  app.post(
    '/riesami/:riesameId/conferma',
    {
      schema: {
        tags: ['piano'],
        summary: 'Conferma il riesame con la propria firma (chiude o crea le proposte)',
        security: [{ sessione: [] }],
        params: schemaParametriRiesame,
        body: schemaConfermaRiesame,
        response: { 200: schemaRiesame, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { r, p } = await riesameVisibile(tx, ctx, req.params.riesameId);
        richiedi(ctx, 'piano', 'approvazione', p.sedeId ?? undefined);
        if (r.stato !== 'bozza') {
          throw new ErroreApi(409, 'RIESAME_FIRMATO', 'Il riesame è già firmato');
        }
        const f = await leggiFirma(tx, req.body.firmaId);
        if (
          f?.entitaTipo !== 'riesame_piano' ||
          f.entitaId !== r.id ||
          f.azione !== 'conferma' ||
          f.utenteId !== ctx.userId ||
          f.hashContenuto !== hashCanonico(contenutoRiesame(r))
        ) {
          throw new ErroreApi(422, 'FIRMA_OBBLIGATORIA', 'Serve la tua firma sul riesame');
        }
        const aperte = (await proposteAperte(tx, p.id)).filter((x) => r.proposte.includes(x.id));
        let propostaId: string | null = null;
        if (r.esito === 'nessuna_modifica') {
          // Proposte valutate senza modifiche: si chiudono.
          await gestisciProposte(
            tx,
            aperte.map((x) => x.id),
            { stato: 'ignorata', utenteId: ctx.userId, versioneId: null },
          );
        } else {
          // Modifiche decise ⇒ proposta aperta da accogliere nella revisione (F-152/F-064).
          await creaProposte(tx, [
            {
              tenantId: ctx.tenantId,
              pianoId: p.id,
              evento: 'riesame',
              entitaTipo: 'riesame_piano',
              entitaId: r.id,
              descrizione: `Riesame del ${r.eseguitoIl.split('-').reverse().join('/')}: ${r.modifiche ?? ''}`,
              sezioni: [],
            },
          ]);
          propostaId =
            (await proposteAperte(tx, p.id)).find(
              (x) => x.evento === 'riesame' && x.entitaId === r.id,
            )?.id ?? null;
        }
        const intervallo = intervalloDi(p.riesameIntervallo);
        const prossimo = intervallo
          ? prossimaData(r.eseguitoIl, intervallo)
          : p.riesameProssimoIl && p.riesameProssimoIl <= r.eseguitoIl
            ? null
            : p.riesameProssimoIl;
        if (prossimo !== p.riesameProssimoIl) {
          await configuraRiesamePiano(tx, p.id, { riesameProssimoIl: prossimo });
        }
        const dopo = await aggiornaRiesame(tx, r.id, {
          stato: 'firmato',
          firmaId: f.id,
          firmatoIl: new Date(),
          firmatoDa: ctx.userId,
          propostaId,
        });
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'conferma',
          entitaTipo: 'riesame_piano',
          entitaId: r.id,
          sedeId: p.sedeId,
          prima: { stato: 'bozza', prossimoIl: p.riesameProssimoIl },
          dopo: {
            stato: 'firmato',
            firmaId: f.id,
            esito: r.esito,
            proposteChiuse: r.esito === 'nessuna_modifica' ? aperte.map((x) => x.id) : [],
            propostaCreata: propostaId,
            prossimoIl: prossimo,
          },
        });
        const [pubblico] = await riesamiPubblici(tx, [dopo]);
        if (!pubblico) throw nonTrovato();
        return pubblico;
      });
    },
  );
}
