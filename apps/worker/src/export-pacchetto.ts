/**
 * F-079: pacchetto per l'ispezione (ZIP) di una sede in un periodo: piano HACCP in vigore
 * (aziendale e della sede), registri e non conformità del periodo, elenco dei documenti validi
 * con i loro file, i DDT del periodo (F-140), il manuale HACCP della sede in `manuale-haccp/`
 * (F-174), le planimetrie dei locali in `planimetrie.pdf` (F-226), il sistema di autocontrollo (F-252: procedure in vigore, strumenti e verifiche, piano
 * di campionamento ed esiti con i referti, riesami firmati) e `manifest.json` con dimensione e
 * SHA-256 di ogni file.
 */
import { createHash } from 'node:crypto';
import {
  elencoCategorie,
  elencoDdt,
  elencoDocumenti,
  elencoPiani,
  leggiFile,
  leggiManualeSede,
  leggiVersioneDocumento,
  versioniPiano,
  type Tx,
} from '@haccp/db';
import {
  pdfAnalisiIspezione,
  pdfElencoDocumenti,
  pdfNc,
  pdfPiano,
  pdfPlanimetrie,
  pdfProcedura,
  pdfRegistri,
  pdfRiesami,
  pdfStrumentiIspezione,
  type DatiElencoDocumenti,
  type DocumentoPdf,
  type Intestazione,
} from '@haccp/pdf-templates';
import { dataLocale } from '@haccp/shared';
import { zipSync } from 'fflate';
import { datiAutocontrolloIspezione } from './export-autocontrollo-ispezione.js';
import type { Genera } from './export.js';
import { datiNc } from './export-nc.js';
import { datiPiano } from './export-piano.js';
import { datiPlanimetrie } from './export-planimetrie.js';
import { datiRegistri } from './export-registri.js';
import type { ArchivioWorker } from './storage.js';
import { fileAllegabile } from './file-allegabili.js';

/** Nome di file sicuro dentro lo ZIP. */
export function nomeSicuro(nome: string): string {
  const pulito = [...nome.normalize('NFKD')]
    .filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) < 127)
    .join('')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[-.]+/, '')
    .slice(0, 80);
  return pulito || 'file';
}

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

