/**
 * Addetti e Responsabile HACCP (F-019, docs/05): anagrafica del personale con sedi e utente
 * collegato facoltativo, storico dei Responsabili HACCP aziendali o per sede. Lettura e scrittura
 * con `anagrafica`; chi vede solo alcune sedi vede gli addetti senza sede o di una sua sede e
 * assegna solo le proprie sedi.
 */
import {
  addettoDiUtente,
  audit,
  elencoAddetti,
  elencoSedi,
  leggiAddetto,
  leggiSede,
  membriAttivi,
  nominaResponsabile,
  nomiUtenti,
  salvaAddetto,
  storicoResponsabili,
  withTenant,
  type Db,
  type RigaAddetto,
  type RigaResponsabile,
  type Tx,
} from '@haccp/db';
import {
  analizzaCsvTabella,
  can,
  chiaveAddettoCsv,
  COLONNE_CSV_ADDETTI,
  dataTesto,
  preparaAddettoCsv,
  schemaAddettoCsv,
  schemaEsitoImportCsv,
  schemaRichiestaImportCsv,
  siNoTesto,
  schemaAddetto,
  schemaDatiAddetto,
  schemaElencoAddetti,
  schemaErrore,
  schemaFiltriAddetti,
  schemaNominaResponsabile,
  schemaParametriTenant,
  schemaResponsabileHaccp,
  type Addetto,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import { applicaImportCsv, LIMITE_CORPO_IMPORT } from '../importa-csv.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const parametriAddetto = z.object({ tenantId: z.uuid(), addettoId: z.uuid() });
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const visibile = (ctx: ContestoRichiesta, a: RigaAddetto) =>
  ctx.sedi === '*' || a.sedi.length === 0 || a.sedi.some((s) => ctx.sedi.includes(s));

async function pubblici(tx: Tx, righe: RigaAddetto[]): Promise<Addetto[]> {
  const nomi = await nomiUtenti(
    tx,
    righe.flatMap((r) => (r.utenteId ? [r.utenteId] : [])),
  );
  return righe.map((r) => ({
    id: r.id,
    nome: r.nome,
    cognome: r.cognome,
    mansione: r.mansione,
    sedi: r.sedi,
    utente: r.utenteId ? { id: r.utenteId, nome: nomi.get(r.utenteId) ?? '' } : null,
    attivo: r.attivo,
    dataCessazione: r.dataCessazione,
  }));
}

const fotografia = (a: RigaAddetto) => ({
  nome: a.nome,
  cognome: a.cognome,
  mansione: a.mansione,
  sedi: a.sedi,
  utenteId: a.utenteId,
  attivo: a.attivo,
  dataCessazione: a.dataCessazione,
});

function responsabilePubblico(r: RigaResponsabile, addetti: RigaAddetto[]) {
  const a = addetti.find((x) => x.id === r.addettoId);
  return {
    id: r.id,
    sedeId: r.sedeId,
    addetto: { id: r.addettoId, nome: a ? `${a.nome} ${a.cognome}` : '' },
    dal: r.dal,
    al: r.al,
  };
}

export function rotteAddetti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** Sedi assegnabili: tutte nell'ambito e con la scrittura dell'anagrafica. */
  async function controllaSedi(tx: Tx, ctx: ContestoRichiesta, sedi: readonly string[]) {
    for (const s of sedi) {
      if (!(await leggiSede(tx, s))) throw nonTrovato();
      richiedi(ctx, 'anagrafica', 'scrittura', s);
    }
  }

  async function controllaUtente(
    tx: Tx,
    ctx: ContestoRichiesta,
    utenteId: string | null | undefined,
    addettoId: string | null,
  ) {
    if (!utenteId) return;
    if (!(await membriAttivi(tx, ctx.tenantId, [utenteId])).has(utenteId)) {
      throw new ErroreApi(422, 'UTENTE_NON_VALIDO', 'L’utente non è un membro attivo dell’azienda');
    }
    const gia = await addettoDiUtente(tx, utenteId);
    if (gia && gia.id !== addettoId) {
      throw new ErroreApi(
        409,
        'UTENTE_GIA_COLLEGATO',
        'L’utente è già collegato a un altro addetto',
      );
    }
  }

  app.get(
    '/addetti',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Addetti (solo attivi, salvo `tutti`) e storico dei Responsabili HACCP',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriAddetti,
        response: { 200: schemaElencoAddetti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const tutti = await elencoAddetti(tx, {});
        const elenco = (
          await elencoAddetti(tx, { q: req.query.q, soloAttivi: !req.query.tutti })
        ).filter((a) => visibile(ctx, a));
        return {
          addetti: await pubblici(tx, elenco),
          responsabili: (await storicoResponsabili(tx)).map((r) => responsabilePubblico(r, tutti)),
        };
      });
    },
  );

  app.get(
    '/addetti.csv',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Elenco CSV degli addetti (anche i cessati), reimportabile',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        const sedi = new Map((await elencoSedi(tx, true)).map((s) => [s.id, s.nome]));
        const addetti = await pubblici(
          tx,
          (await elencoAddetti(tx, {})).filter((a) => visibile(ctx, a)),
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'addetto',
          dopo: { formato: 'csv', righe: addetti.length },
        });
        return addetti.map((a) => [
          a.nome,
          a.cognome,
          a.mansione ?? '',
          a.sedi
            .map((s) => sedi.get(s))
            .filter(Boolean)
            .join(', '),
          dataTesto(a.dataCessazione),
          siNoTesto(a.attivo),
          a.utente?.nome ?? '',
        ]);
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="addetti.csv"')
        .send(
          csv(
            COLONNE_CSV_ADDETTI.map((c) => c.intestazione),
            righe,
          ),
        );
    },
  );

  app.post(
    '/addetti/importa',
    {
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['anagrafica'],
        summary: 'Import CSV degli addetti: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      // Come la creazione singola: importa solo chi può già aggiungere un addetto a mano.
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const sedi = new Map(
          (await elencoSedi(tx)).map((s) => [s.nome.trim().toLocaleLowerCase('it'), s.id]),
        );
        const scrivibile = (sedeId: string) => can(ctx, 'anagrafica', 'scrittura', sedeId);
        const sedeDi = (nome: string) => {
          const id = sedi.get(nome.toLocaleLowerCase('it'));
          return id && scrivibile(id) ? id : undefined;
        };
        // Già presente: stesso nome e cognome, tra gli addetti che chi importa può vedere.
        const esistenti = new Map<string, RigaAddetto>();
        for (const a of await elencoAddetti(tx, {}))
          if (visibile(ctx, a) && !esistenti.has(chiaveAddettoCsv(a)))
            esistenti.set(chiaveAddettoCsv(a), a);
        const analisi = analizzaCsvTabella(b.csv, {
          colonne: COLONNE_CSV_ADDETTI,
          obbligatori: ['nome', 'cognome'],
          schema: schemaAddettoCsv,
          campoNome: 'nome',
          prepara: preparaAddettoCsv,
          chiavi: (d) => [chiaveAddettoCsv(d)],
          esistente: (d) => esistenti.has(chiaveAddettoCsv(d)),
        });
        // Gli stessi controlli della creazione e della modifica singola, riga per riga.
        for (const r of analisi.righe) {
          if (!r.dati) continue;
          r.nome = `${r.dati.nome} ${r.dati.cognome}`;
          const ignote = (r.dati.sedi ?? []).filter((n) => !sedeDi(n));
          if (ignote.length > 0)
            r.errori.push(`Sedi: «${ignote.join('», «')}» non è tra le sedi che puoi gestire`);
          const prima = esistenti.get(chiaveAddettoCsv(r.dati));
          const conSedi = r.presenti.includes('sedi');
          if (ctx.sedi !== '*' && (r.dati.sedi ?? []).length === 0 && (!prima || conSedi))
            r.errori.push('Sedi: indica almeno una delle tue sedi');
          if (prima && !prima.sedi.every(scrivibile))
            r.errori.push('lavora anche in sedi che non gestisci: non puoi modificarlo');
        }
        const sediDi = (d: { sedi?: string[] | undefined }) => [
          ...new Set((d.sedi ?? []).flatMap((n) => sedeDi(n) ?? [])),
        ];
        return applicaImportCsv(analisi, b, {
          trova: (d) => esistenti.get(chiaveAddettoCsv(d)),
          crea: async (d) => {
            const nuovo = await salvaAddetto(
              tx,
              ctx.tenantId,
              null,
              {
                nome: d.nome,
                cognome: d.cognome,
                mansione: d.mansione ?? null,
                utenteId: null,
                dataCessazione: d.dataCessazione ?? null,
                attivo: !d.dataCessazione,
              },
              sediDi(d),
            );
            if (!nuovo) throw nonTrovato();
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'addetto',
              entitaId: nuovo.id,
              dopo: { ...fotografia(nuovo), origine: 'import CSV' },
            });
          },
          aggiorna: async (prima, d, presenti) => {
            // Solo le colonne del file. Una data di cessazione rende l'addetto non attivo,
            // come dal modulo; l'utente collegato non cambia.
            const c = (k: string) => presenti.includes(k);
            const dopo = await salvaAddetto(
              tx,
              ctx.tenantId,
              prima.id,
              {
                ...(c('nome') ? { nome: d.nome } : {}),
                ...(c('cognome') ? { cognome: d.cognome } : {}),
                ...(c('mansione') ? { mansione: d.mansione ?? null } : {}),
                ...(c('dataCessazione')
                  ? {
                      dataCessazione: d.dataCessazione ?? null,
                      ...(d.dataCessazione ? { attivo: false } : {}),
                    }
                  : {}),
              },
              c('sedi') ? sediDi(d) : undefined,
            );
            if (!dopo) throw nonTrovato();
            await audit(tx, contestoAudit(ctx), {
              azione: 'modifica',
              entitaTipo: 'addetto',
              entitaId: prima.id,
              prima: fotografia(prima),
              dopo: { ...fotografia(dopo), origine: 'import CSV' },
            });
          },
        });
      });
    },
  );

  app.post(
    '/addetti',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Nuovo addetto',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiAddetto,
        response: { 201: schemaAddetto, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const a = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaSedi(tx, ctx, b.sedi);
        if (ctx.sedi !== '*' && b.sedi.length === 0) {
          throw new ErroreApi(422, 'SEDE_OBBLIGATORIA', 'Indica almeno una delle tue sedi');
        }
        await controllaUtente(tx, ctx, b.utenteId, null);
        const nuovo = await salvaAddetto(
          tx,
          ctx.tenantId,
          null,
          {
            nome: b.nome,
            cognome: b.cognome,
            mansione: b.mansione ?? null,
            utenteId: b.utenteId ?? null,
            dataCessazione: b.dataCessazione ?? null,
            attivo: b.attivo ?? !b.dataCessazione,
          },
          b.sedi,
        );
        if (!nuovo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'addetto',
          entitaId: nuovo.id,
          dopo: fotografia(nuovo),
        });
        const [p] = await pubblici(tx, [nuovo]);
        if (!p) throw nonTrovato();
        return p;
      });
      return reply.code(201).send(a);
    },
  );

  app.patch(
    '/addetti/:addettoId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Modifica un addetto (sedi, utente collegato, cessazione)',
        security: [{ sessione: [] }],
        params: parametriAddetto,
        body: schemaDatiAddetto.partial(),
        response: { 200: schemaAddetto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiAddetto(tx, req.params.addettoId);
        if (!prima || !visibile(ctx, prima)) throw nonTrovato();
        // Chi vede solo alcune sedi modifica solo addetti che lavorano esclusivamente lì.
        await controllaSedi(tx, ctx, prima.sedi);
        if (b.sedi !== undefined) await controllaSedi(tx, ctx, b.sedi);
        if (b.utenteId !== undefined) await controllaUtente(tx, ctx, b.utenteId, prima.id);
        const dopo = await salvaAddetto(
          tx,
          ctx.tenantId,
          prima.id,
          {
            ...(b.nome !== undefined ? { nome: b.nome } : {}),
            ...(b.cognome !== undefined ? { cognome: b.cognome } : {}),
            ...(b.mansione !== undefined ? { mansione: b.mansione } : {}),
            ...(b.utenteId !== undefined ? { utenteId: b.utenteId } : {}),
            ...(b.dataCessazione !== undefined ? { dataCessazione: b.dataCessazione } : {}),
            ...(b.attivo !== undefined
              ? { attivo: b.attivo }
              : b.dataCessazione
                ? { attivo: false }
                : {}),
          },
          b.sedi,
        );
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'addetto',
          entitaId: prima.id,
          prima: fotografia(prima),
          dopo: fotografia(dopo),
        });
        const [p] = await pubblici(tx, [dopo]);
        if (!p) throw nonTrovato();
        return p;
      });
    },
  );

  app.post(
    '/responsabili-haccp',
    {
      schema: {
        tags: ['anagrafica'],
        summary:
          'Nuovo Responsabile HACCP (aziendale o di una sede) da una data: chiude il precedente',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNominaResponsabile,
        response: { 201: schemaResponsabileHaccp, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { addettoId, sedeId, dal } = req.body;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId ?? undefined);
      // Il Responsabile aziendale lo nomina solo chi vede tutte le sedi.
      if (sedeId === null && ctx.sedi !== '*') {
        throw new ErroreApi(403, 'NEGATO', 'Serve l’accesso a tutte le sedi');
      }
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (sedeId && !(await leggiSede(tx, sedeId))) throw nonTrovato();
        const a = await leggiAddetto(tx, addettoId);
        if (!a || !visibile(ctx, a)) throw nonTrovato();
        if (!a.attivo) {
          throw new ErroreApi(422, 'ADDETTO_NON_ATTIVO', 'L’addetto non è attivo');
        }
        const esito = await nominaResponsabile(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          addettoId,
          dal,
        });
        if (!esito) {
          throw new ErroreApi(
            422,
            'DATA_NON_VALIDA',
            'La data deve essere successiva all’inizio del Responsabile in carica',
          );
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'nomina',
          entitaTipo: 'responsabile_haccp',
          entitaId: esito.nuovo.id,
          sedeId,
          prima: esito.chiuso
            ? { addettoId: esito.chiuso.addettoId, dal: esito.chiuso.dal, al: esito.chiuso.al }
            : null,
          dopo: { addettoId, dal },
        });
        return responsabilePubblico(esito.nuovo, [a]);
      });
      return reply.code(201).send(r);
    },
  );
}
