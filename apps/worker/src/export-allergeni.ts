/** F-303 (corsia B): dati del PDF della matrice degli allergeni (ricette attive dell'azienda). */
import { datiGrafoRicette, leggiMenuAllergeni, vociMenuAllergeni, type Tx } from '@haccp/db';
import type { DatiAllergeniMenuPdf, DatiMatriceAllergeniPdf } from '@haccp/pdf-templates';
import {
  ALLERGENI_UE,
  matriceAllergeni,
  piattiMenu,
  schemaParametriAllergeniMenu,
} from '@haccp/shared';

export async function datiMatriceAllergeni(tx: Tx): Promise<DatiMatriceAllergeniPdf> {
  const m = matriceAllergeni(await datiGrafoRicette(tx), (r) => r.attiva);
  return {
    allergeni: ALLERGENI_UE.map((a) => ({ codice: a.codice, nome: a.nome })),
    righe: m.righe.map((r) => ({
      nome: r.nome,
      tipo: r.tipo,
      contiene: r.contiene,
      tracce: r.tracce,
      completo: r.completo,
    })),
  };
}

/** F-320: dati del cartello o della scheda allergeni di un menu (versione decisa alla richiesta). */
export async function datiAllergeniMenu(tx: Tx, parametri: unknown): Promise<DatiAllergeniMenuPdf> {
  const p = schemaParametriAllergeniMenu.parse(parametri);
  const m = await leggiMenuAllergeni(tx, p.menuId);
  const voci = m ? await vociMenuAllergeni(tx, m.id) : [];
  return {
    formato: p.formato,
    menu: m?.nome ?? '',
    note: m?.note ?? null,
    versione: p.versione,
    stampatoIl: p.stampatoIl,
    allergeni: ALLERGENI_UE.map((a) => ({ codice: a.codice, nome: a.nome })),
    piatti: piattiMenu(voci, await datiGrafoRicette(tx)).map((x) => ({
      nome: x.nome,
      sostituzioni: x.sostituzioni,
      contiene: x.contiene,
      tracce: x.tracce,
      completo: x.completo,
      ingredienti: x.ingredienti.map((i) => ({
        nome: i.nome,
        allergeni: i.allergeni,
        tracce: i.tracce,
      })),
    })),
  };
}
