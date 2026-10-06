/**
 * F-167: dopo la stampa, il PDF di un modello compilato si salva nell'archivio documenti: nuovo
 * documento nella categoria scelta oppure nuova versione del documento indicato (in bozza se la
 * categoria richiede l'approvazione, F-058). Il file dell'archivio è distinto da quello
 * dell'esportazione, che scade.
 */
import { createHash, randomUUID } from 'node:crypto';
import {
  aggiungiVersione,
  audit,
  collegaDocumentoCompilazione,
  creaDocumento,
  inserisciFileGenerato,
  leggiCategoria,
  leggiCompilazione,
  leggiDocumento,
  modificaDocumento,
  versioniDocumento,
  type Tx,
} from '@haccp/db';
import { contestoSistema } from './coda.js';
import { nomeSicuro } from './export-pacchetto.js';
import type { ArchivioWorker } from './storage.js';

export type EsitoArchivio =
  | { esito: 'archiviato'; documentoId: string; versione: number; stato: string }
  | { esito: 'saltato'; motivo: string };

export async function archiviaCompilazione(
  tx: Tx,
  o: { compilazioneId: string; pdf: Buffer; archivio: ArchivioWorker },
): Promise<EsitoArchivio> {
  const c = await leggiCompilazione(tx, o.compilazioneId);
  if (!c?.archivia || !c.categoriaId) return { esito: 'saltato', motivo: 'non richiesto' };
  const categoria = await leggiCategoria(tx, c.categoriaId);
  if (!categoria) return { esito: 'saltato', motivo: 'categoria assente' };
  const esistente = c.documentoId ? await leggiDocumento(tx, c.documentoId) : null;
  if (c.documentoId && esistente?.stato !== 'attivo')
    return { esito: 'saltato', motivo: 'documento non attivo' };
  const conApprovazione = categoria.richiedeApprovazione;
  if (
    esistente &&
    conApprovazione &&
    (await versioniDocumento(tx, esistente.id)).some((v) => v.stato === 'bozza')
  )
    return { esito: 'saltato', motivo: 'versione già in approvazione' };

  const fileId = randomUUID();
  const chiave = `t/${c.tenantId}/${fileId}`;
  await o.archivio.scrivi(chiave, o.pdf, 'application/pdf');
  await inserisciFileGenerato(tx, {
    id: fileId,
    tenantId: c.tenantId,
    sedeId: c.sedeId,
    funzionalita: 'documenti',
    chiaveStorage: chiave,
    nomeOriginale: `${nomeSicuro(c.titolo)}.pdf`,
    mime: 'application/pdf',
    dimensione: o.pdf.length,
    sha256: createHash('sha256').update(o.pdf).digest('hex'),
    caricatoDa: c.compilatoDa,
  });
  const documento =
    esistente ??
    (await creaDocumento(tx, {
      tenantId: c.tenantId,
      sedeId: c.sedeId,
      categoriaId: categoria.id,
      titolo: c.titolo,
      descrizione: null,
      creatoDa: c.compilatoDa,
    }));
  if (!esistente) await collegaDocumentoCompilazione(tx, c.id, documento.id);
  const versione = await aggiungiVersione(tx, {
    tenantId: c.tenantId,
    sedeId: c.sedeId,
    documentoId: documento.id,
    fileId,
    note: 'Generato dalla compilazione del modello',
    caricataDa: c.compilatoDa,
    stato: conApprovazione ? 'bozza' : 'approvata',
  });
  if (!conApprovazione)
    await modificaDocumento(tx, documento.id, { versioneCorrenteId: versione.id });
  await audit(tx, contestoSistema(c.tenantId), {
    azione: 'crea',
    entitaTipo: 'documento_versione',
    entitaId: versione.id,
    sedeId: c.sedeId,
    dopo: {
      documentoId: documento.id,
      numero: versione.numero,
      fileId,
      stato: versione.stato,
      compilazioneId: c.id,
    },
  });
  return {
    esito: 'archiviato',
    documentoId: documento.id,
    versione: versione.numero,
    stato: versione.stato,
  };
}
