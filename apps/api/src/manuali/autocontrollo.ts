/**
 * Manuale di autocontrollo per tipologia di attività (F-210, docs/06). Una bozza per sede con la
 * tipologia (etichetta di partenza) e il testo dei capitoli; il resto si compone dai dati del
 * sistema e ciò che manca resta "da completare". La generazione chiede il PDF al worker
 * (esportazione `manuale_autocontrollo`), che lo salva come nuova versione del manuale HACCP della
 * sede (F-174): in bozza finché non è approvata con firma (F-058), una sola versione in vigore,
 * storico, modalità ispezione e pacchetto per l'organo di controllo restano quelli del manuale.
 * Permessi `documenti` (scrittura per comporre, più `export` per generare). Tutto nell'audit log.
 */
import {
  audit,
  aggiornaManualeAutocontrollo,
  creaExport,
  creaManualeAutocontrollo,
  datiIntestazioneExport,
  datiManualeAutocontrollo,
  fontiProdottiManuale,
  leggiAzienda,
  leggiExport,
  leggiManualeAutocontrollo,
  leggiManualeSede,
  leggiDocumento,
  leggiSede,
  nomiUtenti,
  versioniDocumento,
  withTenant,
  type Db,
  type RigaManualeAutocontrollo,
  type Tx,
} from '@haccp/db';
import {
  can,
  CHIAVI_CAPITOLI_MANUALE,
  componiCapitoli,
  contenutoManualeAutocontrollo,
  dataLocale,
  intestazioneExport,
  LOGO_MAX_BYTE_EXPORT,
  prodottiDelManuale,
  schemaErrore,
  schemaManualeAutocontrollo,
  schemaManualeGenerato,
  schemaParametriSede,
  schemaSalvaManualeAutocontrollo,
  schemaTestiManuale,
  testiDiPartenza,
  TIPOLOGIE_ATTIVITA,
  VERSIONE_MODELLO_MANUALE,
  type ManualeAutocontrollo,
  type ManualeGenerato,
  type TipologiaAttivita,
} from '@haccp/shared';
import { pdfManualeAutocontrollo } from '@haccp/pdf-templates';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import type { AccodaExport } from '../export/rotte.js';
import type { ArchivioFile } from '../file/archivio.js';
import type { ArchivioLocale } from '../file/archivio-locale.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { documentoManualeSede } from './rotte.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const tipologiaDi = (t: string): TipologiaAttivita =>
  (TIPOLOGIE_ATTIVITA as readonly string[]).includes(t) ? (t as TipologiaAttivita) : 'ristorante';
const testiDi = (r: RigaManualeAutocontrollo): Record<string, string> =>
  z.record(z.string(), z.string()).parse(r.capitoli);

/**
 * Anteprima: pagina HTML senza script (dati passati da `escapa`), mostrata dal client in un
 * iframe `sandbox=""` via `srcdoc`. Questa CSP vale solo per la sua risposta: niente script né
 * richieste, stili in linea del modello e logo come `data:`; non incorniciabile da altre pagine.
 */
export const CSP_ANTEPRIMA =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

/** Versione del manuale (F-174) in attesa di approvazione, se c'è. */
/** Dati del sistema per il manuale della sede, con le schede dei prodotti finiti (F-322). */
async function datiManuale(tx: Tx, tenantId: string, sedeId: string, adesso: Date) {
  return {
    ...(await datiManualeAutocontrollo(tx, tenantId, sedeId, dataLocale(adesso))),
    prodotti: prodottiDelManuale(await fontiProdottiManuale(tx)),
  };
}

async function versioneInAttesa(tx: Tx, sedeId: string) {
  const m = await leggiManualeSede(tx, sedeId);
  const d = m ? await leggiDocumento(tx, m.documentoId) : null;
  if (d?.stato !== 'attivo') return null;
  const bozza = (await versioniDocumento(tx, d.id)).find((v) => v.stato === 'bozza');
  return { documentoId: d.id, versioneInAttesa: bozza?.numero ?? null };
}

