/**
 * Etichetta UE di prodotto (F-304, corsia B; docs/06): dati di etichetta di una ricetta di tipo
 * prodotto e anteprima composta (ingredienti in ordine di peso, allergeni evidenziati, QUID,
 * date, lotto, dichiarazione nutrizionale). Lettura come le ricette; scrittura con
 * `config_registri` in scrittura, come la composizione delle ricette. Ogni modifica va
 * nell'audit log. Il PDF è l'export `etichetta_prodotto`.
 * F-309: pagina pubblica (e-label) attivabile per prodotto, letta senza sessione da `/e?t=`
 * con i soli campi già in etichetta; nessun cookie né statistica delle visite.
 * F-310: bozza di etichetta per l'esportazione, calcolata e mai salvata (sola lettura).
 * Fonti: docs/ricerche/F-304-etichetta-ue.md, docs/ricerche/F-309-e-label.md,
 * docs/ricerche/F-310-etichette-export.md
 */
import {
  audit,
  salvaTraduzioneMateria,
  salvaTraduzioneRicetta,
  traduzioniInLingua,
  datiGrafoRicette,
  etichettaPerToken,
  impostaEtichettaPubblica,
  leggiEtichettaProdotto,
  leggiRicetta,
  proposteStabilimento,
  salvaEtichettaProdotto,
  withTenant,
  UTENTE_SISTEMA,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  can,
  completaDatiEtichetta,
  componiEtichetta,
  componiEtichettaExport,
  LINGUE_TRADUZIONE,
  pieno,
  schemaSalvaTraduzioni,
  schemaTraduzioniProdotto,
  traduzioniDaRighe,
  type LinguaEtichetta,
  type LinguaTraduzione,
  type TraduzioniProdotto,
  costruisciGrafo,
  erroreMercato,
  MERCATI_EXPORT,
  datiEtichettaDaRiga,
  etichettaPubblica,
  schemaDatiEtichetta,
  schemaErrore,
  schemaEtichettaExport,
  schemaEtichettaProdotto,
  schemaEtichettaPubblica,
  schemaStampaEtichetta,
  type DatiEtichetta,
  type EtichettaProdotto,
  type StampaEtichetta,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import QRCode from 'qrcode';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { Limitatore, type Limite } from '../sicurezza.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

/** Ricetta di tipo prodotto (404 se assente, 422 se semilavorato). */
export async function prodottoDaEtichettare(tx: Tx, ricettaId: string) {
  const r = await leggiRicetta(tx, ricettaId);
  if (!r) throw nonTrovato();
  if (r.tipo !== 'prodotto')
    throw new ErroreApi(422, 'NON_PRODOTTO', 'L’etichetta si compila solo per i prodotti');
  return r;
}

/** F-311: traduzioni dell'azienda nella lingua chiesta (nessuna per l'italiano). */
async function traduzioniPer(tx: Tx, lingua: LinguaEtichetta | undefined) {
  if (!lingua || lingua === 'it') return undefined;
  return traduzioniDaRighe(lingua, await traduzioniInLingua(tx, lingua));
}

/** F-311: materie prime e semilavorati dell'albero della ricetta, in ordine di visita. */
function vociAlbero(
  id: string,
  ricette: ReadonlyMap<
    string,
    { righe: readonly { materiaPrimaId: string | null; sottoRicettaId: string | null }[] }
  >,
): { id: string; tipo: 'materia' | 'semilavorato' }[] {
  const out: { id: string; tipo: 'materia' | 'semilavorato' }[] = [];
  const viste = new Set<string>([id]);
  const visita = (rid: string) => {
    for (const x of ricette.get(rid)?.righe ?? []) {
      const v = x.materiaPrimaId ?? x.sottoRicettaId;
      if (!v || viste.has(v)) continue;
      viste.add(v);
      out.push({ id: v, tipo: x.materiaPrimaId ? 'materia' : 'semilavorato' });
      if (x.sottoRicettaId) visita(x.sottoRicettaId);
    }
  };
  visita(id);
  return out;
}

/** F-311: traduzioni salvate per il prodotto e per le voci del suo albero. */
async function traduzioniProdotto(
  tx: Tx,
  ricettaId: string,
  lingua: LinguaTraduzione,
): Promise<TraduzioniProdotto> {
  const grafo = await datiGrafoRicette(tx);
  const g = costruisciGrafo(grafo);
  const t = traduzioniDaRighe(lingua, await traduzioniInLingua(tx, lingua));
  const it = datiEtichettaDaRiga(await leggiEtichettaProdotto(tx, ricettaId));
  const nomeIt = (v: { id: string; tipo: string }) =>
    (v.tipo === 'materia' ? g.materie.get(v.id)?.nome : g.ricette.get(v.id)?.nome) ?? '';
  const tr = t.ricette.get(ricettaId);
  return {
    lingua,
    testiIt: {
      nome: it.denominazione ?? g.ricette.get(ricettaId)?.nome ?? null,
      conservazione: it.conservazione,
      istruzioniUso: it.istruzioniUso,
    },
    ricetta: {
      nome: tr?.nome ?? null,
      conservazione: tr?.conservazione ?? null,
      istruzioniUso: tr?.istruzioniUso ?? null,
    },
    voci: vociAlbero(ricettaId, g.ricette).map((v) => ({
      ...v,
      nomeIt: nomeIt(v),
      nome: (v.tipo === 'materia' ? t.materie.get(v.id) : t.ricette.get(v.id)?.nome) ?? null,
    })),
  };
}

/** F-337: 422 se la lingua o il modello non vanno bene per il paese di vendita. */
export function richiediMercato(
  stampa: Pick<StampaEtichetta, 'mercato' | 'lingua' | 'formato'>,
): void {
  const errore = erroreMercato(stampa);
  if (errore === 'lingua')
    throw new ErroreApi(
      422,
      'LINGUA_NON_AMMESSA',
      'Per il Regno Unito l’etichetta è in inglese, per la Svizzera in italiano, tedesco o francese',
    );
  if (errore === 'formato')
    throw new ErroreApi(
      422,
      'FORMATO_NON_AMMESSO',
      'Il cartello dello sfuso e il peso variabile in euro valgono solo per l’Unione europea',
    );
}

const puoCompilare = (ctx: ContestoRichiesta) => can(ctx, 'config_registri', 'scrittura');

/** Dati salvati, righe selezionabili per il QUID e anteprima composta. */
export async function etichettaDi(
  tx: Tx,
  ricettaId: string,
  stampa: StampaEtichetta,
  /** F-335: chi compila vede gli indirizzi delle sue sedi da proporre. */
  conProposte: boolean,
  dati?: DatiEtichetta,
): Promise<EtichettaProdotto> {
  richiediMercato(stampa);
  const riga = await leggiEtichettaProdotto(tx, ricettaId);
  const d = dati ?? datiEtichettaDaRiga(riga);
  const grafo = await datiGrafoRicette(tx);
  const g = costruisciGrafo(grafo);
  const nomiMaterie = new Map(grafo.materie.map((m) => [m.id, m.nome]));
  const nomiRicette = new Map(grafo.ricette.map((r) => [r.id, r.nome]));
  const viste = new Set<string>();
  const righe: EtichettaProdotto['righe'] = [];
  for (const x of g.ricette.get(ricettaId)?.righe ?? []) {
    const id = x.materiaPrimaId ?? x.sottoRicettaId;
    if (!id || viste.has(id)) continue;
    viste.add(id);
    righe.push({
      id,
      nome: (x.materiaPrimaId ? nomiMaterie.get(id) : nomiRicette.get(id)) ?? '',
      tipo: x.materiaPrimaId ? 'materia' : 'semilavorato',
    });
  }
  return {
    ricettaId,
    dati: d,
    salvata: riga !== null,
    righe,
    proposte: conProposte
      ? await proposteStabilimento(tx)
      : { stabilimenti: [], riconoscimenti: [] },
    anteprima: componiEtichetta(
      ricettaId,
      g.ricette,
      g.materie,
      d,
      stampa,
      await traduzioniPer(tx, stampa.lingua),
    ),
    pubblica:
      riga?.tokenPubblico && riga.pubblicataIl
        ? { token: riga.tokenPubblico, dal: riga.pubblicataIl.toISOString() }
        : null,
  };
}

/** F-309: indirizzo della pagina pubblica nell'app web (aperto dal QR). */
export const urlEtichettaPubblica = (urlApp: string, token: string) =>
  `${urlApp.replace(/\/$/, '')}/e?t=${encodeURIComponent(token)}`;

export function rotteEtichette(
  istanza: FastifyInstance,
  { db, urlApp }: { db: Db; urlApp: string },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = z.object({ tenantId: z.uuid(), ricettaId: z.uuid() });

  app.get(
    '/ricette/:ricettaId/etichetta',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Dati di etichetta del prodotto e anteprima (lotto e data facoltativi)',
        security: [{ sessione: [] }],
        params: parametri,
        querystring: schemaStampaEtichetta,
        response: { 200: schemaEtichettaProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        return etichettaDi(tx, r.id, req.query, puoCompilare(ctx));
      });
    },
  );

  app.put(
    '/ricette/:ricettaId/etichetta',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Compila o aggiorna i dati di etichetta del prodotto',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaDatiEtichetta,
        response: { 200: schemaEtichettaProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      if ((b.marchioPaese ?? null) === null ? b.marchioNumero : !b.marchioNumero)
        throw new ErroreApi(
          422,
          'MARCHIO_INCOMPLETO',
          'Il marchio di identificazione vuole il paese e il numero',
        );
      if ((b.quantitaNetta === null) !== (b.unitaQuantita === null))
        throw new ErroreApi(
          422,
          'QUANTITA_INCOMPLETA',
          'La quantità netta va indicata con la sua unità',
        );
      if ((b.tipoData === null) !== (b.giorniDurata === null))
        throw new ErroreApi(
          422,
          'DATA_INCOMPLETA',
          'Il tipo di data va indicato con i giorni di durata',
        );
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        const prima = await leggiEtichettaProdotto(tx, r.id);
        const completi = completaDatiEtichetta(b, datiEtichettaDaRiga(prima));
        const attuale = await etichettaDi(tx, r.id, {}, true, completi);
        const ammessi = new Set(attuale.righe.map((x) => x.id));
        const quid = [...new Set(b.quid)];
        if (quid.some((id) => !ammessi.has(id)))
          throw new ErroreApi(
            422,
            'QUID_NON_VALIDO',
            'L’indicazione quantitativa vale solo per gli ingredienti della ricetta',
          );
        const salvata = await salvaEtichettaProdotto(tx, ctx.tenantId, r.id, {
          ...completi,
          quid,
          aggiornatoDa: ctx.userId,
        });
        const dopo = datiEtichettaDaRiga(salvata);
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'etichetta_prodotto',
          entitaId: salvata.id,
          prima: prima ? datiEtichettaDaRiga(prima) : undefined,
          dopo: { ricettaId: r.id, ...dopo },
        });
        return { ...attuale, dati: dopo, salvata: true };
      });
    },
  );

  app.post(
    '/ricette/:ricettaId/etichetta/pubblica',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Attiva (con un nuovo link) o disattiva la pagina pubblica del prodotto',
        security: [{ sessione: [] }],
        params: parametri,
        body: z.object({ attiva: z.boolean() }),
        response: { 200: schemaEtichettaProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        const prima = await leggiEtichettaProdotto(tx, r.id);
        if (!prima)
          throw new ErroreApi(
            422,
            'ETICHETTA_NON_SALVATA',
            'Salva i dati dell’etichetta prima di pubblicarla',
          );
        const dopo = await impostaEtichettaPubblica(tx, r.id, req.body.attiva);
        if (!dopo) throw nonTrovato();
        // Nell'audit solo lo stato e la data: il token è il link stesso.
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'etichetta_prodotto',
          entitaId: dopo.id,
          prima: { paginaPubblica: prima.tokenPubblico !== null },
          dopo: {
            ricettaId: r.id,
            paginaPubblica: req.body.attiva,
            ...(req.body.attiva && prima.tokenPubblico ? { linkRigenerato: true } : {}),
          },
        });
        return etichettaDi(tx, r.id, {}, true);
      });
    },
  );

  app.get(
    '/ricette/:ricettaId/etichetta/qr.svg',
    {
      schema: {
        tags: ['etichette'],
        summary: 'QR in SVG che apre la pagina pubblica del prodotto',
        security: [{ sessione: [] }],
        params: parametri,
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      const token = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        return (await leggiEtichettaProdotto(tx, r.id))?.tokenPubblico ?? null;
      });
      if (!token) throw nonTrovato();
      const svg = await QRCode.toString(urlEtichettaPubblica(urlApp, token), {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 4,
      });
      return reply.type('image/svg+xml').header('cache-control', 'no-store').send(svg);
    },
  );

  // F-311: traduzioni dei testi di etichetta del prodotto e delle sue voci.
  const queryLingua = z.object({ lingua: z.enum(LINGUE_TRADUZIONE) });
  app.get(
    '/ricette/:ricettaId/traduzioni',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Traduzioni dei testi di etichetta del prodotto in una lingua',
        security: [{ sessione: [] }],
        params: parametri,
        querystring: queryLingua,
        response: { 200: schemaTraduzioniProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        return traduzioniProdotto(tx, r.id, req.query.lingua);
      });
    },
  );

  app.put(
    '/ricette/:ricettaId/traduzioni',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Salva le traduzioni dei testi di etichetta del prodotto in una lingua',
        security: [{ sessione: [] }],
        params: parametri,
        querystring: queryLingua,
        body: schemaSalvaTraduzioni,
        response: { 200: schemaTraduzioniProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const { lingua } = req.query;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        const prima = await traduzioniProdotto(tx, r.id, lingua);
        const ammesse = new Map(prima.voci.map((v) => [v.id, v.tipo]));
        if (req.body.voci.some((v) => ammesse.get(v.id) !== v.tipo))
          throw new ErroreApi(
            422,
            'VOCE_NON_VALIDA',
            'Si traducono solo le materie prime e i semilavorati della ricetta',
          );
        const b = req.body.ricetta;
        await salvaTraduzioneRicetta(tx, ctx.tenantId, {
          lingua,
          ricettaId: r.id,
          nome: pieno(b.nome),
          conservazione: pieno(b.conservazione),
          istruzioniUso: pieno(b.istruzioniUso),
          aggiornatoDa: ctx.userId,
        });
        for (const v of req.body.voci) {
          const nome = pieno(v.nome);
          if (v.tipo === 'materia')
            await salvaTraduzioneMateria(tx, ctx.tenantId, {
              lingua,
              materiaPrimaId: v.id,
              nome,
              aggiornatoDa: ctx.userId,
            });
          else
            await salvaTraduzioneRicetta(tx, ctx.tenantId, {
              lingua,
              ricettaId: v.id,
              nome,
              aggiornatoDa: ctx.userId,
            });
        }
        const dopo = await traduzioniProdotto(tx, r.id, lingua);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'traduzione_etichetta',
          entitaId: r.id,
          prima: { lingua, ricetta: prima.ricetta, voci: prima.voci },
          dopo: { lingua, ricetta: dopo.ricetta, voci: dopo.voci },
        });
        return dopo;
      });
    },
  );

  // F-310: bozza di etichetta per l'esportazione (Stati Uniti, Canada, Australia-NZ).
  app.get(
    '/ricette/:ricettaId/etichetta-export',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Bozza di etichetta per l’esportazione (USA, Canada, Australia-NZ)',
        security: [{ sessione: [] }],
        params: parametri,
        querystring: z.object({ mercato: z.enum(MERCATI_EXPORT) }),
        response: { 200: schemaEtichettaExport, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        const dati = datiEtichettaDaRiga(await leggiEtichettaProdotto(tx, r.id));
        const g = costruisciGrafo(await datiGrafoRicette(tx));
        return componiEtichettaExport(r.id, g.ricette, g.materie, dati, req.query.mercato);
      });
    },
  );
}

