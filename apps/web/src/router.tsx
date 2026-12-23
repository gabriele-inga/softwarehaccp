import {
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import { PERCORSO_ACCESSO, PERCORSO_CREA_AZIENDA, percorsoSicuro } from './accesso.js';
import { daArea } from './aree/indice.js';
import { ErrorePagina } from './componenti/ErrorePagina.js';
import { PaginaInArrivo } from './componenti/PaginaInArrivo.js';
import { Shell } from './componenti/Shell.js';
// F-267: qui si importano in modo statico SOLO le pagine del blocco iniziale (accesso e
// registrazione, dispositivo condiviso, pagina iniziale con i controlli di oggi, compilazione,
// pulizie da fare, QR, sincronizzazione, Menu, profilo): devono aprirsi subito, e senza rete
// anche se non erano mai state aperte. Tutte le altre arrivano dalle aree (più sotto, `daArea`).
// L'elenco è controllato da `aree/aree.test.tsx`; il perché in docs/04-architettura.md.
import { PaginaAccedi } from './pagine/accesso/PaginaAccedi.js';
import { PaginaNuovaPassword } from './pagine/accesso/PaginaNuovaPassword.js';
import { PaginaRecuperoPassword } from './pagine/accesso/PaginaRecuperoPassword.js';
import { PaginaRegistrati } from './pagine/accesso/PaginaRegistrati.js';
import { PaginaVerificaEmail } from './pagine/accesso/PaginaVerificaEmail.js';
import { conFinestra, Guida } from './componenti/FinestraProgramma.js';
import { ricercaFinestra } from './finestre.js';
import { PaginaCreaAzienda } from './pagine/azienda/PaginaCreaAzienda.js';
import { PaginaClienti } from './pagine/clienti/PaginaClienti.js';
import { PaginaCompila } from './pagine/compila/PaginaCompila.js';
import { PaginaDispositivo } from './pagine/dispositivi/PaginaDispositivo.js';
import { PaginaInvito } from './pagine/persone/PaginaInvito.js';
import { PaginaPulizie } from './pagine/pulizie/PaginaPulizie.js';
import { PaginaQr } from './pagine/qr/PaginaQr.js';
import { PaginaScansiona } from './pagine/qr/PaginaScansiona.js';
import { PaginaAltro } from './pagine/PaginaAltro.js';
import { PaginaIngresso } from './pagine/PaginaIngresso.js';
import { PaginaInizioAzienda } from './pagine/PaginaInizioAzienda.js';
import { PaginaNonTrovata } from './pagine/PaginaNonTrovata.js';
import { PaginaOggiSede } from './pagine/PaginaOggi.js';
import { PaginaProfilo } from './pagine/PaginaProfilo.js';
import { PaginaSincronizzazione } from './pagine/PaginaSincronizzazione.js';
// ── corsia A ──
import { ricercaAvvio } from './pagine/avvio/ricerca.js'; // F-404
import { ricercaDocumenti } from './pagine/documenti/ricerca.js'; // F-263
import {
  ricercaClientiSpedizioni,
  ricercaDdt,
  ricercaFoodCost,
  ricercaLotti,
  ricercaLottiProduzione,
  ricercaMateriePrime,
  ricercaPreparazioni,
  ricercaRichiami,
  ricercaRichiamo,
  ricercaSpedizioni,
  ricercaStatistiche,
  ricercaTracciabilita,
} from './pagine/lotti/ricerca.js'; // F-270
import { ricercaNc } from './pagine/nc/ricerca.js'; // F-266
import { ricercaRegistri } from './pagine/registri/ricerca.js'; // F-266
import { ricercaElenco } from './pagine/ricerca-elenco.js'; // F-270
import { ricordaRicerche } from './ultima-ricerca.js'; // F-270

// ── fine corsia A ──
// ── corsia B ──
import { PaginaMatriceAllergeni } from './pagine/allergeni/PaginaMatriceAllergeni.js';
import { PaginaContaminazione } from './pagine/contaminazione/PaginaContaminazione.js';
import { PaginaEtichetteInterne } from './pagine/etichette-interne/PaginaEtichetteInterne.js';
import { PaginaDurataInterna } from './pagine/ricette/PaginaDurataInterna.js';
import { PaginaGiacenze } from './pagine/giacenze/PaginaGiacenze.js';
import {
  ricercaAllergeni,
  ricercaContaminazioni,
  ricercaGiacenze,
  ricercaRicette,
  ricercaSchedeMaterie,
} from './pagine/ricette/ricerca.js';
import { PaginaSchedaProdotto } from './pagine/ricette/PaginaSchedaProdotto.js';
import { PaginaEtichetta } from './pagine/etichette/PaginaEtichetta.js';
import { PaginaImpaginazioneEtichetta } from './pagine/etichette/PaginaImpaginazioneEtichetta.js';
import { PaginaEtichettaExport } from './pagine/etichette/PaginaEtichettaExport.js';
import { PaginaTraduzioniEtichetta } from './pagine/etichette/PaginaTraduzioniEtichetta.js';
import { PaginaEtichettaPubblica } from './pagine/etichette/PaginaEtichettaPubblica.js';
import { PaginaSchedeMaterie } from './pagine/materie-prime/PaginaSchedeMaterie.js';
import { PaginaRicette } from './pagine/ricette/PaginaRicette.js';
import { PaginaRifiuti } from './pagine/rifiuti/PaginaRifiuti.js';
import { PaginaOrganigramma } from './pagine/organigramma/PaginaOrganigramma.js';
import { PaginaRegionale } from './pagine/regionale/PaginaRegionale.js';
import { PaginaDisponibilita } from './pagine/igiene/PaginaDisponibilita.js';
import { PaginaProdottiPulizia } from './pagine/prodotti-pulizia/PaginaProdottiPulizia.js';
// ── fine corsia B ──

// F-267: pagine caricate a richiesta, un blocco della build per area (`aree/<nome>.ts`). La
// costante ha il nome della pagina, così le rotte qui sotto restano quelle di prima. Una pagina
// nuova si aggiunge alla sua area e poi qui, nel blocco della propria corsia.
// Operatività
const PaginaCalendario = daArea('operativita', 'PaginaCalendario');
const PaginaDettaglioNc = daArea('operativita', 'PaginaDettaglioNc');
const PaginaNc = daArea('operativita', 'PaginaNc');
const PaginaNotifiche = daArea('operativita', 'PaginaNotifiche');
const PaginaNuovaNc = daArea('operativita', 'PaginaNuovaNc');
const PaginaRegistrazione = daArea('operativita', 'PaginaRegistrazione');
const PaginaRegistri = daArea('operativita', 'PaginaRegistri');
// Produzione
const PaginaDdt = daArea('produzione', 'PaginaDdt');
const PaginaLotti = daArea('produzione', 'PaginaLotti');
const PaginaPreparazioni = daArea('produzione', 'PaginaPreparazioni');
const PaginaTracciabilita = daArea('produzione', 'PaginaTracciabilita');
// Documenti
const PaginaCompilaModello = daArea('documenti', 'PaginaCompilaModello');
const PaginaDocumenti = daArea('documenti', 'PaginaDocumenti');
const PaginaDocumento = daArea('documenti', 'PaginaDocumento');
const PaginaModelliDocumento = daArea('documenti', 'PaginaModelliDocumento');
const PaginaModelloDocumento = daArea('documenti', 'PaginaModelloDocumento');
const PaginaModuli = daArea('documenti', 'PaginaModuli');
const PaginaNuovoDocumento = daArea('documenti', 'PaginaNuovoDocumento');
// Piano
const PaginaFormazione = daArea('piano', 'PaginaFormazione');
const PaginaMatrice = daArea('piano', 'PaginaMatrice');
const PaginaPiani = daArea('piano', 'PaginaPiani');
const PaginaPiano = daArea('piano', 'PaginaPiano');
const PaginaRiferimenti = daArea('piano', 'PaginaRiferimenti');
// Verifiche
const PaginaAttrezzatura = daArea('verifiche', 'PaginaAttrezzatura');
const PaginaAttrezzature = daArea('verifiche', 'PaginaAttrezzature');
const PaginaAudit = daArea('verifiche', 'PaginaAudit');
const PaginaChecklistVerifica = daArea('verifiche', 'PaginaChecklistVerifica');
const PaginaEsportazioni = daArea('verifiche', 'PaginaEsportazioni');
const PaginaIspezione = daArea('verifiche', 'PaginaIspezione');
const PaginaReport = daArea('verifiche', 'PaginaReport');
const PaginaVerifica = daArea('verifiche', 'PaginaVerifica');
const PaginaVerifiche = daArea('verifiche', 'PaginaVerifiche');
// Impostazioni
const PaginaAddetti = daArea('impostazioni', 'PaginaAddetti');
const PaginaAvvio = daArea('impostazioni', 'PaginaAvvio');
const PaginaAzienda = daArea('impostazioni', 'PaginaAzienda');
const PaginaCategorie = daArea('impostazioni', 'PaginaCategorie');
const PaginaDispositivi = daArea('impostazioni', 'PaginaDispositivi');
const PaginaFornitori = daArea('impostazioni', 'PaginaFornitori');
const PaginaGravita = daArea('impostazioni', 'PaginaGravita');
const PaginaInfestanti = daArea('impostazioni', 'PaginaInfestanti');
const PaginaMateriePrime = daArea('impostazioni', 'PaginaMateriePrime');
const PaginaModelli = daArea('impostazioni', 'PaginaModelli');
const PaginaPersone = daArea('impostazioni', 'PaginaPersone');
const PaginaPianoPulizie = daArea('impostazioni', 'PaginaPianoPulizie');
const PaginaPunti = daArea('impostazioni', 'PaginaPunti');
const PaginaPunto = daArea('impostazioni', 'PaginaPunto');
const PaginaRegole = daArea('impostazioni', 'PaginaRegole');
const PaginaSede = daArea('impostazioni', 'PaginaSede');
const PaginaSedi = daArea('impostazioni', 'PaginaSedi');
// Pubbliche (senza accesso)
const PaginaDisiscrizioneDigest = daArea('pubbliche', 'PaginaDisiscrizioneDigest');
const PaginaPrivacy = daArea('pubbliche', 'PaginaPrivacy');
const PaginaTermini = daArea('pubbliche', 'PaginaTermini');
// ── corsia A ──
const PaginaEmergenza = daArea('operativita', 'PaginaEmergenza');
const PaginaEmergenze = daArea('operativita', 'PaginaEmergenze');
const PaginaStoricoPulizie = daArea('operativita', 'PaginaStoricoPulizie');
const PaginaTipiEmergenza = daArea('operativita', 'PaginaTipiEmergenza');
const PaginaAvvisoRichiamo = daArea('produzione', 'PaginaAvvisoRichiamo');
const PaginaClientiSpedizioni = daArea('produzione', 'PaginaClientiSpedizioni');
const PaginaCruscottoProduzione = daArea('produzione', 'PaginaCruscottoProduzione');
const PaginaDettaglioRichiamo = daArea('produzione', 'PaginaDettaglioRichiamo');
const PaginaFoodCost = daArea('produzione', 'PaginaFoodCost');
const PaginaLottiProduzione = daArea('produzione', 'PaginaLottiProduzione');
const PaginaLotto = daArea('produzione', 'PaginaLotto');
const PaginaRegistroRichiami = daArea('produzione', 'PaginaRegistroRichiami');
const PaginaRichiamo = daArea('produzione', 'PaginaRichiamo');
const PaginaSpedizioni = daArea('produzione', 'PaginaSpedizioni');
const PaginaStatistiche = daArea('produzione', 'PaginaStatistiche');
const PaginaScriviDocumento = daArea('documenti', 'PaginaScriviDocumento');
const PaginaTestoDocumento = daArea('documenti', 'PaginaTestoDocumento');
const PaginaCultura = daArea('piano', 'PaginaCultura');
const PaginaManuale = daArea('piano', 'PaginaManuale');
const PaginaManualeAutocontrollo = daArea('piano', 'PaginaManualeAutocontrollo');
const PaginaProcedura = daArea('piano', 'PaginaProcedura');
const PaginaProcedure = daArea('piano', 'PaginaProcedure');
const PaginaRiesame = daArea('piano', 'PaginaRiesame');
const PaginaAnalisi = daArea('verifiche', 'PaginaAnalisi');
const PaginaPreparazioneControllo = daArea('verifiche', 'PaginaPreparazioneControllo');
const PaginaStrumenti = daArea('verifiche', 'PaginaStrumenti');
const PaginaStrumento = daArea('verifiche', 'PaginaStrumento');
const PaginaVoceAnalisi = daArea('verifiche', 'PaginaVoceAnalisi');
const PaginaCodiciLotto = daArea('impostazioni', 'PaginaCodiciLotto');
const PaginaConservazione = daArea('impostazioni', 'PaginaConservazione');
const PaginaPlausibilita = daArea('impostazioni', 'PaginaPlausibilita'); // F-407
const PaginaDatiLegali = daArea('impostazioni', 'PaginaDatiLegali');
const PaginaFornitore = daArea('impostazioni', 'PaginaFornitore');
const PaginaPlanimetrie = daArea('impostazioni', 'PaginaPlanimetrie');
const PaginaQualificaFornitori = daArea('impostazioni', 'PaginaQualificaFornitori');
const PaginaIspettore = daArea('pubbliche', 'PaginaIspettore');
const PaginaRiceviMerce = daArea('produzione', 'PaginaRiceviMerce'); // F-404
const PaginaVerbali = daArea('verifiche', 'PaginaVerbali'); // F-436
const PaginaVerbale = daArea('verifiche', 'PaginaVerbale');

// ── fine corsia A ──
// Le pagine della corsia B sono ancora importate in modo statico (blocco qui sopra): quando
// passeranno a un'area, le loro costanti andranno in questo blocco.
// ── corsia B ──

// ── fine corsia B ──

const radice = createRootRoute({
  component: Shell,
  // F-270: la finestra aperta sopra la pagina (profilo, clienti, termini…) vale ovunque.
  validateSearch: ricercaFinestra,
  notFoundComponent: PaginaNonTrovata,
});

// `/`: smista verso accesso, creazione della prima azienda o l'ultima azienda usata (F-125).
const ingresso = createRoute({
  getParentRoute: () => radice,
  path: '/',
  component: PaginaIngresso,
});

const accesso = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_ACCESSO,
  component: PaginaAccedi,
  // `ritorno`: pagina da riaprire dopo l'accesso (solo percorsi interni). La chiave va sempre
  // restituita: la query grezza della radice si fonde con questa e altrimenti resterebbe.
  validateSearch: (search: Record<string, unknown>): { ritorno: string | undefined } => ({
    ritorno: percorsoSicuro(search['ritorno']),
  }),
});

