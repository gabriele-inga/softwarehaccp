/**
 * F-080: export completo dei dati dell'azienda (ZIP): ogni tabella dell'azienda in JSON e CSV
 * (senza colonne con segreti), i file caricati, i PDF dei piani in vigore e `manifest.json` con
 * gli SHA-256. Letto nel contesto di sistema del tenant: la RLS esclude gli altri tenant.
 */
import { createHash } from 'node:crypto';
import {
  elencoPiani,
  fileDaEsportare,
  righeTabella,
  tabelleDelTenant,
  versioniPiano,
  type Tx,
} from '@haccp/db';
import { pdfPiano, type DocumentoPdf, type Intestazione } from '@haccp/pdf-templates';
import { zipSync } from 'fflate';
import type { Genera } from './export.js';
import { nomeSicuro } from './export-pacchetto.js';
import { datiPiano } from './export-piano.js';
import type { ArchivioWorker } from './storage.js';

/** BOM UTF-8: i fogli di calcolo riconoscono la codifica degli accenti. */
const BOM = String.fromCharCode(0xfeff);
const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Valore di una cella CSV (separatore `;`, come si aspetta un foglio di calcolo italiano). */
function cella(v: unknown): string {
  const t =
    v === null || v === undefined
      ? ''
      : v instanceof Date
        ? v.toISOString()
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v as string | number | boolean);
  return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

export function csv(colonne: readonly string[], righe: readonly Record<string, unknown>[]): string {
  return [colonne.join(';'), ...righe.map((r) => colonne.map((c) => cella(r[c])).join(';'))]
    .join('\r\n')
    .concat('\r\n');
}

export async function exportCompleto(
  tx: Tx,
  o: { intestazione: Omit<Intestazione, 'titolo'>; adesso: Date; archivio: ArchivioWorker },
): Promise<Genera> {
  const dati: Record<string, Uint8Array> = {};
  const tabelle: { nome: string; righe: number }[] = [];
  for (const t of await tabelleDelTenant(tx)) {
    const righe = await righeTabella(tx, t);
    dati[`dati/json/${t.nome}.json`] = Buffer.from(JSON.stringify(righe, null, 2), 'utf8');
    dati[`dati/csv/${t.nome}.csv`] = Buffer.from(BOM + csv(t.colonne, righe), 'utf8');
    tabelle.push({ nome: t.nome, righe: righe.length });
  }
  // File caricati (non le esportazioni stesse).
  for (const f of await fileDaEsportare(tx)) {
    const b = await o.archivio.leggi(f.chiaveStorage);
    if (b) dati[`file/${f.id}-${nomeSicuro(f.nomeOriginale)}`] = b;
  }
  const pdf: { percorso: string; documento: DocumentoPdf }[] = [];
  for (const p of await elencoPiani(tx)) {
    const v = (await versioniPiano(tx, p.id)).find((x) => x.stato === 'approvata');
    if (!v) continue;
    pdf.push({
      percorso: `pdf/${nomeSicuro(p.titolo)}-${p.id.slice(0, 8)}-versione-${String(v.numero)}.pdf`,
      documento: pdfPiano(o.intestazione, await datiPiano(tx, v.id, o.archivio), o.adesso),
    });
  }
  return async (stampa) => {
    const tutti: Record<string, Uint8Array> = { ...dati };
    for (const p of pdf) tutti[p.percorso] = await stampa(p.documento);
    const manifest = {
      azienda: o.intestazione.azienda,
      generatoIl: o.adesso.toISOString(),
      tabelle,
      file: Object.entries(tutti)
        .map(([percorso, b]) => ({ percorso, byte: b.length, sha256: sha256(b) }))
        .sort((a, b) => a.percorso.localeCompare(b.percorso)),
    };
    const json = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
    return {
      contenuto: Buffer.from(zipSync({ ...tutti, 'manifest.json': json }, { level: 6 })),
      mime: 'application/zip',
      estensione: 'zip',
      impronta: sha256(json),
    };
  };
}
