/**
 * Esportazioni PDF (F-076, docs/06 `/export`): la richiesta crea un `export_job` e accoda la
 * generazione al worker; ognuno vede solo le proprie richieste (RLS) e scarica il PDF con un URL
 * firmato di breve durata finché la richiesta non scade. Richiesta nell'audit log.
 */
import {
  audit,
  creaExport,
  elencoExport,
  leggiExport,
  leggiFile,
  leggiPiano,
  leggiSede,
  leggiModello,
  leggiPunto,
  leggiVersionePiano,
  leggiVerbaleVisita,
  leggiVerificaInterna,
  withTenant,
  type Db,
  type RigaExport,
  type Tx,
} from '@haccp/db';
import {
  can,
  haCapacita,
  schemaElencoExport,
  schemaErrore,
  schemaExport,
  schemaParametriAllergeniMenu,
  schemaParametriPiano,
  schemaParametriRegistri,
  schemaParametriTenant,
  schemaRichiestaExport,
  TIPI_CON_PERIODO,
  type Export,
  type Funzionalita,
  type TipoExport,
  RIGHE_REGISTRO_VUOTO,
  schemaFiltriConfronto,
} from '@haccp/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { trovaModelloDocumento } from '../documenti/modelli.js';
import { lettoreNomi, riferimentoExport, type LettoreNomi } from './descrizione.js';
import { ErroreApi, inviaErrore } from '../errori.js';
import { Limitatore, type Limite } from '../sicurezza.js';
import { versioneLeggibile } from '../piano/in-vigore.js';
import { periodiConfronto, sediDelReport } from '../report/rotte.js';
import { versioneDaStampare } from '../allergeni/menu.js';
import { prodottoDaEtichettare } from '../etichette/rotte.js';
import { verificaStampaSingola } from '../etichette/stampe.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import type { ArchivioFile } from '../file/archivio.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  richiediFunzione,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
/** Durata dell'URL di scaricamento (tecnica). */
const SCADENZA_URL_SECONDI = 300;

/**
 * Parametro tecnico di sicurezza (non HACCP), verifica del 2026-12-20: freno sulle richieste di
 * esportazione/PDF per utente autenticato. Generare un PDF impegna Chromium nel worker, quindi
 * tante richieste ravvicinate di un utente già entrato potrebbero affaticare il server. La soglia è
 * ampia: un uso normale, anche a blocchi, non la tocca. Contatori in memoria come gli altri limiti.
 */
const CINQUE_MINUTI = 5 * 60;
export const LIMITE_EXPORT: Limite = { massimo: 40, finestraSecondi: CINQUE_MINUTI };

/** Funzionalità da poter leggere sulla sede per ogni tipo (il piano si verifica sul piano). */
const LETTURE_NECESSARIE: Record<TipoExport, readonly Funzionalita[]> = {
  prova: [],
  registri: ['registri'],
  piano: [],
  nc: ['nc'],
  // F-079: piano in vigore, registri, NC e documenti della sede; F-252: procedure, analisi e
  // riesami (piano, registri) e strumenti di misura con le verifiche (manutenzioni).
  pacchetto_ispezione: ['piano', 'registri', 'nc', 'documenti', 'manutenzioni'],
  // F-080: serve la capacità `export_completo` (solo Amministratore), verificata a parte.
  completo: [],
  // F-098: report di un audit interno della sede.
  verifica_interna: ['piano'],
  // F-436: verbale di visita della sede (si legge con il piano, come nelle rotte dei verbali).
  verbale_visita: ['piano'],
  // F-165: moduli vuoti (modelli di documento e fogli dei registri).
  modulo_vuoto: ['documenti'],
  registro_vuoto: ['registri'],
  // F-166: si richiede solo da `POST /compilazioni`.
  documento_compilato: ['documenti'],
  // F-099: le sedi del report sono quelle con `dashboard` in lettura.
  report_confronto: [],
  // F-210: si richiede solo da `POST /sedi/:s/manuale-autocontrollo/genera`.
  manuale_autocontrollo: ['documenti'],
  // F-303: dato aziendale, come la lettura delle ricette (verificata a parte).
  matrice_allergeni: [],
  etichetta_prodotto: [],
  // F-320: cartello o scheda allergeni di un menu (lettura delle ricette verificata a parte).
  allergeni_menu: [],
  // F-321: matrice della contaminazione crociata della sede.
  contaminazione_crociata: ['piano'],
  // F-322: dato aziendale, come la lettura delle ricette (verificata a parte).
  scheda_prodotto: [],
  // F-227: anagrafica in lettura e sedi di chi lo chiede (verificate a parte).
  organigramma: ['anagrafica'],
};

