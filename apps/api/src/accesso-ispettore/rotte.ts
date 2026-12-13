/**
 * F-172: accesso dell'organo di controllo con un link/QR in sola lettura (docs/06, docs/10).
 *
 * Lato azienda (`/t/:tenantId/sedi/:sedeId/accesso-ispettore`, solo Admin e Responsabile HACCP):
 * stato del link della sede, generazione (revoca quello precedente: un link per volta per sede)
 * e revoca. Il token (32 byte casuali) si mostra una sola volta, nel link e nel QR; nel DB solo
 * il suo SHA-256.
 *
 * Lato ispettore (`/ispettore…`, senza account): il token arriva nell'header
 * `x-accesso-ispettore` (la pagina lo legge dal frammento `#…` dell'URL, mai inviato al server né
 * scritto nei log). La funzione SECURITY DEFINER `accesso_ispettore_per_token` restituisce solo
 * azienda e sede di un link valido; poi tutto si legge con `withTenant` limitato a quella sede, in
 * una transazione di sola lettura, e solo per le sezioni incluse. Solo rotte GET: nessuna
 * scrittura è raggiungibile con il token. Token assente, malformato, scaduto, revocato o di
 * un'azienda disdetta ⇒ 404. Aperture e scaricamenti nell'audit log (attore di sistema).
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  accessoIspettoreDellaSede,
  accessoIspettorePerToken,
  audit,
  contaStoricoPulizie,
  creaAccessoIspettore,
  creaExport,
  elencoDdt,
  elencoNc,
  elencoPiani,
  leggiAccessoIspettore,
  leggiAzienda,
  leggiDocumento,
  leggiExport,
  leggiFile,
  leggiSede,
  leggiVersioneDocumento,
  revocaAccessiIspettore,
  riepilogoRegistri,
  storicoPulizie,
  transazioneSolaLettura,
  UTENTE_SISTEMA,
  versioniPiano,
  withTenant,
  type Db,
  type RigaAccessoIspettore,
  type Tx,
} from '@haccp/db';
import {
  dataLocale,
  FORMATO_TOKEN_ISPETTORE,
  giornoLocale,
  GIORNI_ISPEZIONE_PREDEFINITI,
  HEADER_TOKEN_ISPETTORE,
  MAX_PULIZIE_ISPEZIONE,
  PERCORSO_PAGINA_ISPETTORE,
  schemaAccessoIspettoreCreato,
  schemaErrore,
  schemaExport,
  schemaNuovoAccessoIspettore,
  schemaParametriSede,
  schemaScaricamento,
  schemaScopoScaricamento,
  schemaStatoAccessoIspettore,
  schemaVistaIspettore,
  SEZIONI_ACCESSO_ISPETTORE,
  type AccessoIspettore,
  type Funzionalita,
  type Ispezione,
  type SezioneAccessoIspettore,
  type VistaIspettore,
} from '@haccp/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import QRCode from 'qrcode';
import { z } from 'zod';
import { anagraficaIspezione } from '../dati-legali/rotte.js';
import { documentiValidi } from '../documenti/rotte.js';
import { ErroreApi, inviaErrore } from '../errori.js';
import type { AccodaExport } from '../export/rotte.js';
import type { ArchivioFile } from '../file/archivio.js';
import {
  SCADENZA_URL_SECONDI,
  verificaAnteprimaConsentita,
  verificaNonInfetto,
} from '../file/rotte.js';
import { attestatiValidi } from '../formazione/rotte.js';
import { manualeIspezione } from '../manuali/rotte.js';
import { planimetrieSede } from '../planimetrie/rotte.js';
import { esecuzionePubblica } from '../registri/piano-pulizie.js';
import { metadatiRichiesta } from '../richiesta.js';
import { riepilogoRiesame } from '../riesame/rotte.js';
import { analisiIspezione } from '../analisi/rotte.js';
import { procedureIspezione, strumentiIspezione } from './autocontrollo.js';
import { Limitatore, type Limite } from '../sicurezza.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
const sha = (v: string) => createHash('sha256').update(v).digest('hex');

/** Ruoli che generano e revocano il link (richiesta F-172: Admin e Responsabile HACCP). */
const RUOLI_GESTIONE = new Set(['admin', 'responsabile_haccp']);