/** Token dei link monouso ricevuti via email (validato di nuovo dall'api). */
const conToken = (search: Record<string, unknown>): { token: string | undefined } => ({
  token:
    typeof search['token'] === 'string' && /^[A-Za-z0-9._-]{16,2048}$/.test(search['token'])
      ? search['token']
      : undefined,
});

// F-083: pagine informative pubbliche (testi segnaposto da validare con un legale).
const privacy = createRoute({
  getParentRoute: () => radice,
  path: '/privacy',
  component: PaginaPrivacy,
});
const termini = createRoute({
  getParentRoute: () => radice,
  path: '/termini',
  component: PaginaTermini,
});
const registrati = createRoute({
  getParentRoute: () => radice,
  path: '/registrati',
  component: PaginaRegistrati,
  // F-020: dall'invito si arriva con l'email da proporre e la pagina a cui tornare.
  validateSearch: (search: Record<string, unknown>) => ({
    ritorno: percorsoSicuro(search['ritorno']),
    email:
      typeof search['email'] === 'string' && search['email'].length <= 254
        ? search['email']
        : undefined,
    // F-406: token dell'invito, per entrare subito senza il link di conferma.
    invito:
      typeof search['invito'] === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(search['invito'])
        ? search['invito']
        : undefined,
  }),
});
// F-020: link dell'invito ricevuto per email.
const invito = createRoute({
  getParentRoute: () => radice,
  path: '/invito',
  component: PaginaInvito,
  validateSearch: conToken,
});
const recuperoPassword = createRoute({
  getParentRoute: () => radice,
  path: '/recupero-password',
  component: PaginaRecuperoPassword,
});
const nuovaPassword = createRoute({
  getParentRoute: () => radice,
  path: '/nuova-password',
  component: PaginaNuovaPassword,
  validateSearch: conToken,
});
const verificaEmail = createRoute({
  getParentRoute: () => radice,
  path: '/verifica-email',
  component: PaginaVerificaEmail,
  validateSearch: conToken,
});

