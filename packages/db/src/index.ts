export { leggiConfigDb, type ConfigDb } from './config.js';
export { creaDb, dbRaggiungibile, type ConnessioneDb, type Db, type Tx } from './client.js';
export { creaProduttoreCoda, SCHEMA_CODA, type ProduttoreCoda } from './coda.js';
export { UTENTE_SISTEMA, withTenant, withUtente, type ContestoTenant } from './contesto.js';
export {
  accessiOperatore,
  accessiPropri,
  type AccessoOperatore,
  datiAccount,
  emailUtenteAttivo,
  membershipAttive,
  membershipNelTenant,
  utenteAttivo,
  type MembershipAttiva,
  type MembershipTenant,
} from './accessi.js';
export {
  audit,
  diffAudit,
  elencoAudit,
  type FiltriAuditDb,
  eSegreto,
  mascheraSegreti,
  SEGRETO_OMESSO,
  verificaCatenaAudit,
  type EsitoVerificaAudit,
  type MetadatiAudit,
  type VoceAudit,
} from './audit.js';
export {
  auditAccesso,
  AZIONI_ACCESSO,
  verificaCatenaAccessi,
  type AzioneAccesso,
  type EsitoVerificaAccessi,
  type EventoAccesso,
} from './audit-accessi.js';
export {
  confermaFile,
  impostaStatoScansione,
  eliminaCaricamentiInAttesa,
  eliminaFileInAttesa,
  inserisciFileInAttesa,
  leggiFile,
  spazioUsatoFile,
  type NuovoFile,
  type RigaFile,
} from './file.js';
export {
  creaAzienda,
  leggiAzienda,
  modificaAzienda,
  type CampiAzienda,
  type RigaAzienda,
} from './azienda.js';
export {
  bloccaNomiLocali,
  contaSediAttive,
  creaLocale,
  creaSede,
  elencoLocali,
  elencoSedi,
  impostaPlanimetriaInfestanti,
  leggiLocale,
  leggiSede,
  modificaLocale,
  modificaSede,
  riordinaLocali,
  type CampiSede,
  type RigaLocale,
  type RigaSede,
} from './sedi.js';
export {
  campiVersione,
  creaModello,
  elencoModelli,
  leggiModello,
  modelloDaTemplate,
  modificaModello,
  type RigaModello,
} from './modelli.js';
export {
  creaPunto,
  elencoPunti,
  leggiPunto,
  puntoDaQr,
  modificaPunto,
  type CampiPunto,
  type RigaPunto,
} from './punti.js';
export {
  allineaAttesi,
  attesiDellaSede,
  controlliDelPeriodo,
  puntiDaPianificare,
  puntiPianificatiDellaSede,
  segnaMancati,
  descriviMancati,
  attesiInScadenza,
  segnaAvvisatiInScadenza,
  type FinestraAttesa,
} from './pianificazione.js';
export {
  controlloDaCollegare,
  inserisciRegistrazione,
  leggiRegistrazione,
  oggiDellaSede,
  segnaEseguito,
  sogliaTardiva,
  catenaVersioni,
  correzioneDi,
  inserisciCorrezione,
  nomiUtenti,
  storicoRegistrazioni,
  registrazioniPeriodo,
  type FiltriStoricoDb,
  versioneCorrente,
  type NuovaRigaRegistrazione,
  type RigaRegistrazione,
} from './registrazioni.js';
export { elencoGravita, leggiGravita, sostituisciGravita, type RigaGravita } from './gravita.js';
export {
  aggiungiEventoNc,
  elencoNc,
  eventiNc,
  inserisciNc,
  leggiNc,
  membriAttivi,
  modificaNc,
  ncDiRegistrazione,
  prossimoNumeroNc,
  type NuovaRigaNc,
  type RigaEventoNc,
  type RigaNc,
} from './nc.js';
export {
  firmeDiEntita,
  hashPasswordUtente,
  firmaAppenaApposta,
  inserisciFirma,
  leggiFirma,
  type RigaFirma,
} from './firme.js';
export {
  accettaInvito,
  contaAdminAttivi,
  creaInvito,
  elencoMembri,
  impostaSedi,
  invitiInAttesa,
  invitoPerToken,
  leggiInvito,
  leggiMembro,
  membroAttivoConEmail,
  sospendiAccessiScaduti,
  modificaMembership,
  revocaInvito,
  type InvitoPubblico,
  type Membro,
  type RigaInvito,
} from './persone.js';
export {
  aggiungiVersione,
  creaCategoria,
  creaDocumento,
  elencoCategorie,
  elencoDocumenti,
  esitoVersioneDocumento,
  leggiCategoria,
  leggiDocumento,
  leggiVersioneDocumento,
  modificaCategoria,
  modificaDocumento,
  versioniDocumento,
  type FiltriDocumentiDb,
  type RigaCategoria,
  type RigaDocumento,
  type RigaVersioneDocumento,
} from './documenti.js';
export {
  andamentoSede,
  totaliPeriodoSede,
  type TotaliPeriodo,
  type VoceAndamento,
  datiDashboard,
  type DatiDashboard,
} from './dashboard.js';
export {
  abbinaDispositivo,
  chiudiSessione,
  creaDispositivo,
  dispositivoPerToken,
  elencoDispositivi,
  esitoPin,
  impostaPin,
  leggiDispositivo,
  leggiSessioneDispositivo,
  operatoriSede,
  revocaDispositivo,
  sessioneSuDispositivo,
  toccaDispositivo,
  toccaSessione,
  type DispositivoAttivo,
  type RigaDispositivo,
} from './dispositivi.js';
export { sintesiCliente, type SintesiCliente } from './clienti.js';
export {
  overrideMembership,
  sostituisciOverride,
  type RigaOverride,
  type VoceOverride,
} from './permessi.js';
export {
  addettoDiUtente,
  elencoAddetti,
  leggiAddetto,
  nominaResponsabile,
  salvaAddetto,
  storicoResponsabili,
  type DatiAddettoDb,
  type RigaAddetto,
  type RigaResponsabile,
} from './addetti.js';
export {
  elencoRegole,
  eliminaRegola,
  leggiRegola,
  regolaPer,
  salvaRegola,
  type RigaRegolaNotifica,
  accodaNotifica,
  contaNonLette,
  notificheUtente,
  segnaLette,
  segnaSogliaAvvisata,
  attesaTentativoMinuti,
  disiscriviDigest,
  esitoInvio,
  impostazioniDigest,
  inviiDaFare,
  leggiDigest,
  notificheDigestCandidate,
  preferenzeUtente,
  salvaDigest,
  salvaPreferenze,
  segnaInDigest,
  TENTATIVI_INVIO_MAX,
  type NotificaDigest,
  type RigaDigest,
  type RigaPreferenza,
  smistaNotifiche,
  type NuovaNotifica,
  type RigaNotifica,
} from './notifiche.js';
export {
  creaVocePulizie,
  leggiVocePulizie,
  modificaVocePulizie,
  vociPianoPulizie,
  type RigaVocePulizie,
} from './piano-pulizie.js';
export {
  creaFornitore,
  elencoFornitori,
  leggiFornitore,
  modificaFornitore,
  type NuovoFornitoreDb,
  type RigaFornitore,
} from './fornitori.js';
export { eliminaAuthScadute, type EsitoPuliziaAuth } from './pulizia.js';
export { tenantDaElaborare } from './tenant-attivi.js';
export {
  hashCatenaAccessiA,
  hashCatenaAuditA,
  testaCatenaAccessi,
  testaCatenaAudit,
  type PuntoCatena,
} from './ancoraggio.js';
export {
  attrezzaturaDaQr,
  creaAttrezzatura,
  elencoAttrezzature,
  leggiAttrezzatura,
  modificaAttrezzatura,
  puntiDiAttrezzatura,
  type CampiAttrezzatura,
  type RigaAttrezzatura,
} from './attrezzature.js';
export {
  creaPianoManutenzione,
  inserisciIntervento,
  interventiAttrezzatura,
  leggiPianoManutenzione,
  modificaPianoManutenzione,
  pianiAttivi,
  pianiAttrezzatura,
  type RigaIntervento,
  type RigaPianoManutenzione,
} from './manutenzioni.js';
export {
  attestatoDiFile,
  creaAttestato,
  elencoAttestati,
  leggiAttestato,
  modificaAttestato,
  type CampiAttestato,
  type RigaAttestato,
} from './formazione.js';
export {
  creaProposte,
  gestisciProposte,
  leggiProposta,
  proposteAperte,
  type RigaProposta,
  aggiornaVersionePiano,
  copiaContenutoVersione,
  creaVersionePiano,
  impostaVersioneCorrente,
  creaPuntoCritico,
  eliminaPuntoCritico,
  modificaPuntoCritico,
  puntiCollegatiPerCodice,
  puntiCriticiVersione,
  puntoCriticoPerId,
  type CampiPuntoCritico,
  type RigaPuntoCritico,
  creaPericolo,
  eliminaPericolo,
  leggiMatrice,
  modificaPericolo,
  pericoliVersione,
  pericoloPerId,
  salvaMatrice,
  type RigaMatrice,
  type RigaPericolo,
  creaFase,
  creaPiano,
  creaSezione,
  eliminaFase,
  fasePerId,
  fasiVersione,
  impostaDiagramma,
  modificaFase,
  type RigaFase,
  elencoPiani,
  eliminaSezione,
  leggiPiano,
  leggiSezione,
  leggiVersionePiano,
  modificaSezione,
  modificaTitoloPiano,
  sezionePerId,
  sezioniVersione,
  versioniPiano,
  type RigaPiano,
  type RigaPianoSezione,
  type RigaPianoVersione,
} from './piano-haccp.js';
export {
  collegamentiDi,
  creaRiferimento,
  elencoRiferimenti,
  eliminaRiferimento,
  leggiRiferimento,
  modificaRiferimento,
  riferimentiDi,
  sostituisciCollegamenti,
  type CampiRiferimento,
  type RigaRiferimento,
} from './riferimenti.js';
export * as schema from './schema.js';
export {
  attestatiInScadenza,
  documentiInScadenza,
  manutenzioniInScadenza,
  type ScadenzaDaValutare,
} from './scadenze.js';
export {
  avviaExport,
  chiudiExportBloccati,
  liberaExportScaduti,
  completaExport,
  creaExport,
  elencoExport,
  erroreExport,
  inserisciFileGenerato,
  leggiExport,
  type RigaExport,
} from './export.js';
export { snapshotVersione, type SnapshotPiano as SnapshotPianoDb } from './piano-snapshot.js';
export {
  COLONNE_SEGRETE,
  fileDaEsportare,
  firmeDiUtente,
  registrazioniDiUtente,
  righeTabella,
  tabelleDelTenant,
  type TabellaTenant,
} from './export-completo.js';
export {
  creaDdt,
  elencoDdt,
  type RigaDdt,
  creaLotti,
  creaMateriaPrima,
  elencoLotti,
  elencoMateriePrime,
  leggiLotto,
  leggiMateriaPrima,
  modificaMateriaPrima,
  segnaLottoEsaurito,
  type RigaLotto,
  type RigaMateriaPrima,
} from './lotti.js';
export {
  aMonteDi,
  aValleDi,
  creaPreparazione,
  elencoPreparazioni,
  ingredientiDi,
  leggiPreparazione,
  prossimoLottoInterno,
  type PreparazioneCollegata,
  type RigaPreparazione,
} from './preparazioni.js';
export { riepilogoRegistri } from './ispezione.js';
export {
  aggiornaVerificaInterna,
  creaChecklistVerifica,
  creaVerificaInterna,
  elencoChecklistVerifica,
  elencoVerificheInterne,
  leggiChecklistVerifica,
  leggiVerificaInterna,
  modificaChecklistVerifica,
  verificheDelPeriodo,
  type RigaChecklistVerifica,
  type RigaVerificaInterna,
} from './verifiche.js';
export {
  creaModelloDocumento,
  elencoModelliDocumento,
  leggiModelloDocumento,
  modificaModelloDocumento,
  type RigaModelloDocumento,
} from './modelli-documento.js';
export {
  collegaDocumentoCompilazione,
  collegaExportCompilazione,
  compilazioniDelModello,
  creaCompilazione,
  leggiCompilazione,
  ultimaCompilazioneDelDocumento,
  type RigaCompilazione,
} from './compilazioni.js';
// ── corsia A ──
export * from './manuali.js';
// F-173: storico delle pulizie e sanificazioni per addetto.
export {
  addettiPulizie,
  contaStoricoPulizie,
  storicoPulizie,
  type FiltriStoricoPulizie,
} from './piano-pulizie.js';
export * from './dati-legali.js';
export * from './accesso-ispettore.js';
// F-229: preparazione al controllo.
export * from './preparazione-controllo.js';
export * from './strumenti.js';
export * from './analisi.js';
export * from './riesame.js';
export * from './procedure.js';
// F-246: ricerca globale.
export * from './ricerca.js';
// F-210: manuale di autocontrollo per tipologia di attività.
export * from './manuale-autocontrollo.js';
// Intestazione dei PDF (worker e anteprime dell'api).
export * from './intestazione-export.js';
export * from './planimetrie.js';
export * from './qualifica-fornitori.js';
// F-233: cultura della sicurezza alimentare.
export * from './cultura-sicurezza.js';
// F-241: scorta minima delle materie prime per sede.
export {
  elencoScorteMinime,
  eliminaScortaMinima,
  leggiScortaMinima,
  salvaScortaMinima,
  type RigaScortaMinima,
} from './lotti.js';
// F-242: stampe dell'etichetta del lotto di materia prima (dall'audit).
export { AZIONI_STAMPA_ETICHETTA_LOTTO, stampeEtichettaLotto } from './lotti.js';
// F-106: durate di conservazione e report «oltre il periodo».
export * from './conservazione.js';
// F-407: intervalli «valore poco plausibile» dell'azienda.
export * from './plausibilita.js';