/** Lettura richiesta a chi genera, per ogni sezione: non si condivide ciò che non si vede. */
const LETTURA_SEZIONE: Record<SezioneAccessoIspettore, readonly Funzionalita[]> = {
  anagrafica: ['anagrafica', 'documenti'],
  manuale: ['documenti'],
  piano: ['piano'],
  registri: ['registri'],
  nc: ['nc'],
  // F-173: esecuzioni del piano pulizie con il nome dell'addetto (registri della sede).
  pulizie: ['registri'],
  // F-222: esiti di laboratorio del periodo con i referti (registri della sede).
  analisi: ['registri'],
  // F-253: procedure in vigore (permesso `piano`, come le loro rotte) e strumenti di misura
  // con le verifiche (permesso `manutenzioni`, F-221).
  procedure: ['piano'],
  strumenti: ['manutenzioni'],
  documenti: ['documenti'],
  attestati: ['formazione'],
  ddt: ['registri'],
  // Il pacchetto PDF (F-079) contiene piano, registri, NC, documenti e manuale; F-252 aggiunge
  // procedure, analisi, riesami e gli strumenti di misura (manutenzioni).
  pacchetto: ['piano', 'registri', 'nc', 'documenti', 'manutenzioni'],
};

// Parametri tecnici di sicurezza (non HACCP): richieste per indirizzo IP sulle rotte pubbliche.
const QUINDICI_MINUTI = 15 * 60;
export const LIMITI_ISPETTORE = {
  /** Tutte le richieste pubbliche di un indirizzo. */
  perIp: { massimo: 120, finestraSecondi: QUINDICI_MINUTI } satisfies Limite,
  /** Token non validi di un indirizzo (tentativi di indovinare un link). */
  tokenNonValidiPerIp: { massimo: 20, finestraSecondi: QUINDICI_MINUTI } satisfies Limite,
};