const creaAzienda = createRoute({
  getParentRoute: () => radice,
  path: PERCORSO_CREA_AZIENDA,
  component: conFinestra('crea-azienda', PaginaCreaAzienda),
});

// Area di un'azienda (F-125): le pagine dei moduli stanno sotto `/t/$tenantId/`.
// F-023: "I miei clienti" del consulente (docs/07 W-04).
const clienti = createRoute({
  getParentRoute: () => radice,
  path: '/clienti',
  component: conFinestra('clienti', PaginaClienti),
});
// F-022: schermata del tablet condiviso ("Chi sei?" + PIN).
const dispositivo = createRoute({
  getParentRoute: () => radice,
  path: '/dispositivo',
  component: PaginaDispositivo,
});
// F-130: profilo e sicurezza dell'account (docs/07).
const profilo = createRoute({
  getParentRoute: () => radice,
  path: '/profilo',
  component: conFinestra('profilo', PaginaProfilo),
});
// F-276: la guida; chi non ha ancora un'azienda la legge come pagina.
const guida = createRoute({
  getParentRoute: () => radice,
  path: '/guida',
  component: conFinestra('guida', Guida),
});
// F-071: disiscrizione dal digest dal link dell'email (senza accesso).
const disiscrizioneDigest = createRoute({
  getParentRoute: () => radice,
  path: '/disiscrizione-digest',
  component: PaginaDisiscrizioneDigest,
  validateSearch: (search: Record<string, unknown>): { token: string | undefined } => ({
    token:
      typeof search['token'] === 'string' && /^[0-9a-f]{64}$/.test(search['token'])
        ? search['token']
        : undefined,
  }),
});
// F-036: link dei QR dei punti e scansione in-app.
// F-170: `/qr/<token>` è l'indirizzo delle etichette, aperto anche dalla fotocamera del telefono;
// le etichette già stampate con `/q/<token>` portano allo stesso punto.
const qr = createRoute({ getParentRoute: () => radice, path: '/qr/$token', component: PaginaQr });
const qrEtichetteVecchie = createRoute({
  getParentRoute: () => radice,
  path: '/q/$token',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/qr/$token', params, replace: true });
  },
});
const tenant = createRoute({ getParentRoute: () => radice, path: '/t/$tenantId' });
// F-066: centro notifiche.
const notifiche = createRoute({
  getParentRoute: () => tenant,
  path: '/notifiche',
  component: PaginaNotifiche,
});
const scansiona = createRoute({
  getParentRoute: () => tenant,
  path: '/scansiona',
  component: PaginaScansiona,
});
const inizioAzienda = createRoute({
  getParentRoute: () => tenant,
  path: '/',
  component: PaginaInizioAzienda,
});
// Sezioni segnaposto: verranno sostituite dai moduli.
// F-049: storico delle registrazioni e dettaglio con le versioni.
const registri = createRoute({
  getParentRoute: () => tenant,
  path: '/registri',
  component: PaginaRegistri,
  // F-072: dal cruscotto si arriva con il filtro dell'esito già impostato.
  // F-266 (corsia A): tutti i filtri dello storico stanno nell'URL.
  validateSearch: ricercaRegistri,
});
// F-072: controlli di oggi anche per chi entra nel cruscotto.
const oggi = createRoute({
  getParentRoute: () => tenant,
  path: '/oggi',
  component: PaginaOggiSede,
});
const registrazione = createRoute({
  getParentRoute: () => tenant,
  path: '/registri/$registrazioneId',
  component: PaginaRegistrazione,
});
// F-051: non conformità (elenco, apertura manuale, dettaglio).
const nonConformita = createRoute({
  getParentRoute: () => tenant,
  path: '/nc',
  component: PaginaNc,
  // F-266 (corsia A): vista e filtri dell'elenco stanno nell'URL.
  validateSearch: ricercaNc,
});
const nuovaNc = createRoute({
  getParentRoute: () => tenant,
  path: '/nc/nuova',
  component: PaginaNuovaNc,
  // F-143: dalla tracciabilità si arriva con titolo e descrizione già proposti.
  validateSearch: (search: Record<string, unknown>): { titolo?: string; descrizione?: string } => ({
    ...(typeof search['titolo'] === 'string' ? { titolo: search['titolo'].slice(0, 200) } : {}),
    ...(typeof search['descrizione'] === 'string'
      ? { descrizione: search['descrizione'].slice(0, 2000) }
      : {}),
  }),
});
const dettaglioNc = createRoute({
  getParentRoute: () => tenant,
  path: '/nc/$ncId',
  component: PaginaDettaglioNc,
});
// F-055: archivio documenti.
const documenti = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti',
  component: PaginaDocumenti,
  // F-263 (corsia A): tipo aperto e filtri dell'elenco stanno nell'URL.
  validateSearch: ricercaDocumenti,
});
const nuovoDocumento = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/nuovo',
  component: PaginaNuovoDocumento,
});
const dettaglioDocumento = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/$documentoId',
  component: PaginaDocumento,
});
const impostazioniCategorie = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/categorie-documento',
  component: PaginaCategorie,
});
// F-027: editor dei modelli di registro.
const impostazioniModelli = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/modelli',
  component: PaginaModelli,
  validateSearch: ricercaElenco, // F-270
});
const impostazioniDispositivi = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/dispositivi',
  component: PaginaDispositivi,
  validateSearch: ricercaElenco, // F-270
});
// F-025: avvio guidato di una nuova azienda.
const avvio = createRoute({
  getParentRoute: () => tenant,
  path: '/avvio',
  validateSearch: ricercaAvvio, // F-404 (corsia A): passo nell'indirizzo
  component: PaginaAvvio,
});
const impostazioniAddetti = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/addetti',
  component: PaginaAddetti,
  validateSearch: ricercaElenco, // F-270
});
const impostazioniFornitori = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/fornitori',
  component: PaginaFornitori,
  validateSearch: ricercaElenco, // F-270
});
// F-041: piano pulizie (configurazione) e compilazione multipla.
const impostazioniPianoPulizie = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/piano-pulizie',
  component: PaginaPianoPulizie,
  validateSearch: ricercaElenco, // F-270
});
// F-042: postazioni del controllo infestanti e planimetria.
const impostazioniInfestanti = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/infestanti',
  component: PaginaInfestanti,
  validateSearch: ricercaElenco, // F-270
});
// F-047: attrezzature e scheda (aperta anche dal QR).
const impostazioniAttrezzature = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/attrezzature',
  validateSearch: ricercaElenco, // F-270
  component: PaginaAttrezzature,
});
const schedaAttrezzatura = createRoute({
  getParentRoute: () => tenant,
  path: '/attrezzature/$sedeId/$attrezzaturaId',
  component: PaginaAttrezzatura,
});
// F-059: formazione del personale.
const formazione = createRoute({
  getParentRoute: () => tenant,
  path: '/formazione',
  component: PaginaFormazione,
  validateSearch: ricercaElenco, // F-270
});
// F-060: piano HACCP (sezioni).
const piani = createRoute({ getParentRoute: () => tenant, path: '/piano', component: PaginaPiani });
const pianoHaccp = createRoute({
  getParentRoute: () => tenant,
  path: '/piano/$pianoId',
  component: PaginaPiano,
});
// F-065: catalogo dei riferimenti normativi.
const riferimenti = createRoute({
  getParentRoute: () => tenant,
  path: '/riferimenti',
  component: PaginaRiferimenti,
  validateSearch: ricercaElenco, // F-270
});
// F-062: matrice del rischio.
const matriceRischio = createRoute({
  getParentRoute: () => tenant,
  path: '/matrice-rischio',
  component: PaginaMatrice,
});
// F-139: lotti in giacenza della sede e anagrafica delle materie prime.
// F-270: ricerca e filtri degli elenchi stanno nell'URL.
const lotti = createRoute({
  getParentRoute: () => tenant,
  path: '/lotti',
  validateSearch: ricercaLotti,
  component: PaginaLotti,
});
const preparazioni = createRoute({
  getParentRoute: () => tenant,
  path: '/preparazioni',
  validateSearch: ricercaPreparazioni,
  component: PaginaPreparazioni,
});
// F-097: calendario attività (funzione Pro).
const calendario = createRoute({
  getParentRoute: () => tenant,
  path: '/calendario',
  component: PaginaCalendario,
});
// F-164: modelli di documento (esempi della piattaforma e modelli dell'azienda).
const modelliDocumento = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/modelli',
  validateSearch: ricercaElenco, // F-270
  component: PaginaModelliDocumento,
});
const modelloDocumento = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/modelli/$modelloId',
  component: PaginaModelloDocumento,
});
// F-166: compilazione di un modello con generazione del PDF.
const compilaModello = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/modelli/$modelloId/compila',
  component: PaginaCompilaModello,
  // F-167: da un documento dell'archivio si ricompila partendo dagli ultimi valori.
  validateSearch: (search: Record<string, unknown>): { documento?: string } => {
    const documento = idOpzionale(search['documento']);
    return documento ? { documento } : {};
  },
});
// F-165: moduli vuoti da stampare.
const moduli = createRoute({
  getParentRoute: () => tenant,
  path: '/moduli',
  component: PaginaModuli,
  validateSearch: ricercaElenco, // F-270
});
// F-099: report di confronto tra sedi (funzione Pro).
const report = createRoute({
  getParentRoute: () => tenant,
  path: '/report',
  component: PaginaReport,
});
// F-098: audit interni con checklist (funzione Pro).
const verifiche = createRoute({
  getParentRoute: () => tenant,
  path: '/verifiche',
  validateSearch: ricercaElenco, // F-270
  component: PaginaVerifiche,
});
const verifica = createRoute({
  getParentRoute: () => tenant,
  path: '/verifiche/$verificaId',
  component: PaginaVerifica,
});
const checklistVerifica = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/checklist-verifica',
  component: PaginaChecklistVerifica,
});
// F-148: modalità ispezione della sede corrente.
const ispezione = createRoute({
  getParentRoute: () => tenant,
  path: '/ispezione',
  component: PaginaIspezione,
});
// F-143: catena a monte e a valle di un lotto o di una preparazione.
const idOpzionale = (v: unknown) =>
  typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
