/**
 * F-078: dati del PDF di una versione del piano. Una versione approvata (o superata) usa lo
 * snapshot congelato all'approvazione: il PDF è riproducibile; le altre leggono il contenuto
 * attuale.
 */
import {
  fontiProdottiManuale,
  conteggiCultura,
  leggiFile,
  leggiMatrice,
  leggiPiano,
  leggiVersionePiano,
  nomiUtenti,
  snapshotVersione,
  versioniPiano,
  type Tx,
} from '@haccp/db';
import type { DatiPiano, DiagrammaFasiPdf, StatoVersionePiano } from '@haccp/pdf-templates';
import {
  CHIAVE_SEZIONE_CULTURA,
  dataLocale,
  disponiDiagramma,
  NODO,
  prodottiDelManuale,
  puntiFreccia,
  riepilogoCultura,
  schemaMatriceRischio,
  schemaSnapshotPiano,
  type SnapshotPiano,
} from '@haccp/shared';
import type { ArchivioWorker } from './storage.js';
import { fileAllegabile } from './file-allegabili.js';

const DIAGRAMMA_MAX_BYTE = 5 * 1024 * 1024;

/**
 * F-096: diagramma delle fasi dello snapshot (le relazioni sono per nome della fase); CCP e CP
 * evidenziati.
 */
export function diagrammaDaSnapshot(s: SnapshotPiano): DiagrammaFasiPdf | null {
  if (s.fasi.length === 0) return null;
  const id = (nome: string) => String(s.fasi.findIndex((f) => f.nome === nome));
  const d = disponiDiagramma(
    s.fasi.map((f, i) => ({
      id: String(i),
      precedenti: f.precedenti.map(id).filter((x) => x !== '-1'),
      posizione: f.posizione ?? null,
    })),
  );
  const posizione = new Map(d.nodi.map((n) => [n.id, n]));
  const tipo = (nome: string) => {
    const tipi = s.puntiCritici.filter((c) => c.fase === nome).map((c) => c.tipo.toUpperCase());
    return tipi.includes('CCP') ? 'CCP' : tipi.includes('CP') ? 'CP' : null;
  };
  return {
    larghezza: d.larghezza,
    altezza: d.altezza,
    nodo: NODO,
    nodi: d.nodi.map((n) => {
      const f = s.fasi[Number(n.id)];
      const nome = f?.nome ?? '';
      return {
        x: n.x,
        y: n.y,
        etichetta: f?.codice ? `${f.codice} · ${nome}` : nome,
        tipo: tipo(nome),
      };
    }),
    archi: d.archi.flatMap((a) => {
      const da = posizione.get(a.da);
      const verso = posizione.get(a.a);
      return da && verso ? [puntiFreccia(da, verso)] : [];
    }),
  };
}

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
  // F-330: le versioni non congelate leggono anche le schede dei prodotti attuali, come
  // `snapshotPiano` dell'api; quelle congelate usano quelle salvate (assenti prima di F-330).
  const attuale = congelato ? null : await snapshotVersione(tx, v.id);
  const snapshot: SnapshotPiano | null = congelato
    ? schemaSnapshotPiano.parse(v.snapshot)
    : attuale && { ...attuale, prodotti: prodottiDelManuale(await fontiProdottiManuale(tx)) };
  if (!snapshot) throw new Error('versione del piano non trovata');
  const versioni = await versioniPiano(tx, p.id);
  const nomi = await nomiUtenti(
    tx,
    versioni.flatMap((x) => (x.approvataDa ? [x.approvataDa] : [])),
  );
  let diagramma: string | null = null;
  if (snapshot.diagrammaFileId) {
    const f = await leggiFile(tx, snapshot.diagrammaFileId);
    if (fileAllegabile(f) && /^image\/(png|jpeg|webp)$/.test(f.mime)) {
      const b = await archivio.leggi(f.chiaveStorage);
      if (b && b.length <= DIAGRAMMA_MAX_BYTE)
        diagramma = `data:${f.mime};base64,${b.toString('base64')}`;
    }
  }
  // F-233: evidenze registrate nel programma alla data del documento, accanto alla sezione
  // della cultura della sicurezza (non fanno parte della versione approvata).
  const oggi = dataLocale(new Date());
  const cultura = snapshot.sezioni.some((x) => x.chiave === CHIAVE_SEZIONE_CULTURA)
    ? {
        alIl: oggi,
        punti: riepilogoCultura(
          await conteggiCultura(tx, {
            sedeIds: p.sedeId ? [p.sedeId] : null,
            pianoIds: [p.id],
            oggi,
          }),
        ),
      }
    : null;
  // F-403 (B-21): la matrice del rischio, per scrivere la valutazione dei pericoli in chiaro.
  const m = await leggiMatrice(tx);
  const matrice = m
    ? (schemaMatriceRischio.safeParse({
        nome: m.nome,
        assi: m.assi,
        operazione: m.operazione,
        soglie: m.soglie,
      }).data ?? null)
    : null;
  return {
    stato,
    snapshot,
    cultura,
    matrice,
    approvazione:
      congelato && v.approvataIl && v.hashSnapshot
        ? {
            da: (v.approvataDa ? nomi.get(v.approvataDa) : null) ?? '',
            il: v.approvataIl.toISOString(),
            hashSnapshot: v.hashSnapshot,
          }
        : null,
    diagramma,
    diagrammaFasi: diagrammaDaSnapshot(snapshot),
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
