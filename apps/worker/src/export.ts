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
  datiIntestazioneExport,
  inserisciFileGenerato,
  withTenant,
  type RigaExport,
  type Tx,
} from '@haccp/db';
import {
  pdfDiProva,
  pdfNc,
  pdfPiano,
  pdfRegistri,
  pdfConfrontoSedi,
  pdfAllergeniMenu,
  pdfContaminazione,
  pdfOrganigramma,
  pdfSchedeProdotto,
  pdfMatriceAllergeni,
  pdfModulo,
  pdfRegistroVuoto,
  pdfVerificaInterna,
  pdfVerbaleVisita,
  pdfManualeAutocontrollo,
  type DocumentoPdf,
  type Intestazione,
} from '@haccp/pdf-templates';
import {
  CODA_EXPORT,
  GIORNI_VALIDITA_EXPORT,
  schemaJobExport,
  schemaParametriAllergeniMenu,
  schemaParametriPiano,
  schemaParametriRegistri,
  schemaParametriCompilazione,
  schemaParametriModuloVuoto,
  schemaParametriRegistroVuoto,
  schemaParametriVerbale,
  schemaParametriVerifica,
  schemaParametriManualeAutocontrollo,
  intestazioneExport,
  LOGO_MAX_BYTE_EXPORT,
  dataLocale,
} from '@haccp/shared';
import { exportCompleto } from './export-completo.js';
import { archiviaCompilazione } from './export-archivio.js';
import { datiCompilazione, datiModuloVuoto, datiRegistroVuoto } from './export-moduli.js';
import { archiviaManuale, datiManuale } from './export-manuale.js';
import { datiNc } from './export-nc.js';
import { datiAllergeniMenu, datiMatriceAllergeni } from './export-allergeni.js';
import { datiContaminazione } from './export-contaminazione.js';
import { datiOrganigramma } from './export-organigramma.js';
import { datiSchedeProdotto } from './export-scheda-prodotto.js';
import { documentoEtichetta } from './export-etichetta.js';
import { datiConfronto } from './export-report.js';
import { pacchettoIspezione } from './export-pacchetto.js';
import { datiPiano } from './export-piano.js';
import { datiRegistri } from './export-registri.js';
import { datiVerifica } from './export-verifica.js';
import { datiVerbale } from './export-verbale.js';
import { planimetrieDelManuale } from './export-planimetrie.js';
import { contestoSistema, definisciJob, type DefinizioneJob } from './coda.js';
import type { StampaPdf } from './pdf.js';
import type { ArchivioWorker } from './storage.js';

/** Tentativi del job (parametro tecnico). */
export const TENTATIVI_EXPORT = 3;

/** File prodotto da un'esportazione. */
export interface Prodotto {
  contenuto: Buffer;
  mime: string;
  estensione: string;
  impronta: string;
  /** F-167: passo finale nella stessa transazione che completa l'esportazione. */
  dopo?: (tx: Tx, contenuto: Buffer) => Promise<void>;
}
/** Seconda fase, fuori dalla transazione: stampa dei PDF ed eventuale archivio ZIP. */
export type Genera = (stampa: StampaPdf) => Promise<Prodotto>;
type Componi = (
  tx: Tx,
  e: RigaExport,
  intestazione: Omit<Intestazione, 'titolo'>,
  adesso: Date,
  archivio: ArchivioWorker,
) => Promise<Genera>;

const comePdf =
  (documento: DocumentoPdf): Genera =>
  async (stampa) => ({
    contenuto: await stampa(documento),
    mime: 'application/pdf',
    estensione: 'pdf',
    impronta: documento.impronta,
  });

