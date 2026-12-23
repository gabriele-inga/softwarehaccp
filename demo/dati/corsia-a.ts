/**
 * Dati demo dei moduli della corsia A (Percorso 6, vedi CLAUDE.md "Lavoro in parallelo").
 * Ogni modulo ha il suo file `demo/dati/<modulo>.ts` con `export async function semina…(ctx)`
 * e si aggiunge qui sotto, in ordine di dipendenza. Questo file lo modifica solo la corsia A.
 */
import { seminaAnalisi } from './analisi.js';
import type { ContestoDemo } from './base.js';
import { seminaCultura } from './cultura.js';
import { seminaConservazione } from './conservazione.js';
import { seminaCodiciLottoMaterie } from './codici-lotto-materie.js';
import { seminaDatiLegali } from './dati-legali.js';
import { seminaEmergenze } from './emergenze.js';
import { seminaFoodCost } from './foodcost.js';
import { seminaManualeAutocontrollo } from './manuale-autocontrollo.js';
import { seminaLottiProduzione } from './lotti-produzione.js';
import { seminaSpedizioni } from './spedizioni.js';
import { seminaTracciabilita } from './tracciabilita.js';
import { seminaEventi } from './eventi.js';
import { seminaManuali } from './manuali.js';
import { seminaProcedure } from './procedure.js';
import { seminaPlanimetrie } from './planimetrie.js';
import { seminaPulizie } from './pulizie.js';
import { seminaRiferimenti } from './riferimenti.js';
import { seminaRichiami } from './richiami.js';
import { seminaQualificaFornitori } from './qualifica-fornitori.js';
import { seminaRiesame } from './riesame.js';
import { seminaStrumenti } from './strumenti.js';
import { seminaScorte } from './scorte.js';
import { seminaVerbali } from './verbali.js';

export async function seminaCorsiaA(ctx: ContestoDemo): Promise<void> {
  // F-174: manuale HACCP della sede, approvato con firma.
  await seminaManuali(ctx);
  // F-173: storico di pulizie e sanificazioni per addetto.
  await seminaPulizie(ctx);

  // F-171: titolare, SCIA e visura camerale.
  await seminaDatiLegali(ctx);
  // F-221: strumenti di misura, tarature e verifiche (uno in scadenza, uno fuori tolleranza).
  await seminaStrumenti(ctx);
  // F-228: riesame periodico del piano firmato, con il prossimo in scadenza.
  await seminaRiesame(ctx);
  // F-222: piano di campionamento collegato ai pericoli, un esito soddisfacente e uno non
  // soddisfacente con la sua NC.
  await seminaAnalisi(ctx);
  // F-231: procedure operative dal catalogo (una approvata con firma, una aziendale in bozza).
  await seminaProcedure(ctx);
  // F-105: riferimenti normativi di base importati dal catalogo di partenza.
  await seminaRiferimenti(ctx);
  // F-210: manuale di autocontrollo composto dai dati demo, PDF richiesto (versione in bozza).
  await seminaManualeAutocontrollo(ctx);
  // F-204: formato dei codici lotto e due lotti di produzione (uno con i lotti consumati).
  await seminaLottiProduzione(ctx);
  // F-226: planimetrie dei locali con attrezzature, punti, note e flussi.
  await seminaPlanimetrie(ctx);
  // F-205: clienti delle spedizioni e una spedizione del lotto di ravioli rilasciato.
  await seminaSpedizioni(ctx);
  // F-206: spedizione del lotto che consuma la mozzarella MZ-0915 (albero fino ai clienti).
  await seminaTracciabilita(ctx);
  // F-240: formato del codice interno dei lotti ricevuti e un ricevimento che lo genera.
  await seminaCodiciLottoMaterie(ctx);
  // F-244: una simulazione di richiamo chiusa nel registro.
  await seminaRichiami(ctx);
  // F-207: costi d'acquisto dei lotti di ricotta e mozzarella e parametri dei ravioli.
  await seminaFoodCost(ctx);
  // F-209: due tipi di emergenza e un'emergenza di prova chiusa.
  await seminaEmergenze(ctx);
  // F-223: scongelamento, mantenimento a caldo ed esposizione, trasporto (a evento, senza limiti).
  await seminaEventi(ctx);
  // F-232: qualifica fornitori (qualificato, con riserva, sospeso) e scheda tecnica.
  await seminaQualificaFornitori(ctx);
  // F-233: cultura della sicurezza alimentare (comunicazioni, riunione, segnalazione ⇒ NC).
  await seminaCultura(ctx);

  // F-241: durata delle materie prime e scorta minima della sede.
  await seminaScorte(ctx);
  // F-106: durata di conservazione della tracciabilità (ESEMPIO), le altre senza limite.
  await seminaConservazione(ctx);
  // F-436: verbale di visita chiuso (NC, azione fatta e azione scaduta) e una bozza.
  await seminaVerbali(ctx);
}
