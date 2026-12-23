import {
  HEADER_ANTI_CSRF,
  schemaInfoLegali,
  type JobScansione,
  type SubResponsabile,
  type TracciatoErrori,
} from '@haccp/shared';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { rotteAuth, type DipendenzeAuth } from './auth/rotte.js';
import { rotteAzienda, rotteCreazioneAzienda } from './azienda/rotte.js';
import { creaGestoreErrori, gestoreNonTrovato, inviaErrore } from './errori.js';
import { registraRequestId, rotteSalute } from './osservabilita.js';
import { registraIntestazioni, registraLimitiAccesso } from './sicurezza.js';
import { rotteAudit } from './audit/rotte.js';
import { rotteCalendario } from './calendario/rotte.js';
import { rotteIspezione } from './ispezione/rotte.js';
import { rotteReport } from './report/rotte.js';
import { rotteVerifiche } from './verifiche/rotte.js';
import { rottePreparazioni } from './lotti/preparazioni.js';
import { rotteLotti } from './lotti/rotte.js';
import { rotteExport, type AccodaExport } from './export/rotte.js';
import type { ArchivioFile } from './file/archivio.js';
import { PERCORSO_FILE_LOCALI, type ArchivioLocale } from './file/archivio-locale.js';
import { rotteFile } from './file/rotte.js';
import type { AccodaEmail } from './auth/auth.js';
import { rotteDashboard } from './dashboard/rotte.js';
import { rotteCompilazioni } from './documenti/compilazioni.js';
import { rotteModelliDocumento } from './documenti/modelli.js';
import { rotteDocumenti } from './documenti/rotte.js';
import { rotteAddetti } from './addetti/rotte.js';
import { rotteConsulente } from './consulente/rotte.js';
import { rotteDispositivo, rotteDispositiviTenant } from './dispositivi/rotte.js';
import { rotteFornitori } from './fornitori/rotte.js';
import { rottePianoPulizie } from './registri/piano-pulizie.js';
import { rotteInfestanti } from './registri/infestanti.js';
import { rotteManutenzioni } from './attrezzature/manutenzioni.js';
import { rotteFormazione } from './formazione/rotte.js';
import { rotteFasi } from './piano/fasi.js';
import { rottePericoli } from './piano/pericoli.js';
import { rottePuntiCritici } from './piano/punti-critici.js';
import { rotteRevisioni } from './piano/revisioni.js';
import { rotteProposte } from './piano/proposte.js';
import { rotteRiferimenti } from './piano/riferimenti.js';
import { rottePianoHaccp } from './piano/rotte.js';
import { rotteAttrezzature } from './attrezzature/rotte.js';
import { rotteQr } from './registri/qr.js';
import { rotteNotifiche } from './notifiche/rotte.js';
import { rottePreferenzeNotifiche } from './notifiche/preferenze.js';
import { rotteDatiPersonali } from './persone/dati-personali.js';
import { rotteRegoleNotifica } from './notifiche/regole.js';
import { rotteFirme } from './firme/rotte.js';
import { rotteAccettazioneInviti, rottePersone } from './persone/rotte.js';
import { rotteGravita } from './nc/gravita.js';
import { rotteNc } from './nc/rotte.js';
import { rotteModelli } from './registri/modelli.js';
import { rottePunti } from './registri/punti.js';
import { rotteRegistrazioni } from './registri/registrazioni.js';
import { rotteSedi } from './sedi/rotte.js';
import { registraDocumentazione, usaSchemiZod } from './schemi.js';
import { ambitoTenant } from './tenant/ambito.js';
// ── corsia A ──
import { rotteManuali } from './manuali/rotte.js';
import { rotteDatiLegali } from './dati-legali/rotte.js';
import {
  rotteAccessoIspettorePubbliche,
  rotteAccessoIspettoreTenant,
} from './accesso-ispettore/rotte.js';
import { rottePreparazioneControllo } from './preparazione/rotte.js';
import { rotteStrumenti } from './strumenti/rotte.js';
import { rotteRiesame } from './riesame/rotte.js';
import { rotteVerificaAccesso } from './azienda/verifica-accesso.js';
import { rotteAnalisi } from './analisi/rotte.js';
import { rotteProcedure } from './procedure/rotte.js';
import { rotteRicerca } from './ricerca/rotte.js';
import { rotteQuestionarioPiano } from './piano/questionario.js';
import { rotteManualeAutocontrollo } from './manuali/autocontrollo.js';
import { rotteLottiProduzione } from './lotti/produzione.js';
import { rotteSpedizioni } from './spedizioni/rotte.js';
import { rotteTracciabilita } from './lotti/tracciabilita.js';
import { rotteRichiami } from './lotti/richiami.js';
import { rotteAvvisiRichiamo } from './lotti/avvisi-richiamo.js';
import { rotteFoodCost } from './lotti/food-cost.js';
import { rotteStatistiche } from './lotti/statistiche.js';
import { rotteEmergenze } from './emergenze/rotte.js';
import { rotteCruscottoProduzione } from './lotti/cruscotto.js';
import { rotteTestiDocumento } from './testi/rotte.js';
import { rottePlanimetrie } from './planimetrie/rotte.js';
import { rotteQualificaFornitori } from './qualifica-fornitori/rotte.js';
import { rotteCultura } from './cultura/rotte.js';
import { rotteScorte } from './lotti/scorte.js';
import { rotteEtichettaLotto } from './lotti/etichetta.js';
import { rotteConservazione } from './conservazione/rotte.js';
import { rottePlausibilita } from './plausibilita/rotte.js';
import { rotteVerbali } from './verbali/rotte.js';

