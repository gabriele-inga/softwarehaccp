/**
 * F-078: dati del PDF di una versione del piano. Una versione approvata (o superata) usa lo
 * snapshot congelato all'approvazione: il PDF è riproducibile; le altre leggono il contenuto
 * attuale.
 */
import {
  leggiFile,
  leggiPiano,
  leggiVersionePiano,
  nomiUtenti,
  snapshotVersione,
  versioniPiano,
  type Tx,
} from '@haccp/db';
import type { DatiPiano, StatoVersionePiano } from '@haccp/pdf-templates';
import { schemaSnapshotPiano } from '@haccp/shared';
import type { ArchivioWorker } from './storage.js';

const DIAGRAMMA_MAX_BYTE = 5 * 1024 * 1024;

export async function datiPiano(
  tx: Tx,
  versioneId: string,
  archivio: ArchivioWorker,
): Promise<DatiPiano> {
  const v = await leggiVersionePiano(tx, versioneId);
  const p = v ? await leggiPiano(tx, v.pianoId) : null;
  if (!v || !p) throw new Error('versione del piano non trovata');
  const stato = v.stato as StatoVersionePiano;
  const congelato = (stato === 'approvata' || stato === 'superata') && v.snapshot !== null;
  const snapshot = congelato
    ? schemaSnapshotPiano.parse(v.snapshot)
    : await snapshotVersione(tx, v.id);
  if (!snapshot) throw new Error('versione del piano non trovata');
  const versioni = await versioniPiano(tx, p.id);
  const nomi = await nomiUtenti(
    tx,
    versioni.flatMap((x) => (x.approvataDa ? [x.approvataDa] : [])),
  );
  let diagramma: string | null = null;
  if (snapshot.diagrammaFileId) {
    const f = await leggiFile(tx, snapshot.diagrammaFileId);
    if (f?.stato === 'caricato' && /^image\/(png|jpeg|webp)$/.test(f.mime)) {
      const b = await archivio.leggi(f.chiaveStorage);
      if (b && b.length <= DIAGRAMMA_MAX_BYTE)
        diagramma = `data:${f.mime};base64,${b.toString('base64')}`;
    }
  }
  return {
    stato,
    snapshot,
    approvazione:
      congelato && v.approvataIl && v.hashSnapshot
        ? {
            da: (v.approvataDa ? nomi.get(v.approvataDa) : null) ?? '',
            il: v.approvataIl.toISOString(),
            hashSnapshot: v.hashSnapshot,
          }
        : null,
    diagramma,
    storico: [...versioni]
      .sort((a, b) => a.numero - b.numero)
      .map((x) => ({
        numero: x.numero,
        stato: x.stato as StatoVersionePiano,
        approvataIl: x.approvataIl?.toISOString() ?? null,
        approvataDa: x.approvataDa ? (nomi.get(x.approvataDa) ?? null) : null,
        note: x.noteRevisione,
      })),
  };
}
