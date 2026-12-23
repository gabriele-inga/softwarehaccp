/** F-436: dati del PDF di un verbale di visita (rilievi con le NC aperte, azioni concordate). */
import { leggiNc, leggiSede, leggiVerbaleVisita, nomiUtenti, type Tx } from '@haccp/db';
import type { DatiVerbalePdf } from '@haccp/pdf-templates';
import { schemaAzioneVerbale, schemaRilievo } from '@haccp/shared';
import { z } from 'zod';

const STATI: Record<string, string> = { bozza: 'bozza', chiuso: 'chiuso' };

export async function datiVerbale(
  tx: Tx,
  sedeId: string,
  verbaleId: string,
): Promise<DatiVerbalePdf> {
  const v = await leggiVerbaleVisita(tx, verbaleId);
  if (v?.sedeId !== sedeId) throw new Error('verbale di visita non trovato');
  const rilievi = z.array(schemaRilievo).parse(v.rilievi);
  const azioni = z.array(schemaAzioneVerbale).parse(v.azioni);
  const nomi = await nomiUtenti(tx, v.chiusoDa ? [v.redattoDa, v.chiusoDa] : [v.redattoDa]);
  const numero = new Map(rilievi.map((r, i) => [r.id, i + 1]));
  const righe: DatiVerbalePdf['rilievi'] = [];
  for (const [i, r] of rilievi.entries()) {
    const nc = r.ncId ? await leggiNc(tx, r.ncId) : null;
    righe.push({ numero: i + 1, testo: r.testo, nc: nc?.codice ?? null });
  }
  return {
    sede: (await leggiSede(tx, sedeId))?.nome ?? '',
    dataVisita: v.dataVisita,
    stato: STATI[v.stato] ?? v.stato,
    redattoDa: nomi.get(v.redattoDa) ?? null,
    chiusoIl: v.chiusoIl?.toISOString() ?? null,
    chiusoDa: v.chiusoDa ? (nomi.get(v.chiusoDa) ?? null) : null,
    presenti: v.presenti,
    puntiVerificati: v.puntiVerificati,
    note: v.note,
    rilievi: righe,
    azioni: azioni.map((a) => ({
      descrizione: a.descrizione,
      responsabile: a.responsabile,
      scadenza: a.scadenza,
      rilievo: a.rilievoId ? (numero.get(a.rilievoId) ?? null) : null,
      fattaIl: a.fattaIl,
    })),
  };
}
