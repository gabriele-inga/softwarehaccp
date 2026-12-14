/**
 * F-226: planimetrie dei locali della sede per i PDF (manuale HACCP compilato e pacchetto
 * ispezione): disegno con i nomi attuali di attrezzature e punti e immagine come data URL.
 */
import {
  elencoAttrezzature,
  elencoPlanimetrie,
  elencoPunti,
  leggiCompilazione,
  leggiFile,
  leggiManualeSede,
  type Tx,
} from '@haccp/db';
import type { PlanimetriaPdf } from '@haccp/pdf-templates';
import {
  COLORI_FLUSSO,
  MODELLO_MANUALE_HACCP,
  planimetriaPubblica,
  type ElementoPlanimetria,
} from '@haccp/shared';
import type { ArchivioWorker } from './storage.js';

/** Immagine più grande di così non si incorpora nel PDF (parametro tecnico, non HACCP). */
export const IMMAGINE_PLANIMETRIA_MAX_BYTE = 8 * 1024 * 1024;

export async function datiPlanimetrie(
  tx: Tx,
  sedeId: string,
  archivio: ArchivioWorker,
): Promise<PlanimetriaPdf[]> {
  const righe = await elencoPlanimetrie(tx, sedeId);
  if (righe.length === 0) return [];
  const elementi = new Map<string, ElementoPlanimetria>();
  for (const a of await elencoAttrezzature(tx, sedeId))
    elementi.set(a.id, { tipo: 'attrezzatura', nome: a.nome, attivo: a.attiva });
  for (const p of await elencoPunti(tx, sedeId))
    elementi.set(p.id, { tipo: 'punto', nome: p.nome, attivo: p.attivo });
  const risultato: PlanimetriaPdf[] = [];
  for (const r of righe) {
    const p = planimetriaPubblica(r, elementi);
    let immagine: string | null = null;
    const f = p.fileId ? await leggiFile(tx, p.fileId) : null;
    if (
      f?.stato === 'caricato' &&
      f.statoScansione !== 'infetto' &&
      /^image\/(png|jpeg|webp)$/.test(f.mime)
    ) {
      const b = await archivio.leggi(f.chiaveStorage);
      if (b && b.length <= IMMAGINE_PLANIMETRIA_MAX_BYTE)
        immagine = `data:${f.mime};base64,${b.toString('base64')}`;
    }
    risultato.push({
      locale: p.locale,
      immagine,
      proporzione: p.proporzione,
      marcatori: p.marcatori.map((m) => ({
        tipo: m.tipo,
        etichetta: m.etichetta,
        x: m.x,
        y: m.y,
        inattivo: m.inattivo,
      })),
      flussi: p.flussi.map((x) => ({
        tipo: x.tipo,
        colore: COLORI_FLUSSO[x.tipo],
        etichetta: x.etichetta,
        punti: x.punti,
      })),
      note: p.note,
    });
  }
  return risultato;
}

/**
 * Planimetrie da allegare al PDF di una compilazione se è il manuale HACCP della sede: compilata
 * dal modello "Manuale HACCP" o salvata come versione del documento del manuale (F-174).
 */
export async function planimetrieDelManuale(
  tx: Tx,
  compilazioneId: string,
  archivio: ArchivioWorker,
): Promise<PlanimetriaPdf[] | undefined> {
  const c = await leggiCompilazione(tx, compilazioneId);
  if (!c?.sedeId) return undefined;
  const manuale = await leggiManualeSede(tx, c.sedeId);
  const eManuale =
    c.modelloId === MODELLO_MANUALE_HACCP ||
    (c.documentoId !== null && manuale?.documentoId === c.documentoId);
  if (!eManuale) return undefined;
  const p = await datiPlanimetrie(tx, c.sedeId, archivio);
  return p.length ? p : undefined;
}
