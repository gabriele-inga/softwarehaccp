/**
 * Qualifica fornitori (F-232, sblocca F-101; docs/06). Ricerca e scelte:
 * docs/ricerche/F-232-qualifica-fornitori.md.
 *
 * - Configurazione dell'azienda (`anagrafica` in scrittura): qualifica attiva o no, tipi di
 *   fornitore, stato «con riserva», azione al ricevimento (avviso di default, blocco
 *   motivabile), soglia NC per proporre un riesame, intervallo e preavviso di rivalutazione.
 *   Nessun default: senza configurazione la qualifica è spenta.
 * - Catalogo dei criteri (si/no, punteggio su scala decisa dall'azienda, documento richiesto di
 *   una categoria). Il modello di esempio («prassi, non obbligo») si carica solo su richiesta e
 *   nasce disattivato.
 * - Scheda del fornitore: stato, criteri applicabili, documenti richiesti (presenti, in
 *   scadenza, scaduti, mancanti), documenti, storico delle valutazioni e delle NC.
 * - Valutazione: ogni cambio di stato ha motivazione obbligatoria, fotografia degli esiti e
 *   audit; lo stato del fornitore cambia solo da qui.
 */
import {
  audit,
  creaCriterioQualifica,
  creaValutazioneFornitore,
  documentiDeiFornitori,
  elencoCategorie,
  elencoCriteriQualifica,
  leggiConfigQualifica,
  leggiCriterioQualifica,
  leggiFornitore,
  modificaCriterioQualifica,
  modificaFornitore,
  ncDelFornitore,
  nomiUtenti,
  salvaConfigQualifica,
  valutazioniFornitore,
  withTenant,
  type Db,
  type RigaCriterioQualifica,
  type RigaFornitore,
  type RigaValutazioneFornitore,
  type Tx,
} from '@haccp/db';
import {
  CRITERI_QUALIFICA_ESEMPIO,
  TIPI_FORNITORE_ESEMPIO,
  can,
  criteriApplicabili,
  dataLocale,
  problemaCriterio,
  prossimaRivalutazione,
  riesameConsigliato,
  schemaCriterioQualifica,
  schemaDatiConfigurazioneQualifica,
  schemaDatiCriterio,
  schemaErrore,
  schemaEsitoCriterio,
  schemaEsitoEsempio,
  schemaImpostazioniQualifica,
  schemaModificaCriterio,
  schemaNuovaValutazione,
  schemaParametriTenant,
  schemaSchedaQualifica,
  schemaValutazioneFornitore,
  statoDocumentoRichiesto,
  statoQualificaPubblico,
  statoScadenza,
  verificaValutazione,
  STATI_QUALIFICA,
  type CriterioQualifica,
  type EsitoCriterio,
  type SchedaQualifica,
  type StatoQualifica,
  type ValutazioneFornitore,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { categorieVisibili } from '../documenti/rotte.js';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { configurazioneQualifica } from './configurazione.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const parametriFornitore = z.object({ tenantId: z.uuid(), fornitoreId: z.uuid() });
const parametriCriterio = z.object({ tenantId: z.uuid(), criterioId: z.uuid() });

const statoValido = (s: string | null): StatoQualifica | null =>
  (STATI_QUALIFICA as readonly string[]).includes(s ?? '') ? (s as StatoQualifica) : null;

function criterioPubblico(c: RigaCriterioQualifica, categoria: string | null): CriterioQualifica {
  return {
    id: c.id,
    nome: c.nome,
    descrizione: c.descrizione,
    tipoRisposta: c.tipoRisposta as CriterioQualifica['tipoRisposta'],
    punteggioMax: c.punteggioMax,
    categoriaDocumento: c.categoriaDocumentoId
      ? { id: c.categoriaDocumentoId, nome: categoria ?? '' }
      : null,
    obbligatorio: c.obbligatorio,
    tipiFornitore: c.tipiFornitore,
    fonte: c.fonte,
    esempio: c.esempio,
    attivo: c.attivo,
    ordine: c.ordine,
  };
}

async function criteriPubblici(tx: Tx): Promise<CriterioQualifica[]> {
  return (await elencoCriteriQualifica(tx)).map((r) => criterioPubblico(r.criterio, r.categoria));
}

function valutazionePubblica(
  v: RigaValutazioneFornitore,
  nomi: Map<string, string>,
): ValutazioneFornitore {
  const esiti = z.array(schemaEsitoCriterio).safeParse(v.esiti);
  return {
    id: v.id,
    statoPrecedente: statoValido(v.statoPrecedente),
    stato: statoValido(v.stato) ?? 'da_valutare',
    motivazione: v.motivazione,
    esiti: esiti.success ? esiti.data : [],
    ncPeriodo: v.ncPeriodo,
    prossimaRivalutazioneIl: v.prossimaRivalutazioneIl,
    valutatoDa: nomi.get(v.valutatoDa) ?? null,
    valutatoIl: v.valutatoIl.toISOString(),
  };
}

/** Documenti del fornitore e stato dei documenti richiesti dai criteri applicabili. */
async function documentiFornitore(
  tx: Tx,
  ctx: ContestoRichiesta,
  fornitoreId: string,
  applicabili: readonly CriterioQualifica[],
) {
  const oggi = dataLocale(new Date());
  const tutti = (await documentiDeiFornitori(tx, fornitoreId)).map((d) => ({
    ...d,
    statoScadenza: statoScadenza(d.scadenza, d.preavvisoGiorni, oggi),
  }));
  const richiesti = applicabili.flatMap((c) =>
    c.tipoRisposta === 'documento' && c.categoriaDocumento
      ? [
          {
            criterioId: c.id,
            nome: c.nome,
            obbligatorio: c.obbligatorio,
            categoria: c.categoriaDocumento,
            stato: statoDocumentoRichiesto(
              tutti
                .filter((d) => d.categoriaId === c.categoriaDocumento?.id)
                .map((d) => d.statoScadenza),
            ),
          },
        ]
      : [],
  );
  // L'elenco dei documenti solo a chi legge l'archivio (e nelle categorie che può vedere).
  const visibili = can(ctx, 'documenti', 'lettura')
    ? new Set(categorieVisibili(ctx, await elencoCategorie(tx)).map((c) => c.id))
    : new Set<string>();
  const documenti = tutti
    .filter((d) => visibili.has(d.categoriaId))
    .map((d) => ({
      id: d.id,
      titolo: d.titolo,
      categoria: { id: d.categoriaId, nome: d.categoria },
      scadenza: d.scadenza,
      statoScadenza: d.statoScadenza,
    }));
  return { richiesti, documenti };
}

async function schedaFornitore(
  tx: Tx,
  ctx: ContestoRichiesta,
  f: RigaFornitore,
): Promise<SchedaQualifica> {
  const configurazione = configurazioneQualifica(await leggiConfigQualifica(tx));
  const applicabili = criteriApplicabili(await criteriPubblici(tx), f.tipo);
  const { richiesti, documenti } = await documentiFornitore(tx, ctx, f.id, applicabili);
  const valutazioni = await valutazioniFornitore(tx, f.id);
  const nomi = await nomiUtenti(
    tx,
    valutazioni.map((v) => v.valutatoDa),
  );
  const nc = await ncDelFornitore(tx, f.id);
  const ultima = valutazioni[0]?.valutatoIl ?? null;
  const ncDallUltima = nc.filter((x) => !ultima || x.rilevataIl > ultima).length;
  return {
    fornitoreId: f.id,
    configurazione,
    stato: statoQualificaPubblico(configurazione, f.statoQualifica),
    statoIl: configurazione.attiva ? (f.statoQualificaIl?.toISOString() ?? null) : null,
    prossimaRivalutazioneIl: configurazione.attiva ? f.prossimaRivalutazioneIl : null,
    criteri: applicabili,
    documentiRichiesti: richiesti,
    documenti,
    valutazioni: valutazioni.map((v) => valutazionePubblica(v, nomi)),
    nc: nc.map((x) => ({
      id: x.id,
      codice: x.codice,
      titolo: x.titolo,
      stato: x.stato as SchedaQualifica['nc'][number]['stato'],
      sedeId: x.sedeId,
      rilevataIl: x.rilevataIl.toISOString(),
    })),
    ncDallUltimaValutazione: ncDallUltima,
    riesameConsigliato:
      configurazione.attiva && riesameConsigliato(configurazione.sogliaNcRiesame, ncDallUltima),
    modificabile: can(ctx, 'anagrafica', 'scrittura'),
  };
}

/** Categoria documento attiva (per i criteri "documento"). */
async function verificaCategoria(tx: Tx, id: string | null | undefined) {
  if (!id) return;
  const c = (await elencoCategorie(tx)).find((x) => x.id === id);
  if (!c?.attiva) throw new ErroreApi(422, 'CATEGORIA_NON_VALIDA', 'Categoria non valida');
}

const MESSAGGI_VALUTAZIONE: Record<string, string> = {
  qualifica_spenta: 'La qualifica dei fornitori non è attiva',
  con_riserva_disattivato: 'Lo stato «con riserva» non è in uso',
  criterio_sconosciuto: 'Criterio inesistente o non applicabile a questo fornitore',
  punteggio_fuori_scala: 'Punteggio fuori dalla scala del criterio',
  tipo_risposta: 'Risposta non adatta al tipo del criterio',
  obbligatori_non_soddisfatti: 'Criteri obbligatori non soddisfatti',
};

export function rotteQualificaFornitori(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/qualifica-fornitori',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Qualifica fornitori: configurazione e catalogo dei criteri',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaImpostazioniQualifica, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        configurazione: configurazioneQualifica(await leggiConfigQualifica(tx)),
        criteri: await criteriPubblici(tx),
      }));
    },
  );

  app.patch(
    '/qualifica-fornitori',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Configura la qualifica fornitori (nessun valore predefinito)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiConfigurazioneQualifica,
        response: { 200: schemaImpostazioniQualifica, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = configurazioneQualifica(await leggiConfigQualifica(tx));
        const dopo = configurazioneQualifica(
          await salvaConfigQualifica(tx, ctx.tenantId, {
            ...(b.attiva !== undefined ? { attiva: b.attiva } : {}),
            ...(b.tipiFornitore !== undefined ? { tipiFornitore: b.tipiFornitore } : {}),
            ...(b.conRiserva !== undefined ? { conRiserva: b.conRiserva } : {}),
            ...(b.azioneRicevimento !== undefined
              ? { azioneRicevimento: b.azioneRicevimento }
              : {}),
            ...(b.sogliaNcRiesame !== undefined ? { sogliaNcRiesame: b.sogliaNcRiesame } : {}),
            ...(b.rivalutazioneIntervallo !== undefined
              ? { rivalutazioneIntervallo: b.rivalutazioneIntervallo }
              : {}),
            ...(b.preavvisoRivalutazioneGiorni !== undefined
              ? { preavvisoRivalutazioneGiorni: b.preavvisoRivalutazioneGiorni }
              : {}),
          }),
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'qualifica_fornitori_config',
          entitaId: ctx.tenantId,
          prima,
          dopo,
        });
        return { configurazione: dopo, criteri: await criteriPubblici(tx) };
      });
    },
  );

  app.post(
    '/qualifica-fornitori/criteri',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Nuovo criterio di qualifica',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiCriterio,
        response: { 201: schemaCriterioQualifica, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const c = await withTenant(db, contestoDb(ctx), async (tx) => {
        await verificaCategoria(tx, b.tipoRisposta === 'documento' ? b.categoriaDocumentoId : null);
        const nuovo = await creaCriterioQualifica(tx, {
          tenantId: ctx.tenantId,
          nome: b.nome,
          descrizione: b.descrizione ?? null,
          tipoRisposta: b.tipoRisposta,
          punteggioMax: b.tipoRisposta === 'punteggio' ? (b.punteggioMax ?? null) : null,
          categoriaDocumentoId:
            b.tipoRisposta === 'documento' ? (b.categoriaDocumentoId ?? null) : null,
          obbligatorio: b.obbligatorio ?? false,
          tipiFornitore: b.tipiFornitore ?? [],
          fonte: b.fonte ?? null,
          attivo: b.attivo ?? true,
          ordine: b.ordine ?? 0,
        });
        const [pub] = (await criteriPubblici(tx)).filter((x) => x.id === nuovo.id);
        if (!pub) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'criterio_qualifica',
          entitaId: nuovo.id,
          dopo: pub,
        });
        return pub;
      });
      return reply.code(201).send(c);
    },
  );

  app.patch(
    '/qualifica-fornitori/criteri/:criterioId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Modifica, attiva o disattiva un criterio di qualifica',
        security: [{ sessione: [] }],
        params: parametriCriterio,
        body: schemaModificaCriterio,
        response: { 200: schemaCriterioQualifica, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiCriterioQualifica(tx, req.params.criterioId);
        if (!r) throw nonTrovato();
        const prima = (await criteriPubblici(tx)).find((x) => x.id === r.id);
        const tipoRisposta =
          b.tipoRisposta ?? (r.tipoRisposta as CriterioQualifica['tipoRisposta']);
        const punteggioMax =
          tipoRisposta !== 'punteggio'
            ? null
            : b.punteggioMax !== undefined
              ? b.punteggioMax
              : r.punteggioMax;
        const categoriaDocumentoId =
          tipoRisposta !== 'documento'
            ? null
            : b.categoriaDocumentoId !== undefined
              ? b.categoriaDocumentoId
              : r.categoriaDocumentoId;
        const problema = problemaCriterio({ tipoRisposta, punteggioMax, categoriaDocumentoId });
        if (problema)
          throw new ErroreApi(
            422,
            'CRITERIO_NON_VALIDO',
            problema === 'categoria'
              ? 'Scegli la categoria del documento richiesto'
              : 'Indica la scala del punteggio',
          );
        if (categoriaDocumentoId !== r.categoriaDocumentoId)
          await verificaCategoria(tx, categoriaDocumentoId);
        await modificaCriterioQualifica(tx, r.id, {
          tipoRisposta,
          punteggioMax,
          categoriaDocumentoId,
          ...(b.nome !== undefined ? { nome: b.nome } : {}),
          ...(b.descrizione !== undefined ? { descrizione: b.descrizione } : {}),
          ...(b.obbligatorio !== undefined ? { obbligatorio: b.obbligatorio } : {}),
          ...(b.tipiFornitore !== undefined ? { tipiFornitore: b.tipiFornitore } : {}),
          ...(b.fonte !== undefined ? { fonte: b.fonte } : {}),
          ...(b.attivo !== undefined ? { attivo: b.attivo } : {}),
          ...(b.ordine !== undefined ? { ordine: b.ordine } : {}),
        });
        const dopo = (await criteriPubblici(tx)).find((x) => x.id === r.id);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'criterio_qualifica',
          entitaId: r.id,
          ...(prima ? { prima } : {}),
          dopo,
        });
        return dopo;
      });
    },
  );

  app.post(
    '/qualifica-fornitori/criteri/esempio',
    {
      schema: {
        tags: ['anagrafica'],
        summary:
          'Carica il modello di esempio (prassi, non obbligo): criteri disattivati e tipi di fornitore',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaEsitoEsempio, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const esistenti = new Set((await criteriPubblici(tx)).map((c) => c.nome));
        let creati = 0;
        for (const [i, e] of CRITERI_QUALIFICA_ESEMPIO.entries()) {
          if (esistenti.has(e.nome)) continue;
          // Esempio: nasce disattivato, senza obbligatorietà né punteggio.
          const c = await creaCriterioQualifica(tx, {
            tenantId: ctx.tenantId,
            nome: e.nome,
            descrizione: e.descrizione,
            tipoRisposta: 'si_no',
            punteggioMax: null,
            categoriaDocumentoId: null,
            obbligatorio: false,
            tipiFornitore: [],
            fonte: e.fonte,
            esempio: true,
            attivo: false,
            ordine: (i + 1) * 10,
          });
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'criterio_qualifica',
            entitaId: c.id,
            dopo: { nome: c.nome, esempio: true, attivo: false },
          });
          creati++;
        }
        const config = configurazioneQualifica(await leggiConfigQualifica(tx));
        if (config.tipiFornitore.length === 0) {
          await salvaConfigQualifica(tx, ctx.tenantId, {
            tipiFornitore: [...TIPI_FORNITORE_ESEMPIO],
          });
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'qualifica_fornitori_config',
            entitaId: ctx.tenantId,
            prima: { tipiFornitore: [] },
            dopo: { tipiFornitore: [...TIPI_FORNITORE_ESEMPIO] },
          });
        }
        return { creati };
      });
    },
  );

  app.get(
    '/fornitori/:fornitoreId/qualifica',
    {
      schema: {
        tags: ['anagrafica'],
        summary:
          'Scheda di qualifica: stato, criteri, documenti richiesti, valutazioni e NC del fornitore',
        security: [{ sessione: [] }],
        params: parametriFornitore,
        response: { 200: schemaSchedaQualifica, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await leggiFornitore(tx, req.params.fornitoreId);
        if (!f) throw nonTrovato();
        return schedaFornitore(tx, ctx, f);
      });
    },
  );

  app.post(
    '/fornitori/:fornitoreId/valutazioni',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Valuta il fornitore: nuovo stato con motivazione ed esiti dei criteri',
        security: [{ sessione: [] }],
        params: parametriFornitore,
        body: schemaNuovaValutazione,
        response: { 201: schemaValutazioneFornitore, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const v = await withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await leggiFornitore(tx, req.params.fornitoreId);
        if (!f) throw nonTrovato();
        const configurazione = configurazioneQualifica(await leggiConfigQualifica(tx));
        if (!configurazione.attiva)
          throw new ErroreApi(
            409,
            'QUALIFICA_NON_ATTIVA',
            'La qualifica dei fornitori non è attiva',
          );
        const applicabili = criteriApplicabili(await criteriPubblici(tx), f.tipo);
        const { richiesti } = await documentiFornitore(tx, ctx, f.id, applicabili);
        const risposte = new Map((b.esiti ?? []).map((e) => [e.criterioId, e]));
        const ammessi = new Set(applicabili.map((c) => c.id));
        const estraneo = [...risposte.keys()].find((id) => !ammessi.has(id));
        if (estraneo)
          throw new ErroreApi(
            422,
            'VALUTAZIONE_NON_VALIDA',
            'Criterio inesistente o non applicabile a questo fornitore',
          );
        // Fotografia degli esiti: i documenti li calcola il server, gli altri dalle risposte.
        const esiti: EsitoCriterio[] = applicabili.map((c) => ({
          criterioId: c.id,
          nome: c.nome,
          tipoRisposta: c.tipoRisposta,
          punteggioMax: c.punteggioMax,
          obbligatorio: c.obbligatorio,
          valore:
            c.tipoRisposta === 'documento'
              ? (richiesti.find((d) => d.criterioId === c.id)?.stato ?? 'mancante')
              : (risposte.get(c.id)?.valore ?? null),
          nota: risposte.get(c.id)?.nota ?? null,
        }));
        const problema = verificaValutazione({
          configurazione,
          stato: b.stato,
          criteri: applicabili,
          esiti,
        });
        if (problema) {
          throw new ErroreApi(
            422,
            problema.codice === 'obbligatori_non_soddisfatti'
              ? 'CRITERI_OBBLIGATORI'
              : 'VALUTAZIONE_NON_VALIDA',
            MESSAGGI_VALUTAZIONE[problema.codice] ?? 'Valutazione non valida',
            problema,
          );
        }
        const precedenti = await valutazioniFornitore(tx, f.id);
        const ultima = precedenti[0]?.valutatoIl ?? null;
        const ncPeriodo = (await ncDelFornitore(tx, f.id, ultima)).length;
        const prossima = prossimaRivalutazione({
          oggi: dataLocale(new Date()),
          stato: b.stato,
          indicata: b.prossimaRivalutazioneIl,
          intervallo: configurazione.rivalutazioneIntervallo,
        });
        const statoPrecedente = statoQualificaPubblico(configurazione, f.statoQualifica);
        const nuova = await creaValutazioneFornitore(tx, {
          tenantId: ctx.tenantId,
          fornitoreId: f.id,
          statoPrecedente,
          stato: b.stato,
          motivazione: b.motivazione,
          esiti,
          ncPeriodo,
          prossimaRivalutazioneIl: prossima,
          valutatoDa: ctx.userId,
        });
        await modificaFornitore(tx, f.id, {
          statoQualifica: b.stato,
          statoQualificaIl: nuova.valutatoIl,
          prossimaRivalutazioneIl: prossima,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'valuta',
          entitaTipo: 'fornitore',
          entitaId: f.id,
          prima: {
            statoQualifica: statoPrecedente,
            prossimaRivalutazioneIl: f.prossimaRivalutazioneIl,
          },
          dopo: {
            statoQualifica: b.stato,
            prossimaRivalutazioneIl: prossima,
            valutazioneId: nuova.id,
            esiti: esiti.map((e) => ({ criterio: e.nome, valore: e.valore })),
            ncPeriodo,
          },
          motivo: b.motivazione,
        });
        return valutazionePubblica(nuova, await nomiUtenti(tx, [ctx.userId]));
      });
      return reply.code(201).send(v);
    },
  );
}