/** Periodo predefinito della sede (come la modalità ispezione, F-148). */
function spostaGiorno(giorno: string, n: number): string {
  const d = new Date(`${giorno}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const urlAccessoIspettore = (urlApp: string, token: string) =>
  `${urlApp.replace(/\/$/, '')}${PERCORSO_PAGINA_ISPETTORE}#${token}`;

const sezioniDi = (r: RigaAccessoIspettore): SezioneAccessoIspettore[] =>
  SEZIONI_ACCESSO_ISPETTORE.filter((s) => r.sezioni.includes(s));

async function statoPacchetto(tx: Tx, r: RigaAccessoIspettore, adesso: Date) {
  if (!r.exportId || !r.sezioni.includes('pacchetto')) return null;
  const e = await leggiExport(tx, r.exportId);
  if (!e) return null;
  if (e.stato === 'completato' && e.scadeIl !== null && e.scadeIl <= adesso)
    return 'scaduto' as const;
  return schemaExport.shape.stato.parse(e.stato);
}

async function perAzienda(
  tx: Tx,
  r: RigaAccessoIspettore,
  adesso = new Date(),
): Promise<AccessoIspettore> {
  return {
    id: r.id,
    sedeId: r.sedeId,
    sezioni: sezioniDi(r),
    dal: r.dal,
    al: r.al,
    creatoIl: r.creatoIl.toISOString(),
    scadeIl: r.scadeIl.toISOString(),
    scaduto: r.scadeIl <= adesso,
    pacchetto: await statoPacchetto(tx, r, adesso),
  };
}

function richiediGestione(ctx: ContestoRichiesta, sedeId: string): void {
  richiedi(ctx, 'registri', 'lettura', sedeId);
  if (!RUOLI_GESTIONE.has(ctx.ruolo))
    throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');
}

/** Rotte aziendali (dentro `/t/:tenantId`). */
export function rotteAccessoIspettoreTenant(
  istanza: FastifyInstance,
  { db, urlApp, accodaExport }: { db: Db; urlApp: string; accodaExport: AccodaExport },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const percorso = '/sedi/:sedeId/accesso-ispettore';

  app.get(
    percorso,
    {
      schema: {
        tags: ['ispezione'],
        summary: 'Link in sola lettura per l’organo di controllo attivo sulla sede (senza token)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaStatoAccessoIspettore, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediGestione(ctx, sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const r = await accessoIspettoreDellaSede(tx, sedeId);
        return { attivo: r ? await perAzienda(tx, r) : null };
      });
    },
  );

  app.post(
    percorso,
    {
      schema: {
        tags: ['ispezione'],
        summary:
          'Genera il link (con QR) per l’organo di controllo; revoca quello precedente della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovoAccessoIspettore,
        response: { 201: schemaAccessoIspettoreCreato, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediGestione(ctx, sedeId);
      const sezioni = SEZIONI_ACCESSO_ISPETTORE.filter((s) => req.body.sezioni.includes(s));
      for (const s of sezioni)
        for (const f of LETTURA_SEZIONE[s]) richiedi(ctx, f, 'lettura', sedeId);
      if (sezioni.includes('pacchetto')) richiedi(ctx, 'export', 'scrittura', sedeId);

      const token = randomBytes(32).toString('base64url');
      const adesso = new Date();
      const { creato, exportId } = await withTenant(db, contestoDb(ctx), async (tx) => {
        const sede = await leggiSede(tx, sedeId);
        if (!sede || sede.archiviataIl) throw nonTrovato();
        const al = req.body.al ?? dataLocale(adesso);
        const dal =
          req.body.dal ??
          spostaGiorno(al, 1 - (sede.giorniIspezione ?? GIORNI_ISPEZIONE_PREDEFINITI));
        // Un link per volta: si revocano quelli ancora non revocati della sede (anche scaduti).
        for (const vecchio of await revocaAccessiIspettore(tx, { sedeId, utenteId: ctx.userId }))
          await audit(tx, contestoAudit(ctx), {
            azione: 'revoca',
            entitaTipo: 'accesso_ispettore',
            entitaId: vecchio.id,
            sedeId,
            motivo: 'Sostituito da un nuovo link',
          });
        let exportId: string | null = null;
        if (sezioni.includes('pacchetto')) {
          const e = await creaExport(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            richiestoDa: ctx.userId,
            tipo: 'pacchetto_ispezione',
            parametri: { dal, al },
          });
          exportId = e.id;
          await audit(tx, contestoAudit(ctx), {
            azione: 'export',
            entitaTipo: 'export_job',
            entitaId: e.id,
            sedeId,
            dopo: { tipo: e.tipo, stato: 'in_coda', dal, al, accessoIspettore: true },
          });
        }
        const r = await creaAccessoIspettore(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          tokenHash: sha(token),
          sezioni: [...sezioni],
          dal,
          al,
          exportId,
          creatoDa: ctx.userId,
          scadeIl: new Date(adesso.getTime() + req.body.durataOre * 3_600_000),
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'accesso_ispettore',
          entitaId: r.id,
          sedeId,
          dopo: {
            sezioni: r.sezioni,
            dal: r.dal,
            al: r.al,
            durataOre: req.body.durataOre,
            scadeIl: r.scadeIl.toISOString(),
          },
        });
        return { creato: await perAzienda(tx, r, adesso), exportId };
      });
      if (exportId) await accodaExport({ tenantId: ctx.tenantId, exportId });
      const url = urlAccessoIspettore(urlApp, token);
      const qrSvg = await QRCode.toString(url, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: 'M',
      });
      return reply.code(201).send({ ...creato, url, qrSvg });
    },
  );

  app.delete(
    percorso,
    {
      schema: {
        tags: ['ispezione'],
        summary: 'Revoca subito il link per l’organo di controllo della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediGestione(ctx, sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const revocati = await revocaAccessiIspettore(tx, { sedeId, utenteId: ctx.userId });
        if (revocati.length === 0) throw nonTrovato();
        for (const r of revocati)
          await audit(tx, contestoAudit(ctx), {
            azione: 'revoca',
            entitaTipo: 'accesso_ispettore',
            entitaId: r.id,
            sedeId,
          });
      });
      return reply.code(204).send(null);
    },
  );
}

