/**
 * F-210: PDF del manuale di autocontrollo. I testi dei capitoli sono quelli copiati alla
 * richiesta; i dati del sistema si leggono ora (filtrati sulla sede). Dopo la stampa il PDF
 * diventa una nuova versione del manuale HACCP della sede (F-174): in bozza se la categoria
 * richiede l'approvazione (F-058), così quella in vigore resta una sola finché la nuova non è
 * firmata. Se nel frattempo il documento è stato archiviato o c'è già una versione in attesa, il
 * PDF resta solo tra le esportazioni (nessuna seconda bozza).
 */
import { createHash, randomUUID } from 'node:crypto';
import {
  aggiungiVersione,
  audit,
  datiManualeAutocontrollo,
  inserisciFileGenerato,
  leggiCategoria,
  leggiDocumento,
  modificaDocumento,
  versioniDocumento,
  type Tx,
} from '@haccp/db';
import type { DatiManualeAutocontrolloPdf } from '@haccp/pdf-templates';
import {
  componiCapitoli,
  dataLocale,
  ETICHETTE_TIPOLOGIA_MANUALE,
  FONTE_MODELLO_MANUALE,
  PARTI_MANUALE,
  TITOLO_MANUALE_AUTOCONTROLLO,
  VERSIONE_MODELLO_MANUALE,
  type ParametriManualeAutocontrollo,
} from '@haccp/shared';
import { contestoSistema } from './coda.js';
import type { ArchivioWorker } from './storage.js';

export async function datiManuale(
  tx: Tx,
  o: { tenantId: string; sedeId: string; p: ParametriManualeAutocontrollo; adesso: Date },
): Promise<DatiManualeAutocontrolloPdf> {
  const dati = await datiManualeAutocontrollo(tx, o.tenantId, o.sedeId, dataLocale(o.adesso));
  return {
    titolo: TITOLO_MANUALE_AUTOCONTROLLO,
    tipologia: ETICHETTE_TIPOLOGIA_MANUALE[o.p.tipologia],
    parti: PARTI_MANUALE,
    capitoli: componiCapitoli(o.p.tipologia, o.p.capitoli, dati),
    dati,
    fonte: FONTE_MODELLO_MANUALE,
    versioneModello: VERSIONE_MODELLO_MANUALE,
  };
}

export type EsitoManuale =
  | { esito: 'archiviato'; documentoId: string; versione: number; stato: string }
  | { esito: 'saltato'; motivo: string };

export async function archiviaManuale(
  tx: Tx,
  o: {
    tenantId: string;
    sedeId: string;
    documentoId: string;
    richiestoDa: string;
    exportId: string;
    pdf: Buffer;
    archivio: ArchivioWorker;
    adesso: Date;
  },
): Promise<EsitoManuale> {
  const d = await leggiDocumento(tx, o.documentoId);
  if (d?.stato !== 'attivo' || d.sedeId !== o.sedeId)
    return { esito: 'saltato', motivo: 'documento non attivo' };
  const categoria = await leggiCategoria(tx, d.categoriaId);
  const conApprovazione = categoria?.richiedeApprovazione ?? false;
  if (conApprovazione && (await versioniDocumento(tx, d.id)).some((v) => v.stato === 'bozza'))
    return { esito: 'saltato', motivo: 'versione già in approvazione' };

  const fileId = randomUUID();
  const chiave = `t/${o.tenantId}/${fileId}`;
  await o.archivio.scrivi(chiave, o.pdf, 'application/pdf');
  await inserisciFileGenerato(tx, {
    id: fileId,
    tenantId: o.tenantId,
    sedeId: o.sedeId,
    funzionalita: 'documenti',
    chiaveStorage: chiave,
    nomeOriginale: `manuale-di-autocontrollo-${dataLocale(o.adesso)}.pdf`,
    mime: 'application/pdf',
    dimensione: o.pdf.length,
    sha256: createHash('sha256').update(o.pdf).digest('hex'),
    caricatoDa: o.richiestoDa,
  });
  const versione = await aggiungiVersione(tx, {
    tenantId: o.tenantId,
    sedeId: o.sedeId,
    documentoId: d.id,
    fileId,
    note: 'Generato dal manuale di autocontrollo',
    caricataDa: o.richiestoDa,
    stato: conApprovazione ? 'bozza' : 'approvata',
  });
  if (!conApprovazione) await modificaDocumento(tx, d.id, { versioneCorrenteId: versione.id });
  await audit(tx, contestoSistema(o.tenantId), {
    azione: 'crea',
    entitaTipo: 'documento_versione',
    entitaId: versione.id,
    sedeId: o.sedeId,
    prima: { versioneCorrenteId: d.versioneCorrenteId },
    dopo: {
      documentoId: d.id,
      numero: versione.numero,
      fileId,
      stato: versione.stato,
      manualeAutocontrollo: true,
      exportId: o.exportId,
    },
  });
  return {
    esito: 'archiviato',
    documentoId: d.id,
    versione: versione.numero,
    stato: versione.stato,
  };
}
