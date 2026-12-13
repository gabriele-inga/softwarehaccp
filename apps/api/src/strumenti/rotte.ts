/**
 * Strumenti di misura (F-221, docs/06): anagrafica per sede collegabile a un'attrezzatura,
 * tarature e verifiche con esito sulla tolleranza configurata dall'azienda (nessun default),
 * certificati allegati (file della funzionalità manutenzioni, già passati dall'antivirus),
 * prossima verifica calcolata dall'intervallo dello strumento. Strumento fuori tolleranza o con
 * la verifica scaduta ⇒ avviso e NC (alla registrazione della verifica o dalla scheda).
 * Permessi: lettura come le attrezzature; anagrafica con `config_registri` o `manutenzioni`
 * in gestione; verifiche con `manutenzioni` in scrittura; NC con `nc` in scrittura.
 */
import {
  audit,
  creaStrumento,
  elencoStrumenti,
  inserisciVerificaStrumento,
  leggiAttrezzatura,
  leggiFile,
  leggiSede,
  leggiStrumento,
  modificaStrumento,
  verificheStrumento,
  withTenant,
  type Db,
  type RigaVerificaStrumento,
  type StrumentoConAttrezzatura,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  prossimaData,
  schemaDatiStrumento,
  schemaElencoStrumenti,
  schemaErrore,
  schemaFiltriStrumenti,
  schemaFrequenzaManutenzione,
  schemaModificaStrumento,
  schemaNuovaVerificaStrumento,
  schemaParametriSede,
  schemaParametriStrumento,
  schemaSchedaStrumento,
  schemaStrumento,
  schemaVerificaStrumento,
  statoStrumento,
  strumentoDaVerificare,
  valutaVerifica,
  type Scadenza,
  type Strumento,
  type StrumentoCompilazione,
  type TipoStrumento,
  type VerificaStrumento,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { puoLeggereAttrezzature } from '../attrezzature/rotte.js';
import { ErroreApi } from '../errori.js';
import { apriNc } from '../nc/servizio.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

const intervalloDi = (v: unknown) => (v === null ? null : schemaFrequenzaManutenzione.parse(v));

export function strumentoPubblico(s: StrumentoConAttrezzatura, oggi: string): Strumento {
  return {
    id: s.id,
    sedeId: s.sedeId,
    attrezzaturaId: s.attrezzaturaId,
    attrezzatura: s.attrezzatura,
    nome: s.nome,
    tipo: s.tipo as TipoStrumento,
    codice: s.codice,
    marcaModello: s.marcaModello,
    unitaMisura: s.unitaMisura,
    tolleranza: s.tolleranza,
    intervallo: intervalloDi(s.intervallo),
    prossimaVerificaIl: s.prossimaVerificaIl,
    preavvisoGiorni: s.preavvisoGiorni,
    ultimaVerificaIl: s.ultimaVerificaIl,
    ultimoEsito: s.ultimoEsito as Strumento['ultimoEsito'],
    stato: statoStrumento(s, oggi),
    attivo: s.attivo,
  };
}

export const verificaPubblica = (v: RigaVerificaStrumento): VerificaStrumento => ({
  id: v.id,
  strumentoId: v.strumentoId,
  tipo: v.tipo as VerificaStrumento['tipo'],
  eseguitaIl: v.eseguitaIl,
  eseguitaDaTesto: v.eseguitaDaTesto,
  valoreRiferimento: v.valoreRiferimento,
  valoreLetto: v.valoreLetto,
  scostamento: v.scostamento,
  tolleranza: v.tolleranza,
  esito: v.esito as VerificaStrumento['esito'],
  note: v.note,
  certificati: v.certificati,
  ncId: v.ncId,
});

/** Campi confrontati per l'audit delle modifiche. */
const CAMPI = [
  'nome',
  'tipo',
  'attrezzaturaId',
  'codice',
  'marcaModello',
  'unitaMisura',
  'tolleranza',
  'intervallo',
  'prossimaVerificaIl',
  'preavvisoGiorni',
  'attivo',
] as const;

function richiediLettura(ctx: ContestoRichiesta, sedeId: string) {
  if (!puoLeggereAttrezzature(ctx, sedeId)) richiedi(ctx, 'manutenzioni', 'lettura', sedeId);
}

/** L'anagrafica è configurazione: registri o manutenzioni in gestione. */
function richiediGestione(ctx: ContestoRichiesta, sedeId: string) {
  if (!can(ctx, 'config_registri', 'gestione', sedeId))
    richiedi(ctx, 'manutenzioni', 'gestione', sedeId);
}

async function strumentoOppure404(tx: Tx, id: string, sedeId: string) {
  const s = await leggiStrumento(tx, id);
  if (s?.sedeId !== sedeId) throw nonTrovato();
  return s;
}

async function controllaAttrezzatura(
  tx: Tx,
  attrezzaturaId: string | null | undefined,
  sedeId: string,
) {
  if (attrezzaturaId && !(await leggiAttrezzatura(tx, attrezzaturaId, sedeId))) {
    throw new ErroreApi(422, 'ATTREZZATURA_NON_VALIDA', 'L’attrezzatura non appartiene alla sede');
  }
}

/** Strumenti attivi della sede proposti nella compilazione dei controlli (F-221). */
export async function strumentiPerCompilazione(
  tx: Tx,
  sedeId: string,
): Promise<StrumentoCompilazione[]> {
  const oggi = dataLocale(new Date());
  return (await elencoStrumenti(tx, { sedeId, soloAttivi: true })).map((s) => ({
    id: s.id,
    nome: s.nome,
    stato: statoStrumento(s, oggi),
  }));
}

/** Lo strumento indicato in una registrazione è attivo e della sede (422 altrimenti). */
export async function controllaStrumentoRegistrazione(
  tx: Tx,
  strumentoId: string,
  sedeId: string,
  /** Nelle correzioni resta ammesso quello della versione corretta, anche se disattivato. */
  ammesso?: string | null,
) {
  if (strumentoId === ammesso) return;
  const s = await leggiStrumento(tx, strumentoId);
  if (s?.sedeId !== sedeId || !s.attivo) {
    throw new ErroreApi(
      422,
      'STRUMENTO_NON_VALIDO',
      'Strumento di misura inesistente, disattivato o di un’altra sede',
    );
  }
}

/** Prossime verifiche nel preavviso o scadute (o tutte, per il calendario), per chi le vede. */
export async function scadenzeStrumenti(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  tutte = false,
): Promise<Scadenza[]> {
  const oggi = dataLocale(new Date());
  const righe = await elencoStrumenti(tx, { sedeId: sede, soloAttivi: true });
  return righe.flatMap((s) => {
    if (!s.prossimaVerificaIl || !puoLeggereAttrezzature(ctx, s.sedeId)) return [];
    const stato = statoStrumento({ ...s, ultimoEsito: null }, oggi);
    const mostra =
      stato === 'in_scadenza' || stato === 'scaduto' || (tutte && stato === 'in_corso');
    return mostra
      ? [
          {
            tipo: 'strumento' as const,
            id: s.id,
            titolo: s.nome,
            sedeId: s.sedeId,
            scadenza: s.prossimaVerificaIl,
            stato: stato === 'in_corso' ? ('valido' as const) : stato,
          },
        ]
      : [];
  });
}

export function rotteStrumenti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/strumenti',
    {
      schema: {
        tags: ['strumenti'],
        summary: 'Strumenti di misura della sede (anche di una sola attrezzatura)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriStrumenti,
        response: { 200: schemaElencoStrumenti, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediLettura(ctx, sedeId);
      const oggi = dataLocale(new Date());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const righe = await elencoStrumenti(tx, {
          sedeId,
          attrezzaturaId: req.query.attrezzatura,
        });
        return { strumenti: righe.map((s) => strumentoPubblico(s, oggi)) };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/strumenti',
    {
      schema: {
        tags: ['strumenti'],
        summary: 'Nuovo strumento di misura (tolleranza e intervallo configurati, nessun default)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiStrumento,
        response: { 201: schemaStrumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediGestione(ctx, sedeId);
      const b = req.body;
      const oggi = dataLocale(new Date());
      const creato = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaAttrezzatura(tx, b.attrezzaturaId, sedeId);
        const riga = await creaStrumento(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          attrezzaturaId: b.attrezzaturaId ?? null,
          nome: b.nome,
          tipo: b.tipo,
          codice: b.codice ?? null,
          marcaModello: b.marcaModello ?? null,
          unitaMisura: b.unitaMisura ?? null,
          tolleranza: b.tolleranza ?? null,
          intervallo: b.intervallo ?? null,
          prossimaVerificaIl: b.prossimaVerificaIl ?? null,
          preavvisoGiorni: b.preavvisoGiorni ?? null,
        });
        const s = strumentoPubblico(
          (await leggiStrumento(tx, riga.id)) ?? { ...riga, attrezzatura: null },
          oggi,
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'strumento_misura',
          entitaId: s.id,
          sedeId,
          dopo: Object.fromEntries(CAMPI.map((k) => [k, s[k]])),
        });
        return s;
      });
      return reply.code(201).send(creato);
    },
  );

  app.get(
    '/sedi/:sedeId/strumenti/:strumentoId',
    {
      schema: {
        tags: ['strumenti'],
        summary: 'Scheda dello strumento con lo storico di tarature e verifiche',
        security: [{ sessione: [] }],
        params: schemaParametriStrumento,
        response: { 200: schemaSchedaStrumento, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, strumentoId } = req.params;
      richiediLettura(ctx, sedeId);
      const oggi = dataLocale(new Date());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await strumentoOppure404(tx, strumentoId, sedeId);
        return {
          ...strumentoPubblico(s, oggi),
          verifiche: (await verificheStrumento(tx, s.id)).map(verificaPubblica),
        };
      });
    },
  );

  app.patch(
    '/sedi/:sedeId/strumenti/:strumentoId',
    {
      schema: {
        tags: ['strumenti'],
        summary: 'Modifica, configura o disattiva uno strumento di misura',
        security: [{ sessione: [] }],
        params: schemaParametriStrumento,
        body: schemaModificaStrumento,
        response: { 200: schemaStrumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, strumentoId } = req.params;
      richiediGestione(ctx, sedeId);
      const b = req.body;
      const oggi = dataLocale(new Date());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await strumentoOppure404(tx, strumentoId, sedeId);
        await controllaAttrezzatura(tx, b.attrezzaturaId, sedeId);
        const campi = Object.fromEntries(
          Object.entries(b).filter(([, v]) => v !== undefined),
        ) as Partial<typeof b>;
        await modificaStrumento(tx, strumentoId, campi);
        const aggiornato = await leggiStrumento(tx, strumentoId);
        if (!aggiornato) throw nonTrovato();
        const [prima, dopo] = [
          strumentoPubblico(attuale, oggi),
          strumentoPubblico(aggiornato, oggi),
        ];
        const cambiati = CAMPI.filter((k) => JSON.stringify(prima[k]) !== JSON.stringify(dopo[k]));
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'strumento_misura',
            entitaId: strumentoId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
          });
        }
        return dopo;
      });
    },
  );

  app.post(
    '/sedi/:sedeId/strumenti/:strumentoId/verifiche',
    {
      schema: {
        tags: ['strumenti'],
        summary:
          'Registra una taratura o verifica (esito sulla tolleranza dello strumento, prossima data)',
        security: [{ sessione: [] }],
        params: schemaParametriStrumento,
        body: schemaNuovaVerificaStrumento,
        response: { 201: schemaVerificaStrumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, strumentoId } = req.params;
      richiedi(ctx, 'manutenzioni', 'scrittura', sedeId);
      const b = req.body;
      if (b.apriNc) richiedi(ctx, 'nc', 'scrittura', sedeId);
      const oggi = dataLocale(new Date());
      if (b.eseguitaIl > oggi) {
        throw new ErroreApi(422, 'DATA_NEL_FUTURO', 'La data della verifica è nel futuro');
      }
      const verifica = await withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await strumentoOppure404(tx, strumentoId, sedeId);
        if (!s.attivo) {
          throw new ErroreApi(422, 'STRUMENTO_DISATTIVATO', 'Lo strumento è disattivato');
        }
        const calcolo = valutaVerifica(b.valoreRiferimento, b.valoreLetto, s.tolleranza);
        const esito = calcolo.esito ?? b.esito;
        if (!esito) {
          throw new ErroreApi(
            422,
            'ESITO_OBBLIGATORIO',
            'Indica l’esito: senza tolleranza configurata o senza valori non si può calcolare',
          );
        }
        if (b.apriNc && esito !== 'fuori_tolleranza') {
          throw new ErroreApi(
            422,
            'NC_NON_PREVISTA',
            'La non conformità si apre solo con esito fuori tolleranza',
          );
        }
        for (const fileId of b.certificati ?? []) {
          const f = await leggiFile(tx, fileId);
          if (f?.stato !== 'caricato' || f.funzionalita !== 'manutenzioni' || f.sedeId !== sedeId) {
            throw new ErroreApi(
              422,
              'ALLEGATO_NON_VALIDO',
              'Certificato non caricato o di un’altra sede',
            );
          }
        }
        const nc = b.apriNc
          ? await apriNc(tx, ctx, {
              sedeId,
              origine: 'manuale',
              titolo: `${s.nome}: strumento fuori tolleranza`,
              descrizione:
                [
                  calcolo.scostamento === null
                    ? null
                    : `Scostamento ${String(calcolo.scostamento)}${s.unitaMisura ? ` ${s.unitaMisura}` : ''}` +
                      (s.tolleranza === null ? '' : ` (tolleranza ±${String(s.tolleranza)})`),
                  b.note,
                ]
                  .filter(Boolean)
                  .join(' — ') || null,
              rilevataIl: new Date(`${b.eseguitaIl}T12:00:00Z`),
            })
          : null;
        const riga = await inserisciVerificaStrumento(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          strumentoId: s.id,
          tipo: b.tipo,
          eseguitaIl: b.eseguitaIl,
          eseguitaDaTesto: b.eseguitaDaTesto,
          valoreRiferimento: b.valoreRiferimento ?? null,
          valoreLetto: b.valoreLetto ?? null,
          scostamento: calcolo.scostamento,
          tolleranza: s.tolleranza,
          esito,
          note: b.note ?? null,
          certificati: b.certificati ?? [],
          ncId: nc?.id ?? null,
          registratoDa: ctx.userId,
        });
        const pubblica = verificaPubblica(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'verifica_strumento',
          entitaId: riga.id,
          sedeId,
          dopo: { ...pubblica },
        });
        // Solo la verifica più recente aggiorna il riepilogo e la prossima scadenza.
        if (!s.ultimaVerificaIl || b.eseguitaIl >= s.ultimaVerificaIl) {
          const intervallo = intervalloDi(s.intervallo);
          const campi = {
            ultimaVerificaIl: b.eseguitaIl,
            ultimoEsito: esito,
            ...(intervallo ? { prossimaVerificaIl: prossimaData(b.eseguitaIl, intervallo) } : {}),
          };
          await modificaStrumento(tx, s.id, campi);
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'strumento_misura',
            entitaId: s.id,
            sedeId,
            prima: {
              ultimaVerificaIl: s.ultimaVerificaIl,
              ultimoEsito: s.ultimoEsito,
              prossimaVerificaIl: s.prossimaVerificaIl,
            },
            dopo: { ...campi, verificaId: riga.id },
          });
        }
        return pubblica;
      });
      return reply.code(201).send(verifica);
    },
  );

  // Strumento con la verifica scaduta o fuori tolleranza: NC dalla scheda.
  app.post(
    '/sedi/:sedeId/strumenti/:strumentoId/nc',
    {
      schema: {
        tags: ['strumenti'],
        summary: 'Apre una non conformità per uno strumento scaduto o fuori tolleranza',
        security: [{ sessione: [] }],
        params: schemaParametriStrumento,
        response: { 201: z.object({ ncId: z.uuid() }), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, strumentoId } = req.params;
      richiediLettura(ctx, sedeId);
      richiedi(ctx, 'nc', 'scrittura', sedeId);
      const ncId = await withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await strumentoOppure404(tx, strumentoId, sedeId);
        const stato = statoStrumento(s, dataLocale(new Date()));
        if (!s.attivo || !strumentoDaVerificare(stato)) {
          throw new ErroreApi(
            422,
            'STRUMENTO_IN_CORSO',
            'La NC si apre per strumenti scaduti o fuori tolleranza',
          );
        }
        const nc = await apriNc(tx, ctx, {
          sedeId,
          origine: 'manuale',
          titolo:
            stato === 'scaduto'
              ? `${s.nome}: verifica dello strumento scaduta`
              : `${s.nome}: strumento fuori tolleranza`,
          descrizione:
            stato === 'scaduto' && s.prossimaVerificaIl
              ? `Verifica prevista entro il ${s.prossimaVerificaIl.split('-').reverse().join('/')}`
              : null,
          rilevataIl: new Date(),
        });
        if (!nc) throw new Error('NC non aperta');
        return nc.id;
      });
      return reply.code(201).send({ ncId });
    },
  );
}