/**
 * Contesto di sola lettura per i servizi della modalità ispezione: ruolo `auditor` (tetto
 * "lettura" su tutto, docs/08) limitato alla sede del link, utente di sistema. Le sezioni
 * mostrate le decide il link, non il ruolo; nessun servizio di scrittura lo riceve.
 */
function contestoIspettore(
  a: { tenantId: string; sedeId: string },
  req: FastifyRequest,
): ContestoRichiesta {
  return {
    userId: UTENTE_SISTEMA,
    tenantId: a.tenantId,
    membershipId: UTENTE_SISTEMA,
    statoTenant: 'attivo',
    piano: 'base',
    funzioni: [],
    ruolo: 'auditor',
    sedi: [a.sedeId],
    override: [],
    dispositivoId: null,
    ...metadatiRichiesta(req),
  };
}

interface Vista {
  vista: VistaIspettore;
  /** File scaricabili con questo link: solo quelli delle sezioni incluse. */
  file: Set<string>;
}

async function costruisciVista(
  tx: Tx,
  ctx: ContestoRichiesta,
  r: RigaAccessoIspettore,
): Promise<Vista | null> {
  const sede = await leggiSede(tx, r.sedeId);
  const azienda = await leggiAzienda(tx, r.tenantId);
  if (!sede || sede.archiviataIl || !azienda) return null;
  const incl = (s: SezioneAccessoIspettore) => r.sezioni.includes(s);
  const file = new Set<string>();
  const da = giornoLocale(r.dal).inizio;
  const a = giornoLocale(r.al).fine;
  const sedeId = r.sedeId;

  let piani: Ispezione['piani'] = null;
  if (incl('piano')) {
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
          // F-228: ultimo riesame periodico firmato.
          riesame: await riepilogoRiesame(tx, p),
        });
    }
  }
  let nc: Ispezione['nc'] = null;
  if (incl('nc')) {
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
  let documenti: VistaIspettore['documenti'] = null;
  if (incl('documenti')) {
    documenti = [];
    for (const d of await documentiValidi(tx, ctx, sedeId)) {
      const riga = await leggiDocumento(tx, d.id);
      const v = riga?.versioneCorrenteId
        ? await leggiVersioneDocumento(tx, riga.versioneCorrenteId)
        : null;
      if (v) file.add(v.fileId);
      documenti.push({ ...d, fileId: v?.fileId ?? null });
    }
  }
  const manuale = incl('manuale') ? await manualeIspezione(tx, ctx, sedeId) : null;
  if (manuale?.versione) file.add(manuale.versione.fileId);
  // F-226: le planimetrie dei locali fanno parte del manuale (immagini scaricabili col link).
  const planimetrie = incl('manuale') ? await planimetrieSede(tx, sedeId) : null;
  for (const p of planimetrie ?? []) if (p.fileId) file.add(p.fileId);
  const anagrafica = incl('anagrafica') ? await anagraficaIspezione(tx, ctx, sedeId) : null;
  for (const x of [anagrafica?.visura, anagrafica?.ricevuta])
    if (x?.versione) file.add(x.versione.fileId);
  // F-222: esiti di laboratorio del periodo; i referti si scaricano con il link.
  const analisi = incl('analisi') ? await analisiIspezione(tx, sedeId, r.dal, r.al) : null;
  for (const e of analisi ?? []) for (const f of e.referti) file.add(f);
  // F-253: procedure in vigore e strumenti con le verifiche del periodo (rapporti scaricabili).
  const procedure = incl('procedure') ? await procedureIspezione(tx, sedeId) : null;
  const strumenti = incl('strumenti')
    ? await strumentiIspezione(tx, { sedeId, dal: r.dal, al: r.al }, file)
    : null;

  return {
    file,
    vista: {
      ragioneSociale: azienda.ragioneSociale,
      sede: sede.nome,
      dal: r.dal,
      al: r.al,
      scadeIl: r.scadeIl.toISOString(),
      sezioni: sezioniDi(r),
      anagrafica,
      manuale,
      planimetrie,
      piani,
      registri: incl('registri')
        ? (await riepilogoRegistri(tx, sedeId, da, a)).map((x) => ({
            ...x,
            ultima: x.ultima.toISOString(),
          }))
        : null,
      nc,
      pulizie: incl('pulizie')
        ? {
            voci: (await storicoPulizie(tx, { sedeId, da, a, limite: MAX_PULIZIE_ISPEZIONE }))
              .slice(0, MAX_PULIZIE_ISPEZIONE)
              .map(esecuzionePubblica),
            totale: await contaStoricoPulizie(tx, { sedeId, da, a }),
          }
        : null,
      analisi,
      procedure,
      strumenti,
      documenti,
      attestati: incl('attestati') ? await attestatiValidi(tx, ctx, sedeId) : null,
      ddt: incl('ddt')
        ? (await elencoDdt(tx, sedeId, { dal: r.dal, al: r.al })).map((d) => ({
            id: d.ddt.id,
            numero: d.ddt.numero,
            data: d.ddt.data,
            fornitore: d.fornitore,
          }))
        : null,
      pacchetto: await statoPacchetto(tx, r, new Date()),
    },
  };
}

