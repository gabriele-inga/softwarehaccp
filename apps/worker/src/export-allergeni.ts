/** F-303 (corsia B): dati del PDF della matrice degli allergeni (ricette attive dell'azienda). */
import { datiGrafoRicette, type Tx } from '@haccp/db';
import type { DatiMatriceAllergeniPdf } from '@haccp/pdf-templates';
import { ALLERGENI_UE, matriceAllergeni } from '@haccp/shared';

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