const tracciabilita = createRoute({
  getParentRoute: () => tenant,
  path: '/tracciabilita',
  component: PaginaTracciabilita,
  validateSearch: ricercaTracciabilita, // F-270: anche la ricerca fatta
});
// F-095: stato della sincronizzazione della coda offline.
const sincronizzazione = createRoute({
  getParentRoute: () => tenant,
  path: '/sincronizzazione',
  component: PaginaSincronizzazione,
});
const ricette = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/ricette',
  component: PaginaRicette,
  validateSearch: ricercaRicette, // F-270
});
const archivioDdt = createRoute({
  getParentRoute: () => tenant,
  path: '/ddt',
  validateSearch: ricercaDdt, // F-270
  component: PaginaDdt,
});
const materiePrime = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/materie-prime',
  validateSearch: ricercaMateriePrime, // F-270
  component: PaginaMateriePrime,
});
// F-081: registro delle attività (audit log).
const registroAttivita = createRoute({
  getParentRoute: () => tenant,
  path: '/audit',
  component: PaginaAudit,
});
// F-076: esportazioni in PDF dell'utente.
const esportazioni = createRoute({
  getParentRoute: () => tenant,
  path: '/esportazioni',
  component: PaginaEsportazioni,
});
// F-067: regole di notifica.
const regoleNotifica = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/notifiche',
  component: PaginaRegole,
  validateSearch: ricercaElenco, // F-270
});
const pulizie = createRoute({
  getParentRoute: () => tenant,
  path: '/pulizie',
  component: PaginaPulizie,
});
// ── corsia A ──
// F-404 (collaudo B-04): «Ricevi merce» apre il modulo del ricevimento della sede corrente.
const riceviMerce = createRoute({
  getParentRoute: () => tenant,
  path: '/ricevi-merce',
  component: PaginaRiceviMerce,
});
// F-174: manuale HACCP della sede corrente.
const manualeHaccp = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/manuale',
  component: PaginaManuale,
});
// F-173: storico di pulizie e sanificazioni per addetto.
const storicoPulizie = createRoute({
  getParentRoute: () => tenant,
  path: '/pulizie/storico',
  component: PaginaStoricoPulizie,
});
// F-171: titolare, sede legale, REA, PEC e visura; SCIA della sede corrente.
const datiLegali = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/dati-legali',
  component: PaginaDatiLegali,
});
// F-106: durate di conservazione dei dati e report «oltre il periodo» (solo Amministratore).
const conservazione = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/conservazione',
  component: PaginaConservazione,
});
// F-172: vista senza account per l'organo di controllo (token nel frammento `#…`).
const ispettore = createRoute({
  getParentRoute: () => radice,
  path: '/ispettore',
  component: PaginaIspettore,
});
// F-229: preparazione al controllo (autovalutazione) della sede corrente.
const preparazioneControllo = createRoute({
  getParentRoute: () => tenant,
  path: '/preparazione-controllo',
  component: PaginaPreparazioneControllo,
  validateSearch: ricercaElenco, // F-270
});
// F-221: strumenti di misura della sede corrente e scheda (tarature e verifiche).
const impostazioniStrumenti = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/strumenti',
  validateSearch: ricercaElenco, // F-270
  component: PaginaStrumenti,
});
const schedaStrumento = createRoute({
  getParentRoute: () => tenant,
  path: '/strumenti/$sedeId/$strumentoId',
  component: PaginaStrumento,
});
// F-228: riesame periodico del piano (scadenza, registro, firma).
const riesamePiano = createRoute({
  getParentRoute: () => tenant,
  path: '/piano/$pianoId/riesame',
  component: PaginaRiesame,
});
// F-222: piano di campionamento della sede corrente e scheda della voce (esiti di laboratorio).
const analisi = createRoute({
  getParentRoute: () => tenant,
  path: '/analisi',
  validateSearch: ricercaElenco, // F-270
  component: PaginaAnalisi,
});
const voceAnalisi = createRoute({
  getParentRoute: () => tenant,
  path: '/analisi/$sedeId/$voceId',
  component: PaginaVoceAnalisi,
});
// F-231: procedure operative dell'azienda e catalogo dei modelli.
const procedure = createRoute({
  getParentRoute: () => tenant,
  path: '/procedure',
  component: PaginaProcedure,
  validateSearch: ricercaElenco, // F-270
});
const schedaProcedura = createRoute({
  getParentRoute: () => tenant,
  path: '/procedure/$proceduraId',
  component: PaginaProcedura,
});
// F-210: manuale di autocontrollo per tipologia di attività della sede corrente.
const manualeAutocontrollo = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/manuale/autocontrollo',
  component: PaginaManualeAutocontrollo,
});
// F-204: lotti di produzione della sede corrente e formato dei codici lotto dell'azienda.
const lottiProduzione = createRoute({
  getParentRoute: () => tenant,
  path: '/lotti-produzione',
  validateSearch: ricercaLottiProduzione, // F-270
  component: PaginaLottiProduzione,
});
const codiciLotto = createRoute({
  getParentRoute: () => tenant,
  path: '/codici-lotto',
  component: PaginaCodiciLotto,
});
// F-226: planimetrie dei locali con attrezzature, punti e flussi (sede corrente).
const impostazioniPlanimetrie = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/planimetrie',
  component: PaginaPlanimetrie,
});
// F-232: scheda del fornitore (qualifica, documenti, storico) e impostazioni della qualifica.
const schedaFornitore = createRoute({
  getParentRoute: () => tenant,
  path: '/fornitori/$fornitoreId',
  component: PaginaFornitore,
});
const impostazioniQualificaFornitori = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/qualifica-fornitori',
  component: PaginaQualificaFornitori,
});
// F-233: cultura della sicurezza alimentare della sede corrente.
const cultura = createRoute({
  getParentRoute: () => tenant,
  path: '/cultura',
  component: PaginaCultura,
});
// F-242: scheda del lotto di materia prima (aperta anche dal QR dell'etichetta).
const schedaLotto = createRoute({
  getParentRoute: () => tenant,
  path: '/lotti/$sedeId/$lottoId',
  component: PaginaLotto,
});
// F-205: spedizioni della sede corrente e clienti delle spedizioni (aziendali).
const spedizioni = createRoute({
  getParentRoute: () => tenant,
  path: '/spedizioni',
  validateSearch: ricercaSpedizioni, // F-270
  component: PaginaSpedizioni,
});
const clientiSpedizioni = createRoute({
  getParentRoute: () => tenant,
  path: '/spedizioni/clienti',
  validateSearch: ricercaClientiSpedizioni, // F-270
  component: PaginaClientiSpedizioni,
});
// F-206: albero di tracciabilità fino ai clienti, simulazione di richiamo e blocco dei lotti.
const richiamo = createRoute({
  getParentRoute: () => tenant,
  path: '/tracciabilita/clienti',
  component: PaginaRichiamo,
  validateSearch: ricercaRichiamo, // F-270: anche la ricerca fatta
});