export type AccodaExport = (job: { tenantId: string; exportId: string }) => Promise<void>;

function periodo(e: RigaExport): {
  dal: string | null;
  al: string | null;
  versione: number | null;
} {
  const p = schemaParametriRegistri.safeParse(e.parametri);
  const v = schemaParametriPiano.safeParse(e.parametri);
  // F-298: anche la versione del cartello o della scheda allergeni del menu.
  const m =
    e.tipo === 'allergeni_menu' ? schemaParametriAllergeniMenu.safeParse(e.parametri) : null;
  return {
    dal: p.success ? p.data.dal : null,
    al: p.success ? p.data.al : null,
    versione: v.success ? v.data.numero : m?.success ? m.data.versione : null,
  };
}

/**
 * Esportazione come la vede l'api (usata anche dalla stampa delle etichette F-307). F-298: con il
 * riferimento (prodotto, menu, sede…) letto nella transazione dell'azienda.
 */
export async function pubblico(
  tx: Tx,
  e: RigaExport,
  archivio: ArchivioFile,
  adesso: Date,
  nomi: LettoreNomi = lettoreNomi(tx),
): Promise<Export> {
  const scaduto = e.stato === 'completato' && e.scadeIl !== null && e.scadeIl <= adesso;
  let url: string | null = null;
  if (e.stato === 'completato' && !scaduto && e.fileId) {
    const f = await leggiFile(tx, e.fileId);
    if (f)
      url = await archivio.urlScaricamento(f.chiaveStorage, {
        nome: f.nomeOriginale,
        mime: f.mime,
        scadenzaSecondi: SCADENZA_URL_SECONDI,
      });
  }
  return {
    id: e.id,
    tipo: schemaExport.shape.tipo.parse(e.tipo),
    sedeId: e.sedeId,
    stato: scaduto ? 'scaduto' : schemaExport.shape.stato.parse(e.stato),
    creatoIl: e.creatoIl.toISOString(),
    completatoIl: e.completatoIl?.toISOString() ?? null,
    scadeIl: e.scadeIl?.toISOString() ?? null,
    impronta: e.impronta,
    url,
    ...periodo(e),
    ...(await riferimentoExport(e, nomi)),
  };
}