/** Modelli per tipo. */
const MODELLI: Record<string, Componi> = {
  prova: (_tx, _e, intestazione, adesso) =>
    Promise.resolve(comePdf(pdfDiProva(intestazione, adesso))),
  // F-077: la sede e il periodo sono stati verificati (ambito e permessi) alla richiesta.
  registri: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriRegistri.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    return comePdf(
      pdfRegistri(intestazione, await datiRegistri(tx, e.sedeId, p.dal, p.al), adesso),
    );
  },
  // F-079: NC del periodo; pacchetto ispezione (ZIP).
  nc: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriRegistri.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    return comePdf(pdfNc(intestazione, await datiNc(tx, e.sedeId, p.dal, p.al), adesso));
  },
  // F-080: tutto il tenant (capacità `export_completo` verificata alla richiesta).
  completo: (tx, _e, intestazione, adesso, archivio) =>
    exportCompleto(tx, { intestazione, adesso, archivio }),
  pacchetto_ispezione: async (tx, e, intestazione, adesso, archivio) => {
    const p = schemaParametriRegistri.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    return pacchettoIspezione(tx, {
      sedeId: e.sedeId,
      dal: p.dal,
      al: p.al,
      intestazione,
      adesso,
      archivio,
    });
  },
  // F-098: report di un audit interno della sede (verificati sede e permessi alla richiesta).
  verifica_interna: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriVerifica.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    return comePdf(
      pdfVerificaInterna(intestazione, await datiVerifica(tx, e.sedeId, p.verificaId), adesso),
    );
  },
  // F-436: verbale di visita della sede (verificati sede e permessi alla richiesta).
  verbale_visita: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriVerbale.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    return comePdf(
      pdfVerbaleVisita(intestazione, await datiVerbale(tx, e.sedeId, p.verbaleId), adesso),
    );
  },
  // F-165: moduli vuoti da compilare a mano (modello verificato alla richiesta).
  modulo_vuoto: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriModuloVuoto.parse(e.parametri);
    return comePdf(pdfModulo(intestazione, await datiModuloVuoto(tx, p.modelloId), adesso));
  },
  registro_vuoto: async (tx, e, intestazione, adesso) => {
    const p = schemaParametriRegistroVuoto.parse(e.parametri);
    return comePdf(
      pdfRegistroVuoto(
        intestazione,
        await datiRegistroVuoto(tx, { ...p, sedeId: e.sedeId }),
        adesso,
      ),
    );
  },
  // F-166: modello compilato (valori controllati alla compilazione).
  documento_compilato: async (tx, e, intestazione, adesso, archivio) => {
    const p = schemaParametriCompilazione.parse(e.parametri);
    const dati = await datiCompilazione(tx, p.compilazioneId);
    // F-226: il manuale HACCP della sede porta in appendice le planimetrie dei locali.
    const planimetrie = await planimetrieDelManuale(tx, p.compilazioneId, archivio);
    const genera = comePdf(pdfModulo(intestazione, { ...dati, planimetrie }, adesso));
    // F-167: il PDF va anche nell'archivio documenti, se richiesto alla compilazione.
    return async (stampa) => ({
      ...(await genera(stampa)),
      dopo: async (txFinale, contenuto) => {
        await archiviaCompilazione(txFinale, {
          compilazioneId: p.compilazioneId,
          pdf: contenuto,
          archivio,
        });
      },
    });
  },
  // F-099: confronto tra le sedi decise alla richiesta.
  // F-303: matrice degli allergeni delle ricette attive (permesso verificato alla richiesta).
  matrice_allergeni: async (tx, _e, intestazione, adesso) =>
    comePdf(pdfMatriceAllergeni(intestazione, await datiMatriceAllergeni(tx), adesso)),
  // F-304: etichetta del prodotto (ricetta e permesso verificati alla richiesta).
  // F-307: dal registro delle stampe, le copie sul foglio o sul rotolo scelto.
  etichetta_prodotto: async (tx, e, intestazione, adesso) =>
    comePdf(await documentoEtichetta(tx, e.parametri, intestazione, adesso)),
  // F-320: cartello o scheda allergeni di un menu (versione e permesso decisi alla richiesta).
  allergeni_menu: async (tx, e, intestazione, adesso) =>
    comePdf(pdfAllergeniMenu(intestazione, await datiAllergeniMenu(tx, e.parametri), adesso)),
  // F-321: matrice della contaminazione crociata della sede (permesso verificato alla richiesta).
  contaminazione_crociata: async (tx, e, intestazione, adesso) =>
    comePdf(pdfContaminazione(intestazione, await datiContaminazione(tx, e.sedeId ?? ''), adesso)),
  // F-322: schede prodotto (prodotto e permesso verificati alla richiesta).
  scheda_prodotto: async (tx, e, intestazione, adesso) =>
    comePdf(pdfSchedeProdotto(intestazione, await datiSchedeProdotto(tx, e.parametri), adesso)),
  // F-227: organigramma (anagrafica e sedi verificate alla richiesta).
  organigramma: async (tx, e, intestazione, adesso) =>
    comePdf(pdfOrganigramma(intestazione, await datiOrganigramma(tx, e.parametri, adesso), adesso)),
  report_confronto: async (tx, e, intestazione, adesso) =>
    comePdf(pdfConfrontoSedi(intestazione, await datiConfronto(tx, e.parametri, adesso), adesso)),
  // F-210: sede, permessi e documento del manuale verificati alla richiesta.
  manuale_autocontrollo: async (tx, e, intestazione, adesso, archivio) => {
    const p = schemaParametriManualeAutocontrollo.parse(e.parametri);
    if (!e.sedeId) throw new Error('sede mancante');
    const { sedeId } = e;
    const genera = comePdf(
      pdfManualeAutocontrollo(
        intestazione,
        await datiManuale(tx, { tenantId: e.tenantId, sedeId, p, adesso }),
        adesso,
      ),
    );
    return async (stampa) => ({
      ...(await genera(stampa)),
      dopo: async (txFinale, contenuto) => {
        await archiviaManuale(txFinale, {
          tenantId: e.tenantId,
          sedeId,
          documentoId: p.documentoId,
          richiestoDa: e.richiestoDa,
          exportId: e.id,
          pdf: contenuto,
          archivio,
          adesso,
        });
      },
    });
  },
  // F-078: versione e permessi verificati alla richiesta.
  piano: async (tx, e, intestazione, adesso, archivio) => {
    const p = schemaParametriPiano.parse(e.parametri);
    return comePdf(pdfPiano(intestazione, await datiPiano(tx, p.versioneId, archivio), adesso));
  },
};

