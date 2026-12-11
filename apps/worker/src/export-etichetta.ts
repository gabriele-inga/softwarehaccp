/**
 * F-304 (corsia B): dati del PDF dell'etichetta di un prodotto (composta come l'anteprima).
 * F-311: nella lingua richiesta, con le traduzioni dell'azienda.
 */
import {
  datiGrafoRicette,
  leggiEtichettaProdotto,
  leggiLayoutEtichetta,
  traduzioniInLingua,
  type Tx,
} from '@haccp/db';
import {
  pdfEtichetta,
  pdfFoglioEtichette,
  type DatiEtichettaPdf,
  type DocumentoPdf,
  type Intestazione,
} from '@haccp/pdf-templates';
import {
  componiEtichetta,
  costruisciGrafo,
  datiEtichettaDaRiga,
  DESCRIZIONI_MANCANZE_ETICHETTA,
  impaginaEtichette,
  ordineCompleto,
  scalaValida,
  schemaParametriEtichetta,
  schemaParametriStampaEtichette,
  traduzioniDaRighe,
} from '@haccp/shared';

export async function datiEtichetta(tx: Tx, parametri: unknown): Promise<DatiEtichettaPdf> {
  const p = schemaParametriEtichetta.parse(parametri);
  const g = costruisciGrafo(await datiGrafoRicette(tx));
  // Ricetta verificata alla richiesta; se nel frattempo è sparita il PDF segnala le mancanze.
  const dati = datiEtichettaDaRiga(await leggiEtichettaProdotto(tx, p.ricettaId));
  // F-311: etichetta in un'altra lingua con le traduzioni dell'azienda.
  const lingua = p.lingua ?? 'it';
  const traduzioni =
    lingua === 'it' ? undefined : traduzioniDaRighe(lingua, await traduzioniInLingua(tx, lingua));
  const e = componiEtichetta(
    p.ricettaId,
    g.ricette,
    g.materie,
    dati,
    {
      lotto: p.lotto,
      dataProduzione: p.dataProduzione,
      formato: p.formato ?? 'completo',
      codice: p.codice ?? 'nessuno',
      ...(p.pesoNettoG ? { pesoNettoG: p.pesoNettoG } : {}),
      ...(p.prezzoKg !== null && p.prezzoKg !== undefined ? { prezzoKg: p.prezzoKg } : {}),
    },
    traduzioni,
  );
  // F-308: impaginazione dell'azienda (standard se non salvata).
  const l = await leggiLayoutEtichetta(tx);
  return {
    ...e,
    mancanze: e.mancanze.map((m) => DESCRIZIONI_MANCANZE_ETICHETTA[m]),
    layout: { ordine: ordineCompleto(l?.ordine ?? null), scala: scalaValida(l?.scala) },
  };
}

/**
 * F-307: con il foglio (stampa dal registro) le copie sul formato di stampa scelto, altrimenti
 * il PDF della singola etichetta con le note di controllo (F-304).
 */
export async function documentoEtichetta(
  tx: Tx,
  parametri: unknown,
  intestazione: Omit<Intestazione, 'titolo'>,
  adesso: Date,
): Promise<DocumentoPdf> {
  const dati = await datiEtichetta(tx, parametri);
  const stampa = schemaParametriStampaEtichette.safeParse(parametri);
  if (!stampa.success) return pdfEtichetta(intestazione, dati, adesso);
  const f = stampa.data.foglio;
  return pdfFoglioEtichette(
    intestazione,
    dati,
    {
      paginaLarghezzaMm: f.paginaLarghezzaMm,
      paginaAltezzaMm: f.paginaAltezzaMm,
      etichettaLarghezzaMm: f.etichettaLarghezzaMm,
      etichettaAltezzaMm: f.etichettaAltezzaMm,
      pagine: impaginaEtichette(f, f.copie, f.salta),
    },
    adesso,
  );
}
