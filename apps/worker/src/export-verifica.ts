/** F-098: dati del report PDF di un audit interno (esiti per voce e NC aperte). */
import { leggiNc, leggiVerificaInterna, nomiUtenti, type Tx } from '@haccp/db';
import type { DatiVerificaPdf } from '@haccp/pdf-templates';
import { schemaEsitoVoce, schemaVoceChecklistSalvata } from '@haccp/shared';
import { z } from 'zod';

const ESITI: Record<string, string> = {
  conforme: 'conforme',
  non_conforme: 'non conforme',
  non_applicabile: 'non applicabile',
};
const STATI: Record<string, string> = {
  pianificata: 'pianificato',
  completata: 'completato',
  annullata: 'annullato',
};

export async function datiVerifica(
  tx: Tx,
  sedeId: string,
  verificaId: string,
): Promise<DatiVerificaPdf> {
  const v = await leggiVerificaInterna(tx, verificaId);
  if (v?.sedeId !== sedeId) throw new Error('audit interno non trovato');
  const voci = z.array(schemaVoceChecklistSalvata).parse(v.voci);
  const esiti = z.record(z.string(), schemaEsitoVoce).parse(v.esiti);
  const nomi = await nomiUtenti(tx, v.completataDa ? [v.completataDa] : []);
  const righe: DatiVerificaPdf['voci'] = [];
  for (const voce of voci) {
    const e = esiti[voce.id];
    const nc = e?.ncId ? await leggiNc(tx, e.ncId) : null;
    righe.push({
      sezione: voce.sezione,
      testo: voce.testo,
      esito: e ? (ESITI[e.esito] ?? e.esito) : null,
      note: e?.note ?? null,
      nc: nc?.codice ?? null,
    });
  }
  return {
    titolo: v.titolo,
    pianificataIl: v.pianificataIl,
    eseguitaIl: v.eseguitaIl?.toISOString() ?? null,
    stato: STATI[v.stato] ?? v.stato,
    auditore: v.auditore,
    completataDa: v.completataDa ? (nomi.get(v.completataDa) ?? null) : null,
    note: v.note,
    voci: righe,
  };
}
