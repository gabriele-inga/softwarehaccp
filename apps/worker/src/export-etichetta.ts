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
  adattaEtichetta,
  componiEtichetta,
  costruisciGrafo,
  datiEtichettaDaRiga,
  DESCRIZIONI_MANCANZE_ETICHETTA,
  formatoAdattabile,
  impaginaEtichette,
  MISURE_FORMATO_ETICHETTA,
  ordineDiStampa,
  scalaValida,
  schemaParametriEtichetta,
  schemaParametriStampaEtichette,
  traduzioniDaRighe,
  type Adattamento,
  type BloccoEtichetta,
  type EtichettaComposta,
} from '@haccp/shared';
import { TestoTagliato } from './pdf.js';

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
      mercato: p.mercato ?? 'ue',
      ...(p.pesoNettoG ? { pesoNettoG: p.pesoNettoG } : {}),
      ...(p.prezzoKg !== null && p.prezzoKg !== undefined ? { prezzoKg: p.prezzoKg } : {}),
    },
    traduzioni,
  );
  // F-308: impaginazione dell'azienda (standard se non salvata).
  const l = await leggiLayoutEtichetta(tx);
  const layout = {
    ordine: ordineDiStampa(l?.ordine ?? null, e.mercato),
    scala: scalaValida(l?.scala),
  };
  return {
    ...e,
    mancanze: e.mancanze.map((m) => DESCRIZIONI_MANCANZE_ETICHETTA[m]),
    layout,
    ...(formatoAdattabile(e.formato)
      ? { adattamento: adattamentoDi(e, parametri, { ...layout, ...piccola(p) }) }
      : {}),
  };
}

const piccola = (p: { confezionePiccola?: boolean | undefined }) => ({
  confezionePiccola: p.confezionePiccola ?? false,
});

/**
 * F-336: misure del supporto (il posto del foglio o del rotolo, quelle scritte a mano o quelle di
 * partenza del formato) e carattere che ci sta. L'api ha già rifiutato le richieste che non
 * entrano: qui si arriva solo se i dati sono cambiati dopo.
 */
function adattamentoDi(
  e: EtichettaComposta,
  parametri: unknown,
  o: { ordine: BloccoEtichetta[]; scala: number; confezionePiccola: boolean },
): Adattamento {
  const p = schemaParametriEtichetta.parse(parametri);
  const s = schemaParametriStampaEtichette.safeParse(parametri);
  const base = MISURE_FORMATO_ETICHETTA[e.formato];
  const esito = adattaEtichetta(
    e,
    s.success
      ? {
          larghezzaMm: s.data.foglio.etichettaLarghezzaMm,
          altezzaMm: s.data.foglio.etichettaAltezzaMm,
        }
      : {
          larghezzaMm: p.larghezzaMm ?? base.larghezzaMm,
          altezzaMm: p.altezzaMm ?? base.altezzaMm,
        },
    o,
  );
  if (!esito.entra) throw new TestoTagliato();
  return esito.adattamento;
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
