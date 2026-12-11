/**
 * Import/export CSV delle schede delle materie prime e delle ricette (F-312, corsia B;
 * docs/06). L'import è in due passi: senza `conferma` restituisce solo l'anteprima con gli
 * errori per riga; con `conferma` applica tutto o niente (una riga errata blocca il file). Le
 * materie prime e le ricette già presenti (stesso nome) si aggiornano solo con `sovrascrivi`,
 * altrimenti si saltano. Permessi come le schede (`anagrafica`) e le ricette
 * (`config_registri`); ogni creazione o modifica va nell'audit log come dai moduli.
 */
import {
  audit,
  bloccaComposizioni,
  composizioneDi,
  creaMateriaPrima,
  creaRicetta,
  elencoMateriePrime,
  elencoRicette,
  elencoSchedeMaterie,
  grafoRicette,
  leggiSchedaMateria,
  modificaRicetta,
  salvaComposizione,
  salvaSchedaMateria,
  withTenant,
  type CampiMateriaPrimaScheda,
  type Db,
} from '@haccp/db';
import {
  analizzaCsvRicette,
  analizzaCsvSchede,
  chiaveNome,
  csvRicette,
  csvSchede,
  LIMITI_IMPORT_CSV,
  LIVELLI_MAX_RICETTA,
  livelliCatena,
  ordinaAllergeni,
  schemaErrore,
  schemaEsitoImportCsv,
  schemaParametriTenant,
  schemaRichiestaImportCsv,
  tracceDoppie,
  trovaCiclo,
  type CodiceAllergene,
  type EsitoImportCsv,
} from '@haccp/shared';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { richiediLetturaSchede, schedaPubblica } from '../materie-prime/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { richiediLetturaRicette } from './rotte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 422: schemaErrore };

/**
 * Byte massimi del corpo dell'import (parametro tecnico): i caratteri ammessi per 4 byte
 * (UTF-8 ed escape JSON), così il limite che scatta è quello sui caratteri, con errore
 * leggibile, e non il 413 del server.
 */
const LIMITE_CORPO_IMPORT = LIMITI_IMPORT_CSV.caratteri * 4 + 1024;

function inviaCsv(reply: FastifyReply, nome: string, testo: string) {
  return reply
    .header('content-type', 'text/csv; charset=utf-8')
    .header(
      'content-disposition',
      `attachment; filename="${nome}-${new Date().toISOString().slice(0, 10)}.csv"`,
    )
    .send(testo);
}

const distinti = (v: readonly (string | null)[]) => [
  ...new Set(v.filter((x): x is string => x !== null)),
];