// F-244: registro di simulazioni, ritiri e richiami (con il dettaglio stampabile).
const registroRichiami = createRoute({
  getParentRoute: () => tenant,
  path: '/richiami',
  validateSearch: ricercaRichiami, // F-270
  component: PaginaRegistroRichiami,
});
const dettaglioRichiamo = createRoute({
  getParentRoute: () => tenant,
  path: '/richiami/$richiamoId',
  component: PaginaDettaglioRichiamo,
});
// F-249: avviso al consumatore e avviso di revoca del richiamo (tipo `richiamo` | `revoca`).
const avvisoRichiamo = createRoute({
  getParentRoute: () => tenant,
  path: '/richiami/$richiamoId/avviso/$tipo',
  component: PaginaAvvisoRichiamo,
});

// F-207: food cost dei prodotti.
const foodCost = createRoute({
  getParentRoute: () => tenant,
  path: '/food-cost',
  validateSearch: ricercaFoodCost, // F-270
  component: PaginaFoodCost,
});

// F-208: statistiche della sede su un periodo.
const statistiche = createRoute({
  getParentRoute: () => tenant,
  path: '/statistiche',
  component: PaginaStatistiche,
  validateSearch: ricercaStatistiche, // F-270
});

// F-209: pulsante di emergenza, emergenza della sede e tipi di emergenza.
const emergenze = createRoute({
  getParentRoute: () => tenant,
  path: '/emergenze',
  component: PaginaEmergenze,
});
const tipiEmergenza = createRoute({
  getParentRoute: () => tenant,
  path: '/emergenze/tipi',
  component: PaginaTipiEmergenza,
  validateSearch: ricercaElenco, // F-270
});
const dettaglioEmergenza = createRoute({
  getParentRoute: () => tenant,
  path: '/emergenze/$emergenzaId',
  component: PaginaEmergenza,
});