/** Parametro tecnico di sicurezza (non normativo): letture della pagina pubblica per IP. */
const LIMITE_PUBBLICA: Limite = { massimo: 120, finestraSecondi: 60 };

/**
 * F-309: pagina pubblica dell'etichetta, senza sessione. Risponde 404 per un token assente,
 * disattivato o rigenerato (stesso messaggio: non si distingue). Nessun audit delle visite.
 */
export function rotteEtichettePubbliche(
  istanza: FastifyInstance,
  { db, limitatore = new Limitatore() }: { db: Db; limitatore?: Limitatore },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  // F-314: token nella query, non nel percorso: i log tengono il percorso e tolgono la query.
  app.get(
    '/e',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Pagina pubblica del prodotto (e-label): solo le informazioni dell’etichetta',
        querystring: z.object({ t: z.string().regex(/^[0-9a-f]{64}$/) }),
        response: { 200: schemaEtichettaPubblica, 404: schemaErrore, 429: schemaErrore },
      },
    },
    async (req, reply) => {
      const attesa = limitatore.consuma(`e-label:${req.ip}`, LIMITE_PUBBLICA);
      if (attesa !== null) {
        void reply.header('retry-after', String(attesa));
        throw new ErroreApi(429, 'TROPPE_RICHIESTE', 'Troppe richieste, riprova più tardi');
      }
      const trovata = await etichettaPerToken(db, req.query.t);
      if (!trovata) throw new ErroreApi(404, 'NON_TROVATO', 'Pagina non disponibile');
      const ctx = { tenantId: trovata.tenantId, userId: UTENTE_SISTEMA, sedi: '*' as const };
      const pubblica = await withTenant(db, ctx, async (tx) => {
        const dati = datiEtichettaDaRiga(await leggiEtichettaProdotto(tx, trovata.ricettaId));
        const g = costruisciGrafo(await datiGrafoRicette(tx));
        const comp = (formato: 'completo' | 'minima') =>
          componiEtichetta(trovata.ricettaId, g.ricette, g.materie, dati, { formato });
        return etichettaPubblica(comp('completo'), comp('minima'));
      });
      void reply.header('cache-control', 'no-store');
      return pubblica;
    },
  );
}