export function rotteExport(
  istanza: FastifyInstance,
  {
    db,
    archivio,
    accodaExport,
    limiti = true,
    limitatore = new Limitatore(),
  }: {
    db: Db;
    archivio: ArchivioFile;
    accodaExport: AccodaExport;
    /** Freno per utente sulle richieste di esportazione (verifica 2026-12-20); spento nei test. */
    limiti?: boolean;
    limitatore?: Limitatore;
  },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** Conta la richiesta per utente; oltre la soglia risponde 429 e ferma la rotta. */
  const frenoExport = async (req: FastifyRequest, reply: FastifyReply) => {
    const ctx = contesto(req);
    const attesa = limitatore.consuma(`export:${ctx.tenantId}:${ctx.userId}`, LIMITE_EXPORT);
    if (attesa !== null) {
      req.log.warn('limite di frequenza superato (esportazioni)');
      reply.header('retry-after', String(attesa));
      return inviaErrore(
        reply,
        429,
        'TROPPI_TENTATIVI',
        'Troppe esportazioni: riprova tra qualche minuto',
        { riprovaTraSecondi: attesa },
      );
    }
  };

  app.post(
    '/export',
    {
      ...(limiti ? { preHandler: frenoExport } : {}),
      schema: {
        tags: ['export'],
        summary: 'Richiede un’esportazione in PDF (generata dal worker)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaExport,
        response: { 202: schemaExport, 429: schemaErrore, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const sedeId = req.body.sedeId ?? null;
      const b = req.body;
      if (b.tipo === 'documento_compilato')
        throw new ErroreApi(400, 'TIPO_NON_RICHIEDIBILE', 'Si genera compilando il modello');
      if (b.tipo === 'manuale_autocontrollo')
        throw new ErroreApi(400, 'TIPO_NON_RICHIEDIBILE', 'Si genera dal manuale di autocontrollo');
      if (b.tipo !== 'piano') richiedi(ctx, 'export', 'scrittura', sedeId ?? undefined);
      if (b.tipo === 'completo' && (sedeId || !haCapacita(ctx, 'export_completo'))) {
        throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');
      }
      // F-077/F-079: si esporta solo ciò che si può leggere su quella sede.
      for (const f of LETTURE_NECESSARIE[b.tipo]) richiedi(ctx, f, 'lettura', sedeId ?? undefined);
      const e = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (sedeId && !(await leggiSede(tx, sedeId))) {
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        }
        // F-078: la sede è quella del piano; servono la lettura del piano ed export lì.
        let parametri: Record<string, unknown> = TIPI_CON_PERIODO.includes(b.tipo)
          ? { dal: b.dal, al: b.al }
          : {};
        let sedeExport = sedeId;
        if (b.tipo === 'piano') {
          const v = await leggiVersionePiano(tx, b.versioneId ?? '');
          const p = v ? await leggiPiano(tx, v.pianoId) : null;
          // F-332: il Dipendente esporta solo la versione in vigore (se ha l'export).
          if (
            !v ||
            !p ||
            !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined) ||
            !versioneLeggibile(ctx, v)
          ) {
            throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
          }
          richiedi(ctx, 'export', 'scrittura', p.sedeId ?? undefined);
          parametri = { versioneId: v.id, numero: v.numero };
          sedeExport = p.sedeId;
        }
        if (b.tipo === 'report_confronto') {
          richiediFunzione(ctx, 'report_avanzati');
          const f = schemaFiltriConfronto.safeParse({
            dal: b.dal,
            al: b.al,
            confrontoDal: b.confrontoDal,
            confrontoAl: b.confrontoAl,
          });
          if (!f.success)
            throw new ErroreApi(400, 'VALIDAZIONE', 'Periodi non validi', {
              al: ['Periodo non valido'],
            });
          const sedi = await sediDelReport(tx, ctx);
          if (sedi.length === 0) richiedi(ctx, 'dashboard', 'lettura');
          parametri = { ...periodiConfronto(f.data), sedi: sedi.map((s) => s.id) };
        }
        if (b.tipo === 'matrice_allergeni') {
          if (sedeId) throw new ErroreApi(400, 'VALIDAZIONE', 'La matrice è dell’azienda');
          richiediLetturaRicette(ctx);
        }
        if (b.tipo === 'etichetta_prodotto') {
          if (sedeId) throw new ErroreApi(400, 'VALIDAZIONE', 'L’etichetta è dell’azienda');
          richiediLetturaRicette(ctx);
          const r = await prodottoDaEtichettare(tx, b.ricettaId ?? '');
          const etichetta = {
            ricettaId: r.id,
            lotto: b.lotto ?? null,
            dataProduzione: b.dataProduzione ?? null,
            formato: b.formato ?? 'completo',
            pesoNettoG: b.pesoNettoG ?? null,
            prezzoKg: b.prezzoKg ?? null,
            codice: b.codice ?? 'nessuno',
            lingua: b.lingua ?? 'it',
            mercato: b.mercato ?? 'ue',
            // F-336: misure dei formati che si adattano al supporto.
            ...(b.larghezzaMm ? { larghezzaMm: b.larghezzaMm } : {}),
            ...(b.altezzaMm ? { altezzaMm: b.altezzaMm } : {}),
            confezionePiccola: b.confezionePiccola ?? false,
          };
          await verificaStampaSingola(tx, etichetta);
          parametri = etichetta;
        }
        if (b.tipo === 'allergeni_menu') {
          if (sedeId) throw new ErroreApi(400, 'VALIDAZIONE', 'Il menu è dell’azienda');
          richiediLetturaRicette(ctx);
          const v = await versioneDaStampare(tx, ctx, b.menuId ?? '');
          parametri = { ...v, formato: b.formatoAllergeni ?? 'cartello' };
        }
        if (b.tipo === 'scheda_prodotto') {
          if (sedeId) throw new ErroreApi(400, 'VALIDAZIONE', 'La scheda è dell’azienda');
          richiediLetturaRicette(ctx);
          const r = b.ricettaId ? await prodottoDaEtichettare(tx, b.ricettaId) : null;
          parametri = { ricettaId: r?.id ?? null };
        }
        if (b.tipo === 'organigramma') {
          if (sedeId) throw new ErroreApi(400, 'VALIDAZIONE', 'L’organigramma è dell’azienda');
          parametri = { sedi: ctx.sedi === '*' ? null : [...ctx.sedi] };
        }
        if (b.tipo === 'modulo_vuoto') {
          const m = await trovaModelloDocumento(tx, b.modelloId ?? '');
          if (!m) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
          parametri = { modelloId: m.id };
        }
        if (b.tipo === 'registro_vuoto') {
          const m = await leggiModello(tx, b.modelloRegistroId ?? '');
          const p = b.puntoId ? await leggiPunto(tx, b.puntoId) : null;
          if (!m || (b.puntoId && (p?.sedeId !== sedeId || p.modelloId !== m.id)))
            throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
          parametri = {
            modelloRegistroId: m.id,
            puntoId: p?.id ?? null,
            righe: b.righe ?? RIGHE_REGISTRO_VUOTO.predefinite,
          };
        }
        if (b.tipo === 'verifica_interna') {
          richiediFunzione(ctx, 'audit_interni');
          const v = await leggiVerificaInterna(tx, b.verificaId ?? '');
          if (!v || v.sedeId !== sedeId)
            throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
          parametri = { verificaId: v.id };
        }
        if (b.tipo === 'verbale_visita') {
          const v = await leggiVerbaleVisita(tx, b.verbaleId ?? '');
          if (!v || v.sedeId !== sedeId)
            throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
          parametri = { verbaleId: v.id };
        }
        const riga = await creaExport(tx, {
          tenantId: ctx.tenantId,
          sedeId: sedeExport,
          richiestoDa: ctx.userId,
          tipo: b.tipo,
          parametri,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'export_job',
          entitaId: riga.id,
          sedeId: sedeExport,
          dopo: { tipo: riga.tipo, stato: 'in_coda', ...periodo(riga) },
        });
        return pubblico(tx, riga, archivio, new Date());
      });
      await accodaExport({ tenantId: ctx.tenantId, exportId: e.id });
      return reply.code(202).send(e);
    },
  );

  app.get(
    '/export',
    {
      schema: {
        tags: ['export'],
        summary: 'Le proprie esportazioni, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoExport, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'export', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const adesso = new Date();
        const righe = await elencoExport(tx);
        const nomi = lettoreNomi(tx);
        const elenco = [];
        for (const r of righe) elenco.push(await pubblico(tx, r, archivio, adesso, nomi));
        return { export: elenco };
      });
    },
  );

  app.get(
    '/export/:exportId',
    {
      schema: {
        tags: ['export'],
        summary: 'Stato di un’esportazione e collegamento per scaricarla',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), exportId: z.uuid() }),
        response: { 200: schemaExport, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'export', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const e = await leggiExport(tx, req.params.exportId);
        if (!e) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        return pubblico(tx, e, archivio, new Date());
      });
    },
  );
}