async function pubblico(
  tx: Tx,
  ctx: ContestoRichiesta,
  sedeId: string,
  r: RigaManualeAutocontrollo | null,
): Promise<ManualeAutocontrollo> {
  const azienda = await leggiAzienda(tx, ctx.tenantId);
  const dati = r ? await datiManuale(tx, ctx.tenantId, sedeId, new Date()) : null;
  const nomi = r
    ? await nomiUtenti(tx, [r.aggiornatoDa, ...(r.generatoDa ? [r.generatoDa] : [])])
    : null;
  // Le esportazioni sono personali (RLS): lo stato si vede solo se l'ha chiesta chi legge.
  const e = r?.ultimoExportId ? await leggiExport(tx, r.ultimoExportId) : null;
  return {
    sedeId,
    tipologiaAzienda: azienda?.tipologiaAttivita ?? null,
    bozza: r
      ? {
          id: r.id,
          tipologia: tipologiaDi(r.tipologia),
          modelloVersione: r.modelloVersione,
          aggiornatoIl: r.aggiornatoIl.toISOString(),
          aggiornatoDa: nomi?.get(r.aggiornatoDa) ?? '',
          generatoIl: r.generatoIl?.toISOString() ?? null,
          generatoDa: r.generatoDa ? (nomi?.get(r.generatoDa) ?? '') : null,
        }
      : null,
    capitoli: r && dati ? componiCapitoli(tipologiaDi(r.tipologia), testiDi(r), dati) : [],
    dati,
    manuale: await versioneInAttesa(tx, sedeId),
    ultimaGenerazione: e
      ? {
          exportId: e.id,
          stato: z.enum(['in_coda', 'in_corso', 'completato', 'errore']).parse(e.stato),
        }
      : null,
    puoGenerare: can(ctx, 'export', 'scrittura', sedeId),
  };
}