export async function pacchettoIspezione(
  tx: Tx,
  o: {
    sedeId: string;
    dal: string;
    al: string;
    intestazione: Omit<Intestazione, 'titolo'>;
    adesso: Date;
    archivio: ArchivioWorker;
  },
): Promise<Genera> {
  const pdf: { percorso: string; documento: DocumentoPdf }[] = [];
  // Piani in vigore (ultima versione approvata) aziendali o della sede.
  for (const p of await elencoPiani(tx)) {
    if (p.sedeId !== null && p.sedeId !== o.sedeId) continue;
    const v = (await versioniPiano(tx, p.id)).find((x) => x.stato === 'approvata');
    if (!v) continue;
    pdf.push({
      percorso: `piano/${nomeSicuro(p.titolo)}-versione-${String(v.numero)}.pdf`,
      documento: pdfPiano(o.intestazione, await datiPiano(tx, v.id, o.archivio), o.adesso),
    });
  }
  pdf.push({
    percorso: 'registri.pdf',
    documento: pdfRegistri(o.intestazione, await datiRegistri(tx, o.sedeId, o.dal, o.al), o.adesso),
  });
  pdf.push({
    percorso: 'non-conformita.pdf',
    documento: pdfNc(o.intestazione, await datiNc(tx, o.sedeId, o.dal, o.al), o.adesso),
  });
  // F-226: planimetrie dei locali con attrezzature, punti e flussi (solo se ce ne sono).
  const planimetrie = await datiPlanimetrie(tx, o.sedeId, o.archivio);
  if (planimetrie.length)
    pdf.push({
      percorso: 'planimetrie.pdf',
      documento: pdfPlanimetrie(o.intestazione, planimetrie, o.adesso),
    });

  // F-252: sistema di autocontrollo (procedure, strumenti, analisi, riesami) con i file.
  const allegati: { percorso: string; contenuto: Uint8Array }[] = [];
  const autocontrollo = await datiAutocontrolloIspezione(tx, o);
  for (const [i, p] of autocontrollo.procedure.entries())
    pdf.push({
      percorso: `procedure/${String(i + 1).padStart(2, '0')}-${nomeSicuro(p.titolo)}-versione-${String(p.versione)}.pdf`,
      documento: pdfProcedura(o.intestazione, p, o.adesso),
    });
  pdf.push({
    percorso: 'strumenti/strumenti-e-verifiche.pdf',
    documento: pdfStrumentiIspezione(o.intestazione, autocontrollo.strumenti, o.adesso),
  });
  pdf.push({
    percorso: 'analisi/campionamento-ed-esiti.pdf',
    documento: pdfAnalisiIspezione(o.intestazione, autocontrollo.analisi, o.adesso),
  });
  pdf.push({
    percorso: 'piano/riesami.pdf',
    documento: pdfRiesami(o.intestazione, autocontrollo.riesami, o.adesso),
  });
  for (const a of autocontrollo.allegati) {
    const contenuto = await o.archivio.leggi(a.chiaveStorage);
    if (!contenuto) continue;
    // Un numero progressivo per cartella evita nomi uguali (stesso giorno, stesso file).
    const n = allegati.filter((x) => x.percorso.startsWith(`${a.cartella}/`)).length + 1;
    allegati.push({
      percorso: `${a.cartella}/${String(n).padStart(3, '0')}-${nomeSicuro(a.prefisso)}-${nomeSicuro(a.nome)}`,
      contenuto,
    });
  }

  // Documenti validi oggi (senza scadenza o non scaduti) con il file della versione corrente.
  const oggi = dataLocale(o.adesso);
  const categorie = new Map((await elencoCategorie(tx)).map((c) => [c.id, c.nome]));
  const elenco: DatiElencoDocumenti['documenti'] = [];
  let numeroDocumento = 0;
  // F-174: il manuale HACCP della sede (versione in vigore) in evidenza, in una cartella sua.
  const manuale = await leggiManualeSede(tx, o.sedeId);
  let percorsoManuale: string | null = null;
  for (const d of await elencoDocumenti(tx, { sede: o.sedeId })) {
    if (d.scadenza !== null && d.scadenza < oggi) continue;
    const v = d.versioneCorrenteId ? await leggiVersioneDocumento(tx, d.versioneCorrenteId) : null;
    const eManuale = manuale?.documentoId === d.id;
    let percorso: string | null = null;
    if (v) {
      const f = await leggiFile(tx, v.fileId);
      const contenuto = fileAllegabile(f) ? await o.archivio.leggi(f.chiaveStorage) : null;
      if (contenuto) {
        percorso = eManuale
          ? `manuale-haccp/versione-${String(v.numero)}-${nomeSicuro(v.nomeFile)}`
          : `documenti/${String(++numeroDocumento).padStart(3, '0')}-${nomeSicuro(v.nomeFile)}`;
        allegati.push({ percorso, contenuto });
        if (eManuale) percorsoManuale = percorso;
      }
    }
    elenco.push({
      titolo: d.titolo,
      categoria: categorie.get(d.categoriaId) ?? '',
      aziendale: d.sedeId === null,
      scadenza: d.scadenza,
      versione: v?.numero ?? null,
      file: percorso,
    });
  }
  // F-140: DDT del periodo con le pagine fotografate.
  for (const d of await elencoDdt(tx, o.sedeId, { dal: o.dal, al: o.al })) {
    for (const [i, id] of d.ddt.pagine.entries()) {
      const f = await leggiFile(tx, id);
      const contenuto = fileAllegabile(f) ? await o.archivio.leggi(f.chiaveStorage) : null;
      if (!f || !contenuto) continue;
      const estensione = f.nomeOriginale.includes('.') ? f.nomeOriginale.split('.').pop() : 'bin';
      allegati.push({
        percorso: `ddt/${d.ddt.data}-${nomeSicuro(d.ddt.numero)}-pagina-${String(i + 1)}.${nomeSicuro(estensione ?? 'bin')}`,
        contenuto,
      });
    }
  }
  pdf.push({
    percorso: 'documenti/elenco-documenti.pdf',
    documento: pdfElencoDocumenti(o.intestazione, { alGiorno: oggi, documenti: elenco }, o.adesso),
  });

  return async (stampa) => {
    const file: Record<string, Uint8Array> = {};
    for (const p of pdf) file[p.percorso] = await stampa(p.documento);
    for (const a of allegati) file[a.percorso] = a.contenuto;
    const manifest = {
      azienda: o.intestazione.azienda,
      sede: o.intestazione.sede ?? null,
      dal: o.dal,
      al: o.al,
      generatoIl: o.adesso.toISOString(),
      manualeHaccp: percorsoManuale,
      file: Object.entries(file)
        .map(([percorso, b]) => ({ percorso, byte: b.length, sha256: sha256(b) }))
        .sort((a, b) => a.percorso.localeCompare(b.percorso)),
    };
    const json = Buffer.from(JSON.stringify(manifest, null, 2), 'utf8');
    const zip = zipSync({ ...file, 'manifest.json': json }, { level: 6 });
    return {
      contenuto: Buffer.from(zip),
      mime: 'application/zip',
      estensione: 'zip',
      impronta: sha256(json),
    };
  };
}