// ── fine corsia A ──
// ── corsia B ──
import { rotteMenuAllergeni } from './allergeni/menu.js';
import { rotteAllergeni } from './allergeni/rotte.js';
import { rotteContaminazione } from './contaminazione/rotte.js';
import { rotteLayoutEtichetta } from './etichette/layout.js';
import { rotteBancaDati } from './banca-dati/ciqual.js';
import { rotteFormatiStampa } from './etichette/formati.js';
import { rotteGiacenze } from './giacenze/rotte.js';
import { rottePush } from './push/rotte.js';
import { rotteRifiuti } from './rifiuti/rotte.js';
import { rotteOrganigramma } from './organigramma/rotte.js';
import { rotteRegionale } from './regionale/rotte.js';
import { rotteIgienePersonale } from './igiene/rotte.js';
import { rotteStampeEtichette } from './etichette/stampe.js';
import { rotteEtichette, rotteEtichettePubbliche } from './etichette/rotte.js';
import { rotteMateriePrime } from './materie-prime/rotte.js';
import { rotteCsvRicette } from './ricette/csv.js';
import { rotteRicette } from './ricette/rotte.js';
import { rotteEtichetteInterne } from './ricette/etichette-interne.js';
import { rotteSchedaProdotto } from './ricette/scheda-prodotto.js';
import { rotteProdottiPulizia } from './pulizie/prodotti.js';
// ── fine corsia B ──

export { HEADER_ANTI_CSRF };

/** Dimensione massima di default di un file: parametro tecnico, non un valore HACCP. */
export const DIMENSIONE_MAX_FILE_DEFAULT = 20 * 1024 * 1024;

export interface OpzioniApp extends DipendenzeAuth {
  /** F-012: storage dei file (S3; in memoria nei test). */
  archivio: ArchivioFile | ArchivioLocale;
  dimensioneMaxFile?: number;
  fastify?: FastifyServerOptions;
  /** OpenAPI e interfaccia su `/api/docs`: solo in sviluppo/staging (docs/06). */
  documentazione?: boolean;
  /** F-020: accodamento delle email (inviti). Senza, gli inviti si creano ma non si spediscono. */
  accodaEmail?: AccodaEmail;
  /** F-036: indirizzo dell'app web (per i QR delle etichette). */
  urlApp?: string;
  /** F-076: accodamento della generazione di un PDF (senza: la richiesta resta in coda). */
  accodaExport?: AccodaExport;
  /** F-100: accoda la scansione antivirus di un file confermato (assente = antivirus spento). */
  accodaScansione?: (job: JobScansione) => Promise<void>;
  /** F-082: limiti di frequenza e blocco degli account sulle rotte di accesso (default attivi). */
  limitiAccesso?: boolean;
  /** F-410: login falliti da un indirizzo prima di fermarlo (default in `sicurezza.ts`). */
  loginFallitiPerIp?: number;
  /** F-082: header HSTS (solo dietro HTTPS, in produzione). */
  hsts?: boolean;
  /** F-015: errori imprevisti (500) inviati a Sentry/GlitchTip; senza, solo nel log. */
  tracciatoErrori?: TracciatoErrori;
  /** F-083: sub-responsabili mostrati nell'informativa privacy (pubblici). */
  subResponsabili?: SubResponsabile[];
  /** F-069: smistamento immediato delle notifiche di un tenant (dopo il commit). */
  smistaNotifiche?: (tenantId: string) => Promise<void>;
  /** F-094: chiave pubblica VAPID (assente = notifiche push non configurate). */
  chiavePubblicaPush?: string;
  /** F-092: battito del worker in `/ready` (assente = non controllato). */
  battitoWorker?: () => Promise<boolean>;
}

const archivioConRotte = (a: ArchivioFile | ArchivioLocale): a is ArchivioLocale => 'rotte' in a;