// F-245: cruscotto di produzione e tracciabilità della sede.
const cruscottoProduzione = createRoute({
  getParentRoute: () => tenant,
  path: '/cruscotto-produzione',
  component: PaginaCruscottoProduzione,
});

// F-238: documenti scritti nel software (nuovo documento e testo di un documento).
// F-251: `modello` (uuid dell'azienda o codice della piattaforma) precompila il testo vuoto.
const conModello = (search: Record<string, unknown>): { modello?: string } => {
  const m = search['modello'];
  return typeof m === 'string' && /^[a-z0-9-]{1,80}$/i.test(m) ? { modello: m } : {};
};
const scriviDocumento = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/scrivi',
  component: PaginaScriviDocumento,
  validateSearch: conModello,
});
const testoDocumento = createRoute({
  getParentRoute: () => tenant,
  path: '/documenti/$documentoId/testo',
  component: PaginaTestoDocumento,
  validateSearch: conModello,
});
// F-407: intervalli «valore poco plausibile» dell'azienda (configurazione dei registri).
const plausibilita = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/plausibilita',
  component: PaginaPlausibilita,
});
// F-436: verbali di visita della sede corrente e scheda del verbale.
const verbali = createRoute({
  getParentRoute: () => tenant,
  path: '/verbali',
  component: PaginaVerbali,
});
const verbale = createRoute({
  getParentRoute: () => tenant,
  path: '/verbali/$sedeId/$verbaleId',
  component: PaginaVerbale,
});