export function rotteManualeAutocontrollo(
  istanza: FastifyInstance,
  {
    db,
    accodaExport,
    archivio,
  }: { db: Db; accodaExport: AccodaExport; archivio: ArchivioFile | ArchivioLocale },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const url = '/sedi/:sedeId/manuale-autocontrollo';

  app.get(
    url,
    {
      schema: {
        tags: ['documenti'],
        summary: 'Bozza del manuale di autocontrollo della sede, composta con i dati del sistema',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaManualeAutocontrollo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      // Lavoro di redazione: chi legge soltanto vede il manuale approvato (F-174).
      richiedi(ctx, 'documenti', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return pubblico(tx, ctx, sedeId, await leggiManualeAutocontrollo(tx, sedeId));
      });
    },
  );

  // Anteprima prima di generare: la stessa composizione del worker (dati di questo momento e
  // testi salvati nella bozza), con intestazione e avvertenza, come pagina HTML. Lettura: nessuna
  // voce di audit (la generazione resta tracciata).
  app.get(
    `${url}/anteprima`,
    {
      schema: {
        tags: ['documenti'],
        summary:
          'Anteprima HTML del manuale di autocontrollo della sede (stesso contenuto del PDF), senza generarlo',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'documenti', 'scrittura', sedeId);
      const adesso = new Date();
      const { contenuto, intestazione } = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const r = await leggiManualeAutocontrollo(tx, sedeId);
        if (!r) throw nonTrovato();
        const dati = await datiManuale(tx, ctx.tenantId, sedeId, adesso);
        return {
          contenuto: contenutoManualeAutocontrollo(tipologiaDi(r.tipologia), testiDi(r), dati),
          intestazione: await datiIntestazioneExport(tx, ctx.tenantId, sedeId),
        };
      });
      const b = intestazione.logo
        ? await archivio.leggi(intestazione.logo.chiaveStorage, LOGO_MAX_BYTE_EXPORT)
        : null;
      const logo =
        intestazione.logo && b && b.length <= LOGO_MAX_BYTE_EXPORT
          ? `data:${intestazione.logo.mime};base64,${b.toString('base64')}`
          : null;
      const html = pdfManualeAutocontrollo(
        intestazioneExport(intestazione, logo),
        contenuto,
        adesso,
      ).anteprima();
      return reply
        .header('content-type', 'text/html; charset=utf-8')
        .header('content-security-policy', CSP_ANTEPRIMA)
        .header('cache-control', 'no-store')
        .send(html);
    },
  );

  // Crea la bozza (testi di partenza della tipologia) o ne cambia tipologia e testi.
  app.put(
    url,
    {
      schema: {
        tags: ['documenti'],
        summary: 'Crea o aggiorna la bozza del manuale di autocontrollo della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaSalvaManualeAutocontrollo,
        response: { 200: schemaManualeAutocontrollo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const b = req.body;
      richiedi(ctx, 'documenti', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const esistente = await leggiManualeAutocontrollo(tx, sedeId);
        const nuovi = schemaTestiManuale.parse(b.capitoli ?? {});
        if (!esistente) {
          const capitoli = { ...testiDiPartenza(b.tipologia), ...nuovi };
          const r = await creaManualeAutocontrollo(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            tipologia: b.tipologia,
            capitoli,
            modelloVersione: VERSIONE_MODELLO_MANUALE,
            creatoDa: ctx.userId,
          });
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'manuale_autocontrollo',
            entitaId: r.id,
            sedeId,
            dopo: { tipologia: r.tipologia, modelloVersione: r.modelloVersione, capitoli },
          });
          return pubblico(tx, ctx, sedeId, r);
        }
        const prima = testiDi(esistente);
        // Una nuova tipologia può avere capitoli in più: partono dal testo di partenza.
        const capitoli = { ...testiDiPartenza(b.tipologia), ...prima, ...nuovi };
        const cambiati = CHIAVI_CAPITOLI_MANUALE.filter((k) => capitoli[k] !== prima[k]);
        if (cambiati.length === 0 && b.tipologia === esistente.tipologia)
          return pubblico(tx, ctx, sedeId, esistente);
        const r = await aggiornaManualeAutocontrollo(tx, esistente.id, {
          tipologia: b.tipologia,
          capitoli,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'manuale_autocontrollo',
          entitaId: r.id,
          sedeId,
          prima: {
            tipologia: esistente.tipologia,
            capitoli: Object.fromEntries(cambiati.map((k) => [k, prima[k] ?? null])),
          },
          dopo: {
            tipologia: r.tipologia,
            capitoli: Object.fromEntries(cambiati.map((k) => [k, capitoli[k] ?? null])),
          },
        });
        return pubblico(tx, ctx, sedeId, r);
      });
    },
  );

  // Genera il PDF: diventa una nuova versione del manuale HACCP della sede, in bozza se la
  // categoria richiede l'approvazione (quella in vigore resta finché la nuova non è firmata).
  app.post(
    `${url}/genera`,
    {
      schema: {
        tags: ['documenti'],
        summary:
          'Genera il PDF del manuale di autocontrollo come nuova versione del manuale HACCP della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 202: schemaManualeGenerato, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'documenti', 'scrittura', sedeId);
      richiedi(ctx, 'export', 'scrittura', sedeId);
      const esito = await withTenant(db, contestoDb(ctx), async (tx): Promise<ManualeGenerato> => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const r = await leggiManualeAutocontrollo(tx, sedeId);
        if (!r) throw nonTrovato();
        const { d, categoria } = await documentoManualeSede(tx, ctx, sedeId);
        if (
          (categoria?.richiedeApprovazione ?? false) &&
          (await versioniDocumento(tx, d.id)).some((v) => v.stato === 'bozza')
        )
          throw new ErroreApi(
            409,
            'VERSIONE_IN_APPROVAZIONE',
            'C’è già una versione del manuale in attesa di approvazione',
          );
        const e = await creaExport(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          richiestoDa: ctx.userId,
          tipo: 'manuale_autocontrollo',
          // I testi si copiano alla richiesta: il PDF riporta quelli di questo momento.
          parametri: {
            manualeId: r.id,
            documentoId: d.id,
            tipologia: r.tipologia,
            capitoli: testiDi(r),
          },
        });
        const dopo = await aggiornaManualeAutocontrollo(tx, r.id, {
          ultimoExportId: e.id,
          generatoIl: new Date(),
          generatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'manuale_autocontrollo',
          entitaId: r.id,
          sedeId,
          prima: { ultimoExportId: r.ultimoExportId },
          dopo: { ultimoExportId: e.id, documentoId: d.id, generatoIl: dopo.generatoIl },
        });
        return { exportId: e.id, documentoId: d.id };
      });
      await accodaExport({ tenantId: ctx.tenantId, exportId: esito.exportId });
      return reply.code(202).send(esito);
    },
  );
}