const METODI_MUTAZIONE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Crea l'istanza Fastify senza metterla in ascolto (usata da main e dai test con `inject`). */
export function buildApp({
  fastify,
  documentazione = false,
  archivio,
  dimensioneMaxFile = DIMENSIONE_MAX_FILE_DEFAULT,
  accodaEmail = () => Promise.resolve(),
  urlApp = 'http://localhost:5173',
  smistaNotifiche = () => Promise.resolve(),
  accodaExport = () => Promise.resolve(),
  subResponsabili = [],
  tracciatoErrori,
  limitiAccesso = true,
  loginFallitiPerIp,
  accodaScansione,
  hsts = false,
  chiavePubblicaPush,
  battitoWorker,
  ...dipendenze
}: OpzioniApp): FastifyInstance {
  const app = Fastify(fastify);
  app.setErrorHandler(
    creaGestoreErrori(
      tracciatoErrori &&
        ((e, req) => {
          const ctx = req.ctx ?? null;
          void tracciatoErrori.cattura(e, {
            componente: 'api',
            requestId: req.id,
            ...(ctx ? { tenantId: ctx.tenantId, userId: ctx.userId } : {}),
          });
        }),
    ),
  );
  // Verifica di sicurezza 2026-12-20: un indirizzo inesistente risponde nello stesso formato di
  // errore del resto dell'app, senza ripetere il percorso richiesto (al posto del 404 di Fastify).
  app.setNotFoundHandler(gestoreNonTrovato);
  registraRequestId(app);
  registraIntestazioni(app, { hsts });
  if (limitiAccesso) {
    registraLimitiAccesso(app, undefined, loginFallitiPerIp ? { loginFallitiPerIp } : {});
  }
  rotteSalute(app, { db: dipendenze.db, archivio, battitoWorker });
  usaSchemiZod(app);
  if (documentazione) registraDocumentazione(app);

  // Header obbligatorio sulle mutazioni (docs/06): un form di un altro sito non può impostarlo.
  app.addHook('onRequest', async (req, reply) => {
    if (
      METODI_MUTAZIONE.has(req.method) &&
      req.headers[HEADER_ANTI_CSRF.nome] !== HEADER_ANTI_CSRF.valore &&
      // F-134: il PUT del file sullo storage locale è protetto dalla firma dell'URL (come S3).
      !(archivioConRotte(archivio) && req.url.startsWith(PERCORSO_FILE_LOCALI))
    ) {
      return inviaErrore(reply, 403, 'CSRF', 'Richiesta non consentita');
    }
  });

  app.register(
    (api, _opts, fatto) => {
      api.get('/ping', { schema: { hide: true } }, () => ({ ok: true }));
      // F-083: informazioni legali pubbliche (senza sessione), per le pagine privacy e termini.
      api.withTypeProvider<ZodTypeProvider>().get(
        '/info/legali',
        {
          schema: {
            tags: ['info'],
            summary: 'Sub-responsabili del trattamento configurati per l’installazione',
            response: { 200: schemaInfoLegali },
          },
        },
        () => ({ subResponsabili }),
      );
      rotteAuth(api, { ...dipendenze, accodaEmail });
      rotteConsulente(api, dipendenze);
      rottePreferenzeNotifiche(api, dipendenze);
      rotteDatiPersonali(api, dipendenze);
      rotteDispositivo(api, dipendenze);
      // F-172 (corsia A): vista dell'organo di controllo senza account, token nell'header.
      rotteAccessoIspettorePubbliche(api, { db: dipendenze.db, archivio, limiti: limitiAccesso });
      if (archivioConRotte(archivio)) archivio.rotte(api);
      // Rotte dei moduli aziendali: si aggiungono qui dentro, mai fuori da `/t/:tenantId`.
      rotteCreazioneAzienda(api, dipendenze);
      rotteAccettazioneInviti(api, dipendenze);
      // ── corsia B ──
      // F-309: pagina pubblica dell'etichetta (e-label), senza sessione e fuori dal tenant.
      rotteEtichettePubbliche(api, dipendenze);
      // F-094: iscrizione alle notifiche push dal profilo (globale per l'utente).
      rottePush(api, { ...dipendenze, chiavePubblicaPush });
      // ── fine corsia B ──
      ambitoTenant(api, dipendenze, (t) => {
        rotteAzienda(t, dipendenze);
        rotteSedi(t, dipendenze);
        rotteModelli(t, dipendenze);
        rottePunti(t, dipendenze);
        rotteRegistrazioni(t, { db: dipendenze.db, smistaNotifiche });
        rotteGravita(t, dipendenze);
        rotteNc(t, dipendenze);
        rotteFirme(t, dipendenze);
        rotteDocumenti(t, dipendenze);
        rotteFornitori(t, dipendenze);
        rotteAddetti(t, dipendenze);
        rotteDispositiviTenant(t, dipendenze);
        rottePianoPulizie(t, dipendenze);
        rotteInfestanti(t, { db: dipendenze.db, archivio });
        rotteAttrezzature(t, dipendenze);
        rotteManutenzioni(t, dipendenze);
        rotteFormazione(t, dipendenze);
        rottePianoHaccp(t, dipendenze);
        rotteRiferimenti(t, dipendenze);
        rotteFasi(t, dipendenze);
        rottePericoli(t, dipendenze);
        rottePuntiCritici(t, dipendenze);
        rotteRevisioni(t, dipendenze);
        rotteProposte(t, dipendenze);
        rotteQr(t, { db: dipendenze.db, urlApp });
        rotteNotifiche(t, dipendenze);
        rotteRegoleNotifica(t, dipendenze);
        rotteDashboard(t, dipendenze);
        rottePersone(t, { db: dipendenze.db, accodaEmail });
        rotteFile(t, { db: dipendenze.db, archivio, dimensioneMaxFile, accodaScansione });
        // `limiti` (verifica 2026-12-20): freno per utente autenticato sulle esportazioni/PDF,
        // attivo con gli altri limiti di frequenza (spento nei test, come i limiti di accesso).
        rotteExport(t, { db: dipendenze.db, archivio, accodaExport, limiti: limitiAccesso });
        rotteAudit(t, dipendenze);
        rotteLotti(t, dipendenze);
        rottePreparazioni(t, dipendenze);
        rotteIspezione(t, dipendenze);
        rotteCalendario(t, dipendenze);
        rotteVerifiche(t, dipendenze);
        rotteReport(t, dipendenze);
        rotteModelliDocumento(t, dipendenze);
        rotteCompilazioni(t, { db: dipendenze.db, accodaExport });
        // ── corsia A ──
        rotteManuali(t, dipendenze);
        rotteDatiLegali(t, dipendenze);
        rotteAccessoIspettoreTenant(t, { db: dipendenze.db, urlApp, accodaExport });
        rottePreparazioneControllo(t, dipendenze); // F-229
        rotteStrumenti(t, dipendenze);
        rotteRiesame(t, dipendenze);
        rotteVerificaAccesso(t, dipendenze); // F-236
        rotteAnalisi(t, dipendenze); // F-222
        rotteProcedure(t, dipendenze); // F-231
        rotteRicerca(t, dipendenze); // F-246
        rotteQuestionarioPiano(t, dipendenze); // F-153
        rotteManualeAutocontrollo(t, { db: dipendenze.db, accodaExport, archivio }); // F-210
        rotteLottiProduzione(t, dipendenze); // F-204
        rotteSpedizioni(t, dipendenze); // F-205
        rotteTracciabilita(t, dipendenze); // F-206
        rotteRichiami(t, dipendenze); // F-244
        rotteAvvisiRichiamo(t, dipendenze); // F-249
        rotteFoodCost(t, dipendenze); // F-207
        rotteStatistiche(t, dipendenze); // F-208
        rotteEmergenze(t, dipendenze); // F-209
        rotteCruscottoProduzione(t, dipendenze); // F-245
        rotteTestiDocumento(t, { db: dipendenze.db, archivio }); // F-238, F-251
        rottePlanimetrie(t, { db: dipendenze.db, archivio }); // F-226
        rotteQualificaFornitori(t, dipendenze); // F-232
        rotteCultura(t, dipendenze); // F-233
        rotteScorte(t, dipendenze);
        rotteEtichettaLotto(t, { db: dipendenze.db, urlApp });
        rotteConservazione(t, dipendenze); // F-106
        rottePlausibilita(t, dipendenze); // F-407
        rotteVerbali(t, dipendenze); // F-436

        // ── fine corsia A ──
        // ── corsia B ──
        rotteAllergeni(t, dipendenze);
        rotteMenuAllergeni(t, dipendenze);
        rotteContaminazione(t, dipendenze);
        rotteSchedaProdotto(t, dipendenze);
        rotteEtichetteInterne(t, dipendenze);
        rotteGiacenze(t, dipendenze);
        rotteLayoutEtichetta(t, dipendenze);
        rotteBancaDati(t);
        rotteFormatiStampa(t, dipendenze);
        rotteStampeEtichette(t, { db: dipendenze.db, archivio, accodaExport });
        rotteEtichette(t, { db: dipendenze.db, urlApp });
        rotteMateriePrime(t, dipendenze);
        rotteRicette(t, dipendenze);
        rotteCsvRicette(t, dipendenze);
        rotteRifiuti(t, dipendenze);
        rotteOrganigramma(t, dipendenze);
        rotteRegionale(t, dipendenze);
        rotteIgienePersonale(t, { db: dipendenze.db, smistaNotifiche });
        rotteProdottiPulizia(t, dipendenze);
        // ── fine corsia B ──
      });
      fatto();
    },
    { prefix: '/api/v1' },
  );

  return app;
}