// ── fine corsia A ──
// ── corsia B ──
// F-309: pagina pubblica del prodotto (e-label), senza sessione: `/e?t=<token>`.
const etichettaPubblica = createRoute({
  getParentRoute: () => radice,
  path: '/e',
  component: PaginaEtichettaPubblica,
  validateSearch: (search: Record<string, unknown>): { t: string | undefined } => ({
    t:
      typeof search['t'] === 'string' && /^[0-9a-f]{64}$/.test(search['t'])
        ? search['t']
        : undefined,
  }),
});
// F-301: allergeni, nutrienti e costi delle materie prime.
const schedeMaterie = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/schede-materie',
  component: PaginaSchedeMaterie,
  validateSearch: ricercaSchedeMaterie, // F-270
});
// F-303: matrice degli allergeni delle ricette.
const matriceAllergeni = createRoute({
  getParentRoute: () => tenant,
  path: '/allergeni',
  component: PaginaMatriceAllergeni,
  validateSearch: ricercaAllergeni, // F-270
});
// F-321: matrice della contaminazione crociata della sede.
const contaminazione = createRoute({
  getParentRoute: () => tenant,
  path: '/contaminazione',
  component: PaginaContaminazione,
  validateSearch: ricercaContaminazioni, // F-270
});
// F-322: scheda del prodotto finito per il piano e il manuale.
const schedaProdotto = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/ricette/$ricettaId/scheda',
  component: PaginaSchedaProdotto,
});
// F-304: etichetta UE del prodotto.
const etichettaProdotto = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/ricette/$ricettaId/etichetta',
  component: PaginaEtichetta,
});
// F-103: etichette interne delle preparazioni e durata interna per ricetta.
const etichetteInterne = createRoute({
  getParentRoute: () => tenant,
  path: '/etichette-interne',
  component: PaginaEtichetteInterne,
  validateSearch: (search: Record<string, unknown>): { preparazione?: string; cerca?: string } => {
    const preparazione = idOpzionale(search['preparazione']);
    const { cerca } = ricercaElenco(search); // F-270
    return { ...(preparazione ? { preparazione } : {}), ...(cerca ? { cerca } : {}) };
  },
});
// F-308: impaginazione delle etichette di prodotto.
const impaginazioneEtichetta = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/etichette/impaginazione',
  component: PaginaImpaginazioneEtichetta,
});
// F-311: traduzioni dei testi dell'etichetta.
const traduzioniEtichetta = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/ricette/$ricettaId/traduzioni',
  component: PaginaTraduzioniEtichetta,
});
// F-310: bozza di etichetta per l'esportazione.
const etichettaExport = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/ricette/$ricettaId/etichetta-export',
  component: PaginaEtichettaExport,
});
const durataInterna = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/ricette/$ricettaId/etichetta-interna',
  component: PaginaDurataInterna,
});
// F-146: alimenti etichettati in giacenza nella sede.
const giacenze = createRoute({
  getParentRoute: () => tenant,
  path: '/giacenze',
  component: PaginaGiacenze,
  validateSearch: ricercaGiacenze, // F-270
});

// F-224: contenitori dei rifiuti e registro degli svuotamenti.
const impostazioniRifiuti = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/rifiuti',
  component: PaginaRifiuti,
  validateSearch: ricercaElenco, // F-270
});

// F-227: organigramma e responsabilità (generato dall'anagrafica).
const organigramma = createRoute({
  getParentRoute: () => tenant,
  path: '/organigramma',
  component: PaginaOrganigramma,
});

// F-230: Regione dell'azienda e adempimenti regionali.
const impostazioniRegione = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/regione',
  component: PaginaRegionale,
  validateSearch: ricercaElenco, // F-270
});

// F-220: igiene del personale e disponibilità alla manipolazione.
const disponibilitaPersonale = createRoute({
  getParentRoute: () => tenant,
  path: '/personale/disponibilita',
  component: PaginaDisponibilita,
});

