/**
 * Esportazioni PDF (F-076): il job `export-pdf` prende una richiesta, compone il documento dal
 * modello, lo stampa con Chromium e lo salva come file dell'azienda (funzionalità `export`),
 * scaricabile fino alla scadenza. Ripete in caso di errore; all'ultimo tentativo la richiesta
 * passa in `errore`. Inizio e fine sono nell'audit log.
 */
import { randomUUID, createHash } from 'node:crypto';
import {
  audit,
  avviaExport,
  completaExport,
  erroreExport,
  inserisciFileGenerato,
  leggiAzienda,
  leggiFile,
  leggiSede,
  withTenant,
  type RigaExport,
  type Tx,
} from '@haccp/db';
import {
  pdfDiProva,
  pdfPiano,
  pdfRegistri,
  type DocumentoPdf,
  type Intestazione,
} from '@haccp/pdf-templates';
import {
  CODA_EXPORT,
  GIORNI_VALIDITA_EXPORT,
  schemaJobExport,
  schemaParametriPiano,
  schemaParametriRegistri,
} from '@haccp/shared';
import { datiPiano } from './export-piano.js';
import { datiRegistri } from './export-registri.js';
import { contestoSistema, definisciJob, type DefinizioneJob } from './coda.js';
import type { StampaPdf } from './pdf.js';
import type { ArchivioWorker } from './storage.js';

/** Tentativi del job (parametro tecnico). */
export const TENTATIVI_EXPORT = 3;
const LOGO_MAX_BYTE = 2 * 1024 * 1024;

type Componi = (
  tx: Tx,
  e: RigaExport,
  intestazione: Omit<Intestazione, 'titolo'>,
  adesso: Date,
  archivio: ArchivioWorker,
) => Promise<DocumentoPdf>;

/** Modelli per tipo. */
const MODELLI: Record<string, Componi> = {
  prova: (_tx, _e, intestazione, adesso) => Promise.resolve(pdfDiProva(intestazione, adesso)),
  // F-077: la sede e il periodo sono stati verificati (ambito e permessi) alla richiesta.
  registri: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriRegistri.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    return pdfRegistri(intestazione, await datiRegistri(tx, e.sedeId, p.dal, p.al), adesso);
  },
  // F-078: versione e permessi verificati alla richiesta.
  piano: async (tx, e, intestazione, adesso, archivio) => {
    const p = schemaParametriPiano.parse(e.parametri);
    return pdfPiano(intestazione, await datiPiano(tx, p.versioneId, archivio), adesso);
  },
};

const nomeFile = (e: RigaExport, adesso: Date) => {
  const p = schemaParametriRegistri.safeParse(e.parametri);
  const v = schemaParametriPiano.safeParse(e.parametri);
  if (p.success) return `${e.tipo}-${p.data.dal}-${p.data.al}.pdf`;
  if (v.success) return `piano-haccp-versione-${String(v.data.numero)}.pdf`;
  return `${e.tipo}-${adesso.toISOString().slice(0, 10)}.pdf`;
};

async function intestazioneDi(
  tx: Tx,
  e: RigaExport,
  archivio: ArchivioWorker,
): Promise<Omit<Intestazione, 'titolo'>> {
  const azienda = await leggiAzienda(tx, e.tenantId);
  const sede = e.sedeId ? await leggiSede(tx, e.sedeId) : null;
  let logo: string | null = null;
  if (azienda?.logoFileId) {
    const f = await leggiFile(tx, azienda.logoFileId);
    if (f?.stato === 'caricato' && /^image\/(png|jpeg|webp)$/.test(f.mime)) {
      const b = await archivio.leggi(f.chiaveStorage);
      if (b && b.length <= LOGO_MAX_BYTE) logo = `data:${f.mime};base64,${b.toString('base64')}`;
    }
  }
  return { azienda: azienda?.ragioneSociale ?? '', sede: sede?.nome ?? null, logo };
}

export function jobExport(o: {
  stampa: StampaPdf;
  archivio: ArchivioWorker;
  adesso?: () => Date;
}): DefinizioneJob {
  const adesso = o.adesso ?? (() => new Date());
  return definisciJob({
    nome: CODA_EXPORT,
    dati: schemaJobExport,
    ripetizioni: { volte: TENTATIVI_EXPORT - 1, ritardoSecondi: 30 },
    scadenzaSecondi: 300,
    esegui: async ({ tenantId, exportId }, { db, log, ripetizione }) => {
      const ctx = contestoSistema(tenantId);
      const ora = adesso();
      try {
        const preparato = await withTenant(db, ctx, async (tx) => {
          const e = await avviaExport(tx, exportId);
          if (!e) return null;
          const componi = MODELLI[e.tipo];
          if (!componi) throw new Error(`tipo di esportazione sconosciuto: ${e.tipo}`);
          const documento = await componi(
            tx,
            e,
            await intestazioneDi(tx, e, o.archivio),
            ora,
            o.archivio,
          );
          return { e, documento };
        });
        if (!preparato) return;
        const { e, documento } = preparato;
        const pdf = await o.stampa(documento);
        const fileId = randomUUID();
        const chiave = `t/${tenantId}/${fileId}`;
        await o.archivio.scrivi(chiave, pdf, 'application/pdf');
        await withTenant(db, ctx, async (tx) => {
          await inserisciFileGenerato(tx, {
            id: fileId,
            tenantId,
            sedeId: e.sedeId,
            funzionalita: 'export',
            chiaveStorage: chiave,
            nomeOriginale: nomeFile(e, ora),
            mime: 'application/pdf',
            dimensione: pdf.length,
            sha256: createHash('sha256').update(pdf).digest('hex'),
            caricatoDa: e.richiestoDa,
          });
          await completaExport(tx, e.id, {
            fileId,
            impronta: documento.impronta,
            scadeIl: new Date(ora.getTime() + GIORNI_VALIDITA_EXPORT * 86_400_000),
          });
          await audit(tx, ctx, {
            azione: 'export',
            entitaTipo: 'export_job',
            entitaId: e.id,
            sedeId: e.sedeId,
            dopo: { tipo: e.tipo, stato: 'completato', fileId, impronta: documento.impronta },
          });
        });
        log('info', 'esportazione completata', { tenantId, exportId, byte: pdf.length });
      } catch (errore) {
        const messaggio = errore instanceof Error ? errore.message : String(errore);
        if (ripetizione >= TENTATIVI_EXPORT - 1) {
          await withTenant(db, ctx, async (tx) => {
            await erroreExport(tx, exportId, messaggio);
            await audit(tx, ctx, {
              azione: 'export',
              entitaTipo: 'export_job',
              entitaId: exportId,
              dopo: { stato: 'errore' },
            });
          });
        }
        throw errore;
      }
    },
  }) as DefinizioneJob;
}