const nomeFile = (e: RigaExport, adesso: Date, estensione: string) => {
  const p = schemaParametriRegistri.safeParse(e.parametri);
  const v = schemaParametriPiano.safeParse(e.parametri);
  const tipo = e.tipo.replaceAll('_', '-');
  if (p.success) return `${tipo}-${p.data.dal}-${p.data.al}.${estensione}`;
  if (v.success) return `piano-haccp-versione-${String(v.data.numero)}.${estensione}`;
  const a = schemaParametriAllergeniMenu.safeParse(e.parametri);
  if (a.success)
    return `allergeni-${a.data.formato}-versione-${String(a.data.versione)}.${estensione}`;
  return `${tipo}-${dataLocale(adesso)}.${estensione}`;
};

async function intestazioneDi(
  tx: Tx,
  e: RigaExport,
  archivio: ArchivioWorker,
): Promise<Omit<Intestazione, 'titolo'>> {
  // F-171: P.IVA, REA e SCIA della sede nell'intestazione (nessun dato personale del titolare).
  const d = await datiIntestazioneExport(tx, e.tenantId, e.sedeId);
  const b = d.logo ? await archivio.leggi(d.logo.chiaveStorage) : null;
  const logo =
    d.logo && b && b.length <= LOGO_MAX_BYTE_EXPORT
      ? `data:${d.logo.mime};base64,${b.toString('base64')}`
      : null;
  return intestazioneExport(d, logo);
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
          const genera = await componi(
            tx,
            e,
            await intestazioneDi(tx, e, o.archivio),
            ora,
            o.archivio,
          );
          return { e, genera };
        });
        if (!preparato) return;
        const { e, genera } = preparato;
        const prodotto = await genera(o.stampa);
        const pdf = prodotto.contenuto;
        const fileId = randomUUID();
        const chiave = `t/${tenantId}/${fileId}`;
        await o.archivio.scrivi(chiave, pdf, prodotto.mime);
        await withTenant(db, ctx, async (tx) => {
          await inserisciFileGenerato(tx, {
            id: fileId,
            tenantId,
            sedeId: e.sedeId,
            funzionalita: 'export',
            chiaveStorage: chiave,
            nomeOriginale: nomeFile(e, ora, prodotto.estensione),
            mime: prodotto.mime,
            dimensione: pdf.length,
            sha256: createHash('sha256').update(pdf).digest('hex'),
            caricatoDa: e.richiestoDa,
          });
          await completaExport(tx, e.id, {
            fileId,
            impronta: prodotto.impronta,
            scadeIl: new Date(ora.getTime() + GIORNI_VALIDITA_EXPORT * 86_400_000),
          });
          await audit(tx, ctx, {
            azione: 'export',
            entitaTipo: 'export_job',
            entitaId: e.id,
            sedeId: e.sedeId,
            dopo: { tipo: e.tipo, stato: 'completato', fileId, impronta: prodotto.impronta },
          });
          if (prodotto.dopo) await prodotto.dopo(tx, pdf);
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
