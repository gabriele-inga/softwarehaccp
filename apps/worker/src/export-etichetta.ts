/** F-304 (corsia B): dati del PDF dell'etichetta di un prodotto (composta come l'anteprima). */
import { datiGrafoRicette, leggiEtichettaProdotto, leggiLayoutEtichetta, type Tx } from '@haccp/db';
import type { DatiEtichettaPdf } from '@haccp/pdf-templates';
import {
  componiEtichetta,
  costruisciGrafo,
  datiEtichettaDaRiga,
  DESCRIZIONI_MANCANZE_ETICHETTA,
  ordineCompleto,
  scalaValida,
  schemaParametriEtichetta,
} from '@haccp/shared';

export async function datiEtichetta(tx: Tx, parametri: unknown): Promise<DatiEtichettaPdf> {
  const p = schemaParametriEtichetta.parse(parametri);
  const g = costruisciGrafo(await datiGrafoRicette(tx));
  // Ricetta verificata alla richiesta; se nel frattempo è sparita il PDF segnala le mancanze.
  const dati = datiEtichettaDaRiga(await leggiEtichettaProdotto(tx, p.ricettaId));
  const e = componiEtichetta(p.ricettaId, g.ricette, g.materie, dati, {
    lotto: p.lotto,
    dataProduzione: p.dataProduzione,
    formato: p.formato ?? 'completo',
    codice: p.codice ?? 'nessuno',
    ...(p.pesoNettoG ? { pesoNettoG: p.pesoNettoG } : {}),
    ...(p.prezzoKg !== null && p.prezzoKg !== undefined ? { prezzoKg: p.prezzoKg } : {}),
  });
  // F-308: impaginazione dell'azienda (standard se non salvata).
  const l = await leggiLayoutEtichetta(tx);
  return {
    ...e,
    mancanze: e.mancanze.map((m) => DESCRIZIONI_MANCANZE_ETICHETTA[m]),
    layout: { ordine: ordineCompleto(l?.ordine ?? null), scala: scalaValida(l?.scala) },
  };
}