export function rotteCsvRicette(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/materie-prime/schede.csv',
    {
      schema: {
        tags: ['materie-prime'],
        summary: 'Schede delle materie prime attive in CSV (reimportabile)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiediLetturaSchede(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) => elencoSchedeMaterie(tx, false));
      const schede = righe.map((r) => schedaPubblica(r.materia, r.scheda));
      return inviaCsv(reply, 'schede-materie-prime', csvSchede(schede));
    },
  );

  app.post(
    '/materie-prime/importa',
    {
      // F-314: corpo fino a LIMITI_IMPORT_CSV.caratteri anche con caratteri accentati.
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['materie-prime'],
        summary: 'Import CSV delle schede: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx): Promise<EsitoImportCsv> => {
        const materie = new Map(
          (await elencoMateriePrime(tx, true)).map((m) => [chiaveNome(m.nome), m]),
        );
        const analisi = analizzaCsvSchede(b.csv, new Set(materie.keys()));
        // Controlli con i dati già salvati (colonne assenti = valori esistenti).
        for (const r of analisi.righe) {
          const m = materie.get(chiaveNome(r.nome));
          if (!m || r.errori.length > 0) continue;
          const p = schedaPubblica(m, await leggiSchedaMateria(tx, m.id));
          const allergeni = r.dati.allergeni === undefined ? p.allergeni : r.dati.allergeni;
          const tracce = r.dati.tracce === undefined ? p.tracce : r.dati.tracce;
          const doppie = tracceDoppie(allergeni, tracce);
          if (doppie.length > 0)
            r.errori.push(`tracce già tra gli allergeni salvati (${doppie.join(', ')})`);
          const costo = r.dati.costoAcquisto === undefined ? p.costoAcquisto : r.dati.costoAcquisto;
          const unita = r.dati.costoUnita === undefined ? p.costoUnita : r.dati.costoUnita;
          if ((costo === null) !== (unita === null))
            r.errori.push('costo d’acquisto e unità vanno indicati insieme');
        }
        const righe = analisi.righe.map(({ riga, nome, stato, errori: e }) => ({
          riga,
          nome,
          stato,
          errori: e,
        }));
        const esito = { righe, errori: analisi.errori, create: 0, aggiornate: 0, saltate: 0 };
        const bloccato = analisi.errori.length > 0 || righe.some((r) => r.errori.length > 0);
        if (!b.conferma || bloccato) return { ...esito, applicato: false };
        for (const r of analisi.righe) {
          const campi: Partial<CampiMateriaPrimaScheda> = { ...r.dati, aggiornatoDa: ctx.userId };
          if (campi.allergeni)
            campi.allergeni = ordinaAllergeni(campi.allergeni as CodiceAllergene[]);
          if (campi.tracce) campi.tracce = ordinaAllergeni(campi.tracce as CodiceAllergene[]);
          let m = materie.get(chiaveNome(r.nome));
          if (m && !b.sovrascrivi) {
            esito.saltate++;
            continue;
          }
          if (!m) {
            const nuova = await creaMateriaPrima(tx, {
              tenantId: ctx.tenantId,
              nome: r.nome,
              categoria: null,
              unita: null,
              fornitori: [],
            });
            if (!nuova) throw new ErroreApi(409, 'NOME_DUPLICATO', `Nome già presente: ${r.nome}`);
            m = nuova;
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'materia_prima',
              entitaId: m.id,
              dopo: { nome: m.nome, origine: 'import CSV' },
            });
            esito.create++;
          } else esito.aggiornate++;
          const vecchia = await leggiSchedaMateria(tx, m.id);
          const riga = await salvaSchedaMateria(tx, ctx.tenantId, m.id, campi);
          await audit(tx, contestoAudit(ctx), {
            azione: vecchia ? 'modifica' : 'crea',
            entitaTipo: 'materia_prima_scheda',
            entitaId: riga.id,
            prima: vecchia ? senzaDerivati(schedaPubblica(m, vecchia)) : undefined,
            dopo: { ...senzaDerivati(schedaPubblica(m, riga)), origine: 'import CSV' },
          });
        }
        return { ...esito, applicato: true };
      });
    },
  );

  app.get(
    '/ricette/esporta.csv',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Ricette attive con la composizione in CSV (una riga per ingrediente)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      const ricette = await withTenant(db, contestoDb(ctx), async (tx) => {
        const elenco = await elencoRicette(tx, false);
        const righe = await composizioneDi(
          tx,
          elenco.map((r) => r.id),
        );
        return elenco.map((r) => ({
          nome: r.nome,
          tipo: r.tipo,
          resaPercentuale: r.resaPercentuale,
          pesoPorzioneG: r.pesoPorzioneG,
          porzioniPerRicetta: r.porzioniPerRicetta,
          righe: righe
            .filter((x) => x.ricettaId === r.id)
            .map((x) => ({ ingrediente: x.nome, quantita: x.quantita, unita: x.unita })),
        }));
      });
      return inviaCsv(reply, 'ricette', csvRicette(ricette));
    },
  );

  app.post(
    '/ricette/importa',
    {
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['ricette'],
        summary: 'Import CSV delle ricette: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx): Promise<EsitoImportCsv> => {
        if (b.conferma) await bloccaComposizioni(tx);
        const materie = new Map(
          (await elencoMateriePrime(tx, true)).map((m) => [chiaveNome(m.nome), m.id]),
        );
        const esistenti = new Map(
          (await elencoRicette(tx, true)).map((r) => [chiaveNome(r.nome), r]),
        );
        const analisi = analizzaCsvRicette(
          b.csv,
          new Set(materie.keys()),
          new Set(esistenti.keys()),
        );
        const righe = analisi.ricette.map(({ riga, nome, stato, errori: e }) => ({
          riga,
          nome,
          stato,
          errori: e,
        }));
        const esito = { righe, errori: analisi.errori, create: 0, aggiornate: 0, saltate: 0 };
        const bloccato = analisi.errori.length > 0 || righe.some((r) => r.errori.length > 0);
        if (!b.conferma || bloccato) return { ...esito, applicato: false };

        // 1. Ricette nuove (o aggiornate) prima delle composizioni: un semilavorato può seguire.
        const ids = new Map([...esistenti].map(([k, r]) => [k, r.id]));
        const daComporre: typeof analisi.ricette = [];
        for (const r of analisi.ricette) {
          const campi = {
            tipo: r.tipo,
            resaPercentuale: r.resaPercentuale,
            pesoPorzioneG: r.pesoPorzioneG,
            porzioniPerRicetta: r.porzioniPerRicetta,
            aggiornatoDa: ctx.userId,
          };
          const c = chiaveNome(r.nome);
          const prima = esistenti.get(c);
          if (prima && !b.sovrascrivi) {
            esito.saltate++;
            continue;
          }
          if (prima) {
            await modificaRicetta(tx, prima.id, campi);
            await audit(tx, contestoAudit(ctx), {
              azione: 'modifica',
              entitaTipo: 'ricetta',
              entitaId: prima.id,
              prima: {
                tipo: prima.tipo,
                resaPercentuale: prima.resaPercentuale,
                pesoPorzioneG: prima.pesoPorzioneG,
                porzioniPerRicetta: prima.porzioniPerRicetta,
              },
              dopo: { ...campi, aggiornatoDa: undefined, origine: 'import CSV' },
            });
            esito.aggiornate++;
          } else {
            const nuova = await creaRicetta(tx, {
              tenantId: ctx.tenantId,
              nome: r.nome,
              ingredienti: [],
              note: null,
              ...campi,
            });
            if (!nuova) throw new ErroreApi(409, 'NOME_DUPLICATO', `Nome già presente: ${r.nome}`);
            ids.set(c, nuova.id);
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'ricetta',
              entitaId: nuova.id,
              dopo: { nome: nuova.nome, ...campi, aggiornatoDa: undefined, origine: 'import CSV' },
            });
            esito.create++;
          }
          if (r.righe.length > 0 || !prima) daComporre.push(r);
        }
        // 2. Composizioni, con gli stessi controlli del modulo (cicli e livelli).
        for (const r of daComporre) {
          const id = ids.get(chiaveNome(r.nome));
          if (!id) continue;
          const nuove = r.righe.map((x) => {
            const k = chiaveNome(x.ingrediente);
            const materia = x.tipoIngrediente === 'materia' ? materie.get(k) : undefined;
            return {
              materiaPrimaId: materia ?? null,
              sottoRicettaId: materia ? null : (ids.get(k) ?? null),
              quantita: x.quantita,
              unita: x.unita,
            };
          });
          if (nuove.some((n) => !n.materiaPrimaId && !n.sottoRicettaId))
            throw new ErroreApi(
              422,
              'INGREDIENTE_NON_VALIDO',
              `Ingrediente non trovato in «${r.nome}»`,
            );
          const figli = distinti(nuove.map((n) => n.sottoRicettaId));
          const grafo = await grafoRicette(tx);
          if (trovaCiclo(grafo, id, figli))
            throw new ErroreApi(
              422,
              'CICLO_RICETTA',
              `La ricetta «${r.nome}» finirebbe dentro sé stessa`,
            );
          if (livelliCatena(grafo, id, figli) > LIVELLI_MAX_RICETTA)
            throw new ErroreApi(
              422,
              'TROPPO_ANNIDATA',
              `Troppi livelli di semilavorati in «${r.nome}»`,
            );
          const vecchia = await composizioneDi(tx, [id]);
          await salvaComposizione(tx, ctx.tenantId, id, nuove);
          await modificaRicetta(tx, id, {
            ingredienti: distinti(nuove.map((n) => n.materiaPrimaId)),
          });
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'ricetta',
            entitaId: id,
            prima: {
              composizione: vecchia.map(({ nome, quantita, unita }) => ({ nome, quantita, unita })),
            },
            dopo: {
              composizione: r.righe.map(({ ingrediente, quantita, unita }) => ({
                nome: ingrediente,
                quantita,
                unita,
              })),
              origine: 'import CSV',
            },
          });
        }
        return { ...esito, applicato: true };
      });
    },
  );
}

/** Nell'audit solo i dati inseriti, non quelli calcolati. */
function senzaDerivati(s: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(s).filter(
      ([k]) => !['mancanze', 'nutrientiMancanti', 'aggiornatoIl'].includes(k),
    ),
  );
}
