/** F-099: dati del PDF del confronto tra sedi (sedi già filtrate per permesso alla richiesta). */
import { leggiSede, totaliPeriodoSede, type Tx } from '@haccp/db';
import type { DatiConfrontoPdf } from '@haccp/pdf-templates';
import { componiConfronto, giornoLocale, schemaParametriConfronto } from '@haccp/shared';

export async function datiConfronto(
  tx: Tx,
  parametri: unknown,
  adesso: Date,
): Promise<DatiConfrontoPdf> {
  const p = schemaParametriConfronto.parse(parametri);
  const totali = async (sedeId: string, dal: string, al: string) => {
    const da = giornoLocale(dal).inizio;
    const fine = giornoLocale(al).fine;
    const a = fine < adesso ? fine : adesso;
    return a > da
      ? totaliPeriodoSede(tx, sedeId, da, a)
      : { attesi: 0, inFinestra: 0, ncAperte: 0, ncChiuse: 0, fuoriLimite: 0 };
  };
  const righe = [];
  for (const id of p.sedi) {
    const sede = await leggiSede(tx, id);
    if (!sede) continue;
    righe.push({
      sedeId: id,
      nome: sede.nome,
      periodo: await totali(id, p.dal, p.al),
      confronto: await totali(id, p.confrontoDal, p.confrontoAl),
    });
  }
  return componiConfronto(p, righe);
}