// F-225: anagrafica dei prodotti di pulizia e sanificazione.
const impostazioniProdottiPulizia = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/prodotti-pulizia',
  component: PaginaProdottiPulizia,
  validateSearch: ricercaElenco, // F-270
});
// ── fine corsia B ──
const altro = createRoute({ getParentRoute: () => tenant, path: '/altro', component: PaginaAltro });
// F-033: compilazione rapida di un punto di controllo (docs/07 W-02). F-169: dal controllo
// mancato arrivano inizio e fine della sua finestra (inserimento tardivo).
const istanteOpzionale = (v: unknown) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(v) &&
  !Number.isNaN(Date.parse(v))
    ? v
    : undefined;
const compila = createRoute({
  getParentRoute: () => tenant,
  path: '/compila/$puntoId',
  component: PaginaCompila,
  validateSearch: (search: Record<string, unknown>): { inizio?: string; fine?: string } => {
    const inizio = istanteOpzionale(search['inizio']);
    const fine = istanteOpzionale(search['fine']);
    return inizio && fine ? { inizio, fine } : {};
  },
});
const impostazioniAzienda = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/azienda',
  component: PaginaAzienda,
});

const impostazioniSedi = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/sedi',
  component: PaginaSedi,
  validateSearch: ricercaElenco, // F-270
});
const impostazioniSede = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/sedi/$sedeId',
  component: PaginaSede,
});

const impostazioniPunti = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/punti-controllo',
  component: PaginaPunti,
  validateSearch: ricercaElenco, // F-270
});
const impostazioniPunto = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/punti-controllo/$sedeId/$puntoId',
  component: PaginaPunto,
});

// F-050: gravità delle non conformità.
const impostazioniGravita = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/gravita',
  component: PaginaGravita,
});

// F-020: persone dell'azienda e inviti.
const impostazioniPersone = createRoute({
  getParentRoute: () => tenant,
  path: '/impostazioni/persone',
  component: PaginaPersone,
  validateSearch: ricercaElenco, // F-270
});

const alberoRotte = radice.addChildren([
  ingresso,
  accesso,
  registrati,
  privacy,
  termini,
  invito,
  recuperoPassword,
  nuovaPassword,
  verificaEmail,
  creaAzienda,
  qr,
  qrEtichetteVecchie,
  profilo,
  guida,
  disiscrizioneDigest,
  clienti,
  dispositivo,
  ispettore, // F-172 (corsia A)
  // ── corsia B ──
  etichettaPubblica,
  // ── fine corsia B ──
  tenant.addChildren([
    inizioAzienda,
    registri,
    oggi,
    registrazione,
    nonConformita,
    nuovaNc,
    dettaglioNc,
    documenti,
    nuovoDocumento,
    dettaglioDocumento,
    impostazioniCategorie,
    impostazioniFornitori,
    impostazioniAddetti,
    avvio,
    impostazioniDispositivi,
    impostazioniModelli,
    impostazioniPianoPulizie,
    impostazioniInfestanti,
    impostazioniAttrezzature,
    schedaAttrezzatura,
    formazione,
    piani,
    pianoHaccp,
    riferimenti,
    matriceRischio,
    regoleNotifica,
    esportazioni,
    registroAttivita,
    lotti,
    archivioDdt,
    preparazioni,
    tracciabilita,
    sincronizzazione,
    ispezione,
    calendario,
    verifiche,
    verifica,
    modelliDocumento,
    modelloDocumento,
    compilaModello,
    moduli,
    report,
    checklistVerifica,
    ricette,
    materiePrime,
    pulizie,
    scansiona,
    notifiche,
    altro,
    compila,
    impostazioniAzienda,
    impostazioniSedi,
    impostazioniSede,
    impostazioniPunti,
    impostazioniPunto,
    impostazioniGravita,
    impostazioniPersone,
    // ── corsia A ──
    riceviMerce,
    manualeHaccp,
    storicoPulizie,
    datiLegali,
    conservazione,
    preparazioneControllo,
    impostazioniStrumenti,
    schedaStrumento,
    riesamePiano,
    analisi,
    voceAnalisi,
    procedure,
    schedaProcedura,
    manualeAutocontrollo,
    lottiProduzione,
    codiciLotto,
    impostazioniPlanimetrie,
    schedaFornitore,
    impostazioniQualificaFornitori,
    cultura,
    schedaLotto,
    spedizioni,
    clientiSpedizioni,
    richiamo,
    registroRichiami,
    dettaglioRichiamo,
    avvisoRichiamo,
    foodCost,
    statistiche,
    emergenze,
    tipiEmergenza,
    dettaglioEmergenza,
    cruscottoProduzione,
    scriviDocumento,
    testoDocumento,
    plausibilita, // F-407
    verbali, // F-436
    verbale,

    // ── fine corsia A ──
    // ── corsia B ──
    schedeMaterie,
    matriceAllergeni,
    contaminazione,
    etichettaProdotto,
    schedaProdotto,
    etichetteInterne,
    durataInterna,
    impaginazioneEtichetta,
    etichettaExport,
    traduzioniEtichetta,
    giacenze,
    impostazioniRifiuti,
    organigramma,
    impostazioniRegione,
    disponibilitaPersonale,
    impostazioniProdottiPulizia,
    // ── fine corsia B ──
  ]),
]);

/** Crea il router; nei test si passa una memory history. */
export function creaRouter(history?: RouterHistory) {
  const router = createRouter({
    routeTree: alberoRotte,
    history,
    // Puntatore o focus su un collegamento: si scarica in anticipo il blocco della sua area.
    defaultPreload: 'intent',
    // F-267: mentre arriva il blocco di un'area la pagina di prima lascia subito il posto a
    // `PaginaInArrivo` (che per i primi 150 ms non mostra nulla: niente lampi), senza durata
    // minima; se il blocco non arriva, o la pagina va in errore, c'è `ErrorePagina`.
    defaultPendingComponent: PaginaInArrivo,
    defaultPendingMs: 0,
    defaultPendingMinMs: 0,
    defaultErrorComponent: ErrorePagina,
  });
  ricordaRicerche(router); // F-270: filtri degli elenchi per la freccia «Torna all'elenco»
  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof creaRouter>;
  }
}