// F-236: verifica in due passaggi con codice via email.
export {
  aggiornaSfidaCodiceEmail,
  azzeraCodiceEmailErrato,
  bloccoCodiceEmail,
  creaSfidaCodiceEmail,
  eliminaSfidaCodiceEmail,
  impostaRuoliVerificaEmail,
  leggiRuoliVerificaEmail,
  leggiSfidaCodiceEmail,
  registraCodiceEmailErrato,
  sbloccaCodiceEmail,
  verificaEmailRichiesta,
  type SfidaCodiceEmail,
  type SfidaCodiceLetta,
} from './codice-email.js';
export { importaRiferimenti, riferimentiDaCatalogo } from './riferimenti.js'; // F-105
// F-204: lotti di produzione con codice da formato configurabile.
export * from './lotti-produzione.js';
// F-205: clienti delle spedizioni e spedizioni dei lotti.
export * from './spedizioni.js';
// F-206: albero di tracciabilità e blocco dei lotti coinvolti.
export * from './tracciabilita.js';
export { bloccaLotto, leggiBloccoLotto, sbloccaLotto } from './lotti.js';
// F-240: codici lotto interni dei lotti ricevuti e codici delle materie prime.
export * from './codici-lotto-materie.js';
// F-244: registro di simulazioni, ritiri e richiami.
export * from './richiami.js';
// F-207: parametri del food cost e costo d'acquisto dei lotti.
export * from './food-cost.js';
// F-208: statistiche della sede su un periodo.
export * from './statistiche.js';
// F-209: tipi di emergenza, emergenze della sede e timeline.
export * from './emergenze.js';
// F-245: indicatori e lotti al giorno del cruscotto di produzione.
export * from './cruscotto-produzione.js';
// F-238: testo dei documenti scritti nel software.
export * from './testi-documento.js';
// F-249: avviso al consumatore e di revoca dei richiami.
export * from './avvisi-richiamo.js';
export {
  giroInizialeDaFare,
  modificaNomeUtente,
  segnaGiroIniziale,
  type NomeUtente,
} from './profilo.js';
// F-280: CSV e import dei fornitori.
export { tuttiIFornitori } from './fornitori.js';
// F-401: invii ripetuti e modifiche concorrenti.
export * from './idempotenza.js';
// F-436: verbali di visita.
export * from './verbali.js';
// ── fine corsia A ──
// ── corsia B ──
export {
  creaContaminazione,
  elencoContaminazioni,
  leggiContaminazione,
  modificaContaminazione,
  type CampiContaminazione,
  type RigaContaminazione,
} from './contaminazione.js';
export {
  etichettaPerToken,
  impostaEtichettaPubblica,
  leggiEtichettaProdotto,
  proposteStabilimento,
  salvaEtichettaProdotto,
  type CampiEtichettaProdotto,
  type RigaEtichettaProdotto,
} from './etichette.js';
export {
  elencoSchedeMaterie,
  leggiSchedaMateria,
  salvaSchedaMateria,
  type CampiMateriaPrimaScheda,
  type RigaMateriaPrimaScheda,
} from './materie-prime.js';
export {
  creaMenuAllergeni,
  elencoMenuAllergeni,
  leggiMenuAllergeni,
  modificaMenuAllergeni,
  salvaVociMenuAllergeni,
  vociMenuAllergeni,
  type RigaMenuAllergeni,
  type VoceMenuAllergeni,
} from './menu-allergeni.js';
export {
  bloccaComposizioni,
  bloccaNomiRicette,
  composizioneDi,
  creaRicetta,
  datiGrafoRicette,
  elencoRicette,
  grafoRicette,
  leggiRicetta,
  modificaRicetta,
  ricetteCheUsano,
  ricetteDellAlbero,
  salvaComposizione,
  type RigaRicetta,
  type RigaRicettaIngrediente,
} from './ricette.js';
export {
  elencoSchedeProdotto,
  leggiSchedaProdotto,
  salvaSchedaProdotto,
  type CampiRigaSchedaProdotto,
  type RigaSchedaProdotto,
} from './scheda-prodotto.js';
export {
  creaEtichettaInterna,
  elencoEtichetteInterne,
  leggiCampiEtichettaInterna,
  leggiDurataInterna,
  leggiEtichettaInterna,
  registrazioniAbbattimento,
  salvaCampiEtichettaInterna,
  salvaDurataInterna,
  type RigaDurataInterna,
  type RigaEtichettaInterna,
} from './etichette-interne.js';
export {
  leggiLayoutEtichetta,
  salvaLayoutEtichetta,
  type RigaLayoutEtichetta,
} from './layout-etichetta.js';
export {
  salvaTraduzioneMateria,
  salvaTraduzioneRicetta,
  traduzioniInLingua,
  type RigaTraduzioneEtichetta,
  type TestiTraduzione,
} from './traduzioni-etichetta.js';
export {
  creaFormatoStampa,
  elencoFormatiStampa,
  leggiFormatoStampa,
  modificaFormatoStampa,
  type RigaFormatoStampa,
} from './formati-stampa.js';
export {
  creaStampaEtichette,
  elencoStampeEtichette,
  leggiStampaEtichette,
  type RigaStampaEtichette,
} from './stampe-etichetta.js';
export {
  chiudiGiacenza,
  elencoGiacenze,
  giacenzeDaValutare,
  leggiGiacenza,
  leggiPreavvisoGiacenze,
  registraGiacenza,
  salvaPreavvisoGiacenze,
  segnaGiacenzaAvvisata,
  type RigaElencoGiacenze,
  type RigaGiacenza,
} from './giacenze.js';
export {
  eliminaSottoscrizionePush,
  esitoSottoscrizionePush,
  pianoTenant,
  salvaSottoscrizionePush,
  sottoscrizioniPush,
  type RigaSottoscrizionePush,
} from './push.js';
export * from './rifiuti.js';
export { organigramma, type Organigramma as DatiOrganigramma } from './organigramma.js';
export {
  adempimentiRegionali,
  creaAdempimentoRegionale,
  leggiAdempimentoRegionale,
  leggiRegione,
  modificaAdempimentoRegionale,
  salvaRegione,
  type RigaAdempimentoRegionale,
} from './regionale.js';
export {
  apriNonDisponibilita,
  cancellaNonDisponibilita,
  chiudiNonDisponibilita,
  leggiConservazioneIgiene,
  leggiNonDisponibilita,
  nonDisponibilitaInCorso,
  periodiNonDisponibilita,
  salvaConservazioneIgiene,
  type RigaNonDisponibilita,
} from './igiene-personale.js';
export * from './prodotti-pulizia.js';
// ── fine corsia B ──
