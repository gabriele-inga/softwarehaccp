/** F-321 (corsia B): dati del PDF della matrice della contaminazione crociata della sede. */
import { elencoContaminazioni, type Tx } from '@haccp/db';
import type { DatiContaminazionePdf } from '@haccp/pdf-templates';
import { ALLERGENI_UE } from '@haccp/shared';

const TIPI: Record<string, string> = {
  crudo_cotto: 'Crudo → cotto',
  allergene: 'Allergene → altro',
  utensile: 'Utensile → pronto',
  altro: 'Altro',
};
const PERICOLI: Record<string, string> = {
  biologico: 'Biologico',
  chimico: 'Chimico',
  fisico: 'Fisico',
  allergene: 'Allergene',
  altro: 'Altro',
};
const MISURE: Record<string, string> = {
  separazione_spaziale: 'separazione spaziale',
  separazione_temporale: 'separazione temporale',
  utensili_dedicati: 'utensili dedicati',
  contenitori_dedicati: 'contenitori dedicati',
  pulizia: 'pulizia e controllo dei residui',
  altro: 'altro',
};
const nomi = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/** Solo le righe attive, nell'ordine dell'elenco (sede verificata alla richiesta). */
export async function datiContaminazione(tx: Tx, sedeId: string): Promise<DatiContaminazionePdf> {
  const righe = await elencoContaminazioni(tx, sedeId);
  return {
    righe: righe
      .filter((r) => r.riga.attiva)
      .map(({ riga: r, superficie, prodotto }) => ({
        sorgente: r.sorgente,
        destinazione: r.destinazione,
        tipo: TIPI[r.tipo] ?? r.tipo,
        allergeni: r.allergeni.map((a) => nomi.get(a) ?? a),
        pericolo: PERICOLI[r.categoriaPericolo] ?? r.categoriaPericolo,
        misure: r.misure.map((m) => MISURE[m] ?? m),
        descrizioneMisure: r.descrizioneMisure,
        responsabile: r.responsabile,
        pulizia: superficie,
        prodotto: prodotto
          ? [prodotto.nome, prodotto.dosaggio].filter((x): x is string => !!x).join(', ')
          : null,
      })),
  };
}
