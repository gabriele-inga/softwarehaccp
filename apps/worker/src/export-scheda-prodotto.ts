/** F-322 (corsia B): dati del PDF delle schede prodotto (una o tutti i prodotti attivi). */
import { datiGrafoRicette, elencoSchedeProdotto, leggiEtichettaProdotto, type Tx } from '@haccp/db';
import type { DatiSchedeProdottoPdf } from '@haccp/pdf-templates';
import {
  ALLERGENI_UE,
  CAMPI_SCHEDA_PRODOTTO,
  componiSchedaProdotto,
  datiEtichettaDaRiga,
  schemaParametriSchedaProdotto,
  type CampiSchedaProdotto,
} from '@haccp/shared';

const nomi = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

export async function datiSchedeProdotto(
  tx: Tx,
  parametri: unknown,
): Promise<DatiSchedeProdottoPdf> {
  const p = schemaParametriSchedaProdotto.parse(parametri);
  const grafo = await datiGrafoRicette(tx);
  const schede = new Map((await elencoSchedeProdotto(tx)).map((s) => [s.ricettaId, s]));
  // Prodotto verificato alla richiesta; senza ricetta: tutti i prodotti attivi per nome.
  const ricette = grafo.ricette.filter((r) =>
    p.ricettaId ? r.id === p.ricettaId : r.attiva && r.tipo === 'prodotto',
  );
  const prodotti: DatiSchedeProdottoPdf['prodotti'] = [];
  for (const r of ricette) {
    const riga = schede.get(r.id) ?? null;
    const etichetta = await leggiEtichettaProdotto(tx, r.id);
    const s = componiSchedaProdotto(
      r.id,
      grafo,
      riga
        ? (Object.fromEntries(
            CAMPI_SCHEDA_PRODOTTO.map((c) => [c, riga[c]]),
          ) as CampiSchedaProdotto)
        : null,
      etichetta ? datiEtichettaDaRiga(etichetta) : null,
      riga?.aggiornatoIl ?? null,
    );
    prodotti.push({
      nome: s.nome,
      campi: s.campi,
      ingredienti: s.ingredienti.map((i) =>
        i.via.length > 0 ? `${i.nome} (in ${i.via.join(' → ')})` : i.nome,
      ),
      contiene: s.contiene.map((a) => nomi.get(a) ?? a),
      tracce: s.tracce.map((a) => nomi.get(a) ?? a),
      completo: s.completo,
      etichetta: s.etichetta,
      aggiornatoIl: s.aggiornatoIl,
    });
  }
  return { prodotti };
}
