// Testi dell'interfaccia in italiano (Q-109). Nessun componente contiene testo visibile:
// tutto passa da qui tramite i18next. Mai diciture di certificazione o conformità garantita.
//
// I testi stanno in `it/<modulo>.ts` (uno per modulo) e qui vengono solo ricomposti.
// Lavoro in parallelo (CLAUDE.md): ogni corsia aggiunge i propri moduli SOLO nel proprio
// blocco, sia negli import sia nell'oggetto; le chiavi di primo livello non devono ripetersi.
import { testiAccesso } from './it/accesso.js';
import { testiAnagrafiche } from './it/anagrafiche.js';
import { testiAttrezzature } from './it/attrezzature.js';
import { testiAzienda } from './it/azienda.js';
import { testiClienti } from './it/clienti.js';
import { testiComune } from './it/comune.js';
import { testiDashboard } from './it/dashboard.js';
import { testiDocumenti } from './it/documenti.js';
import { testiFormazione } from './it/formazione.js';
import { testiIspezione } from './it/ispezione.js';
import { testiLegale } from './it/legale.js';
import { testiLotti } from './it/lotti.js';
import { testiModelli } from './it/modelli.js';
import { testiNc } from './it/nc.js';
import { testiNotifiche } from './it/notifiche.js';
import { testiPiano } from './it/piano.js';
import { testiPulizie } from './it/pulizie.js';
import { testiRegistri } from './it/registri.js';
// ── corsia A ──
import { testiManuale } from './it/manuale.js';
import { testiDatiLegali } from './it/dati-legali.js';
import { testiAccessoIspettore } from './it/accesso-ispettore.js';
import { testiAutovalutazione } from './it/autovalutazione.js';
import { testiStrumenti } from './it/strumenti.js';
import { testiRiesame } from './it/riesame.js';
import { testiVerificaAccesso } from './it/verifica-accesso.js';
import { testiAnalisi } from './it/analisi.js';
import { testiProcedure } from './it/procedure.js';
import { testiRicerca } from './it/ricerca.js';
import { testiTema } from './it/tema.js';
import { testiMenu } from './it/menu.js';
import { testiAnteprima } from './it/anteprima.js';
import { testiManualeAutocontrollo } from './it/manuale-autocontrollo.js';
import { testiLottiProduzione } from './it/lotti-produzione.js';
import { testiSpedizioni } from './it/spedizioni.js';
import { testiRichiamo } from './it/richiamo.js';
import { testiRichiami } from './it/richiami.js';
import { testiFoodCost } from './it/food-cost.js';
import { testiStatistiche } from './it/statistiche.js';
import { testiEmergenze } from './it/emergenze.js';
import { testiCruscottoProduzione } from './it/cruscotto-produzione.js';
import { testiTesti } from './it/testi.js';
import { testiAvvisiRichiamo } from './it/avvisi-richiamo.js';
import { testiPlanimetrie } from './it/planimetrie.js';
import { testiQualificaFornitori } from './it/qualifica-fornitori.js';
import { testiCultura } from './it/cultura.js';
import { testiConservazione } from './it/conservazione.js';
import { testiPlausibilita } from './it/plausibilita.js';
import { testiCampoSegreto } from './it/campo-segreto.js';
import { testiBarraStrumenti } from './it/barra-strumenti.js';
import { testiDettaglio } from './it/dettaglio.js';
import { testiSchermataAvvio } from './it/schermata-avvio.js';
import { testiGuida } from './it/guida.js';
import { testiGiro } from './it/giro.js';
import { testiCsv } from './it/csv.js';
import { testiNumeri } from './it/numeri.js';
import { testiVerbali } from './it/verbali.js';
import { testiSigle } from './it/sigle.js';

// ── fine corsia A ──
// ── corsia B ──
import { testiAllergeni } from './it/allergeni.js';
import { testiContaminazione } from './it/contaminazione.js';
import { testiCsvRicette } from './it/csv-ricette.js';
import { testiEtichette } from './it/etichette.js';
import { testiEtichetteInterne } from './it/etichette-interne.js';
import { testiFormatiStampa } from './it/formati-stampa.js';
import { testiGiacenze } from './it/giacenze.js';
import { testiMateriePrime } from './it/materie-prime.js';
import { testiPush } from './it/push.js';
import { testiRicette } from './it/ricette.js';
import { testiRifiuti } from './it/rifiuti.js';
import { testiOrganigramma } from './it/organigramma.js';
import { testiRegionale } from './it/regionale.js';
import { testiIgiene } from './it/igiene.js';
import { testiProdottiPulizia } from './it/prodotti-pulizia.js';
// ── fine corsia B ──

export const it = {
  ...testiComune,
  ...testiAccesso,
  ...testiRegistri,
  ...testiNc,
  ...testiDashboard,
  ...testiDocumenti,
  ...testiNotifiche,
  ...testiPulizie,
  ...testiAttrezzature,
  ...testiFormazione,
  ...testiPiano,
  ...testiModelli,
  ...testiAzienda,
  ...testiAnagrafiche,
  ...testiClienti,
  ...testiLotti,
  ...testiIspezione,
  ...testiLegale,
  // ── corsia A ──
  ...testiManuale,
  ...testiDatiLegali,
  ...testiAccessoIspettore,
  ...testiAutovalutazione,
  ...testiStrumenti,
  ...testiRiesame,
  ...testiVerificaAccesso,
  ...testiAnalisi,
  ...testiProcedure,
  ...testiRicerca,
  ...testiTema,
  ...testiAnteprima,
  ...testiManualeAutocontrollo,
  ...testiLottiProduzione,
  ...testiSpedizioni,
  ...testiRichiamo,
  ...testiRichiami,
  ...testiFoodCost,
  ...testiStatistiche,
  ...testiEmergenze,
  ...testiCruscottoProduzione,
  ...testiTesti,
  ...testiAvvisiRichiamo,
  ...testiPlanimetrie,
  ...testiQualificaFornitori,
  ...testiCultura,
  ...testiConservazione,
  ...testiPlausibilita,
  ...testiCampoSegreto,
  ...testiMenu,
  ...testiBarraStrumenti,
  ...testiDettaglio,
  ...testiSchermataAvvio,
  ...testiGuida,
  ...testiGiro,
  ...testiCsv,
  ...testiNumeri,
  ...testiVerbali,
  ...testiSigle,
  // ── fine corsia A ──
  // ── corsia B ──
  ...testiAllergeni,
  ...testiContaminazione,
  ...testiCsvRicette,
  ...testiEtichette,
  ...testiEtichetteInterne,
  ...testiFormatiStampa,
  ...testiGiacenze,
  ...testiMateriePrime,
  ...testiPush,
  ...testiRicette,
  ...testiRifiuti,
  ...testiOrganigramma,
  ...testiRegionale,
  ...testiIgiene,
  ...testiProdottiPulizia,
  // ── fine corsia B ──
} as const;