/**
 * Rotte pubbliche dell'ispettore (fuori da `/t/:tenantId`, senza sessione). Con
 * `limiti` (default attivo, come i limiti di accesso) le richieste sono limitate per IP.
 */
export function rotteAccessoIspettorePubbliche(
  istanza: FastifyInstance,
  {
    db,
    archivio,
    limiti = true,
    limitatore = new Limitatore(),
  }: { db: Db; archivio: ArchivioFile; limiti?: boolean; limitatore?: Limitatore },
): void {
  istanza.register(
    (r, _opts, fatto) => {
      const app = r.withTypeProvider<ZodTypeProvider>();

      if (limiti)
        app.addHook('onRequest', async (req, reply) => {
          const ip = req.ip;
          const bloccato = limitatore.bloccato(
            `isp-err:${ip}`,
            LIMITI_ISPETTORE.tokenNonValidiPerIp,
          );
          const attesa = bloccato ?? limitatore.consuma(`isp:${ip}`, LIMITI_ISPETTORE.perIp);
          if (attesa !== null) {
            req.log.warn('limite di frequenza superato (accesso ispettore)');
            reply.header('retry-after', String(attesa));
            return inviaErrore(
              reply,
              429,
              'TROPPI_TENTATIVI',
              'Troppe richieste: riprova tra qualche minuto',
              {
                riprovaTraSecondi: attesa,
              },
            );
          }
        });

      /** Link valido del token dell'header, altrimenti 404 (contato tra i tentativi falliti). */
      async function accesso(req: FastifyRequest) {
        const h = req.headers[HEADER_TOKEN_ISPETTORE];
        const token = typeof h === 'string' && FORMATO_TOKEN_ISPETTORE.test(h) ? h : null;
        const a = token ? await accessoIspettorePerToken(db, sha(token)) : null;
        if (!a) {
          if (limiti) limitatore.consuma(`isp-err:${req.ip}`, LIMITI_ISPETTORE.tokenNonValidiPerIp);
          throw nonTrovato();
        }
        return a;
      }

      /** Letture nella sede del link, in una transazione di sola lettura. */
      async function leggi<T>(
        req: FastifyRequest,
        fn: (tx: Tx, ctx: ContestoRichiesta, r: RigaAccessoIspettore) => Promise<T>,
      ) {
        const a = await accesso(req);
        const ctx = contestoIspettore(a, req);
        return withTenant(db, contestoDb(ctx), async (tx) => {
          await transazioneSolaLettura(tx);
          const r = await leggiAccessoIspettore(tx, a.id);
          if (!r) throw nonTrovato();
          return { ctx, valore: await fn(tx, ctx, r) };
        });
      }

      /** Voce di audit dell'attore di sistema (chi apre non ha un account). */
      const registra = (ctx: ContestoRichiesta, voce: Parameters<typeof audit>[2]) =>
        withTenant(db, contestoDb(ctx), (tx) => audit(tx, contestoAudit(ctx), voce));

      app.get(
        '/',
        {
          schema: {
            tags: ['ispezione'],
            summary: 'Vista in sola lettura per l’organo di controllo (token nell’header)',
            response: { 200: schemaVistaIspettore, 404: schemaErrore, 429: schemaErrore },
          },
        },
        async (req) => {
          const { ctx, valore } = await leggi(req, async (tx, c, r) => {
            const v = await costruisciVista(tx, c, r);
            if (!v) throw nonTrovato();
            return { vista: v.vista, id: r.id, sedeId: r.sedeId };
          });
          await registra(ctx, {
            azione: 'apertura',
            entitaTipo: 'accesso_ispettore',
            entitaId: valore.id,
            sedeId: valore.sedeId,
          });
          return valore.vista;
        },
      );

      app.get(
        '/file/:fileId',
        {
          schema: {
            tags: ['ispezione'],
            summary: 'URL firmato (5 minuti) di un file di una sezione inclusa nel link',
            params: z.object({ fileId: z.uuid() }),
            querystring: schemaScopoScaricamento,
            response: {
              200: schemaScaricamento,
              404: schemaErrore,
              409: schemaErrore,
              422: schemaErrore,
              429: schemaErrore,
            },
          },
        },
        async (req) => {
          const { ctx, valore } = await leggi(req, async (tx, c, r) => {
            const v = await costruisciVista(tx, c, r);
            if (!v?.file.has(req.params.fileId)) throw nonTrovato();
            const f = await leggiFile(tx, req.params.fileId);
            if (f?.stato !== 'caricato' || (f.sedeId !== null && f.sedeId !== r.sedeId))
              throw nonTrovato();
            return { f, id: r.id, sedeId: r.sedeId };
          });
          const { f } = valore;
          // F-237: anteprima nel visualizzatore (evento `anteprima`), solo file verificati.
          const anteprima = req.query.scopo === 'anteprima';
          if (anteprima) verificaAnteprimaConsentita(f);
          else verificaNonInfetto(f);
          const url = await archivio.urlScaricamento(f.chiaveStorage, {
            nome: f.nomeOriginale,
            mime: f.mime,
            scadenzaSecondi: SCADENZA_URL_SECONDI,
          });
          await registra(ctx, {
            azione: anteprima ? 'anteprima' : 'scarica',
            entitaTipo: 'file',
            entitaId: f.id,
            sedeId: valore.sedeId,
            dopo: { accessoIspettoreId: valore.id },
          });
          return {
            url,
            scadeIl: new Date(Date.now() + SCADENZA_URL_SECONDI * 1000).toISOString(),
          };
        },
      );

      app.get(
        '/pacchetto',
        {
          schema: {
            tags: ['ispezione'],
            summary: 'URL firmato (5 minuti) del pacchetto PDF, se incluso e pronto',
            querystring: schemaScopoScaricamento,
            response: { 200: schemaScaricamento, 404: schemaErrore, 429: schemaErrore },
          },
        },
        async (req) => {
          const { ctx, valore } = await leggi(req, async (tx, _c, r) => {
            if (!r.exportId || !r.sezioni.includes('pacchetto')) throw nonTrovato();
            const e = await leggiExport(tx, r.exportId);
            const adesso = new Date();
            if (
              e?.stato !== 'completato' ||
              !e.fileId ||
              (e.scadeIl !== null && e.scadeIl <= adesso)
            )
              throw nonTrovato();
            const f = await leggiFile(tx, e.fileId);
            if (!f) throw nonTrovato();
            return { f, e, id: r.id, sedeId: r.sedeId };
          });
          const url = await archivio.urlScaricamento(valore.f.chiaveStorage, {
            nome: valore.f.nomeOriginale,
            mime: valore.f.mime,
            scadenzaSecondi: SCADENZA_URL_SECONDI,
          });
          await registra(ctx, {
            azione: req.query.scopo === 'anteprima' ? 'anteprima' : 'scarica',
            entitaTipo: 'export_job',
            entitaId: valore.e.id,
            sedeId: valore.sedeId,
            dopo: { accessoIspettoreId: valore.id },
          });
          return {
            url,
            scadeIl: new Date(Date.now() + SCADENZA_URL_SECONDI * 1000).toISOString(),
          };
        },
      );
      fatto();
    },
    { prefix: '/ispettore' },
  );
}
