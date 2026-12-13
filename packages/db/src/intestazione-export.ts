/**
 * Dati dell'intestazione dei PDF (F-076, F-171): ragione sociale, sede, logo aziendale (solo il
 * riferimento allo storage, i byte li legge chi stampa) e riferimenti dell'impresa e della sede.
 * Una sola lettura per il worker (PDF) e per l'api (anteprima del manuale, F-210); la riga dei
 * riferimenti si compone con `intestazioneExport` di `@haccp/shared`. Nessun dato personale del
 * titolare.
 */
import { leggiAzienda } from './azienda.js';
import type { Tx } from './client.js';
import { leggiDatiLegali, leggiSciaSede } from './dati-legali.js';
import { leggiFile } from './file.js';
import { leggiSede } from './sedi.js';

export interface DatiIntestazioneExport {
  azienda: string;
  sede: string | null;
  /** Logo caricato e di un tipo immagine stampabile, se c'è. */
  logo: { chiaveStorage: string; mime: string } | null;
  riferimenti: {
    piva: string | null;
    numeroRea: string | null;
    cameraCommercio: string | null;
    numeroProtocollo: string | null;
    dataPresentazione: string | null;
    riconoscimentoNumero: string | null;
  };
}

const MIME_LOGO = /^image\/(png|jpeg|webp)$/;

export async function datiIntestazioneExport(
  tx: Tx,
  tenantId: string,
  sedeId: string | null,
): Promise<DatiIntestazioneExport> {
  const azienda = await leggiAzienda(tx, tenantId);
  const sede = sedeId ? await leggiSede(tx, sedeId) : null;
  const f = azienda?.logoFileId ? await leggiFile(tx, azienda.logoFileId) : null;
  const legali = await leggiDatiLegali(tx);
  const scia = sedeId ? await leggiSciaSede(tx, sedeId) : null;
  return {
    azienda: azienda?.ragioneSociale ?? '',
    sede: sede?.nome ?? null,
    logo:
      f?.stato === 'caricato' && MIME_LOGO.test(f.mime)
        ? { chiaveStorage: f.chiaveStorage, mime: f.mime }
        : null,
    riferimenti: {
      piva: azienda?.piva ?? null,
      numeroRea: legali?.numeroRea ?? null,
      cameraCommercio: legali?.cameraCommercio ?? null,
      numeroProtocollo: scia?.numeroProtocollo ?? null,
      dataPresentazione: scia?.dataPresentazione ?? null,
      riconoscimentoNumero: scia?.riconoscimentoNumero ?? null,
    },
  };
}
