/**
 * Ricette e prodotti (F-142, esteso da F-300, corsia B; docs/06). Lettura con
 * `config_registri` o con `registri` in scrittura (chi registra le preparazioni); scrittura
 * con `config_registri`. Composizione con materie prime e semilavorati annidati, senza cicli
 * (controllo serializzato per tenant) e con un massimo di livelli tecnico.
 */
import {
  audit,
  bloccaChiave,
  bloccaComposizioni,
  bloccaNomiRicette,
  datiGrafoRicette,
  composizioneDi,
  creaRicetta,
  elencoRicette,
  grafoRicette,
  leggiMateriaPrima,
  leggiRicetta,
  modificaRicetta,
  ricetteCheUsano,
  ricetteDellAlbero,
  salvaComposizione,
  withTenant,
  type Db,
  type RigaRicetta,
  type Tx,
} from '@haccp/db';
import {
  calcolaNutrizione,
  can,
  chiaveNome,
  costruisciGrafo,
  LIVELLI_MAX_RICETTA,
  livelliCatena,
  schemaAlberoRicetta,
  schemaDatiComposizione,
  schemaDatiRicetta,
  schemaDettaglioRicetta,
  schemaElencoRicette,
  schemaErrore,
  schemaModificaRicetta,
  schemaNutrizioneRicetta,
  schemaParametriTenant,
  schemaRicetta,
  trovaCiclo,
  type AlberoRicetta,
  type DettaglioRicetta,
  type IngredienteRicetta,
  type Ricetta,
  type UnitaIngrediente,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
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
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const idUsato = () => new ErroreApi(409, 'ID_GIA_USATO', 'Identificativo già usato');
const nomeDuplicato = () =>
  new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già una ricetta con questo nome');

/**
 * F-411 (collaudo B-32): il nome è già di un'altra ricetta del tenant, anche disattivata, senza
 * contare maiuscole e spazi in più (come l'import CSV). Il blocco rende il controllo sicuro con
 * due invii insieme; il vincolo `ricetta_nome_key` resta per il nome identico.
 */
async function controllaNomeLibero(tx: Tx, nome: string, escludi?: string): Promise<void> {
  await bloccaNomiRicette(tx);
  const chiave = chiaveNome(nome);
  const ricette = await elencoRicette(tx, true);
  if (ricette.some((r) => r.id !== escludi && chiaveNome(r.nome) === chiave)) throw nomeDuplicato();
}

export const ricettaPubblica = (r: RigaRicetta): Ricetta => ({
  id: r.id,
  nome: r.nome,
  note: r.note,
  attiva: r.attiva,
  tipo: r.tipo === 'semilavorato' ? 'semilavorato' : 'prodotto',
  resaPercentuale: r.resaPercentuale,
  pesoPorzioneG: r.pesoPorzioneG,
  porzioniPerRicetta: r.porzioniPerRicetta,
});

type RigaComposta = Awaited<ReturnType<typeof composizioneDi>>[number];
const ingredientePubblico = (r: RigaComposta): IngredienteRicetta => ({
  posizione: r.posizione,
  materiaPrimaId: r.materiaPrimaId,
  sottoRicettaId: r.sottoRicettaId,
  nome: r.nome,
  quantita: r.quantita,
  unita: r.unita as UnitaIngrediente,
});

export function richiediLetturaRicette(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'config_registri', 'lettura', s) || can(ctx, 'registri', 'scrittura', s),
  );
  if (!puo) richiedi(ctx, 'config_registri', 'lettura');
}

async function dettaglio(tx: Tx, r: RigaRicetta): Promise<DettaglioRicetta> {
  const composizione = await composizioneDi(tx, [r.id]);
  const usataIn = await ricetteCheUsano(tx, r.id);
  return { ...ricettaPubblica(r), composizione: composizione.map(ingredientePubblico), usataIn };
}

/** Esplosione dell'albero in profondità, a partire dalle righe già lette. */
function esplodi(radice: string, righe: readonly RigaComposta[]): AlberoRicetta['righe'] {
  const perRicetta = new Map<string, RigaComposta[]>();
  for (const r of righe) perRicetta.set(r.ricettaId, [...(perRicetta.get(r.ricettaId) ?? []), r]);
  const fuori: AlberoRicetta['righe'] = [];
  const visita = (id: string, livello: number) => {
    if (livello > LIVELLI_MAX_RICETTA) return;
    for (const r of perRicetta.get(id) ?? []) {
      fuori.push({ ...ingredientePubblico(r), livello, padreId: id });
      if (r.sottoRicettaId) visita(r.sottoRicettaId, livello + 1);
    }
  };
  visita(radice, 1);
  return fuori;
}

const quantita = (r: { quantita: number; unita: UnitaIngrediente }) => ({
  quantita: r.quantita,
  unita: r.unita,
});
const distinti = (valori: readonly (string | null)[]) => [
  ...new Set(valori.filter((v): v is string => v !== null)),
];

export function rotteRicette(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRicetta = z.object({ tenantId: z.uuid(), ricettaId: z.uuid() });

  app.get(
    '/ricette',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Ricette dell’azienda (solo attive, salvo `tutte`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutte: z.stringbool().optional() }),
        response: { 200: schemaElencoRicette, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoRicette(tx, req.query.tutte === true),
      );
      return { ricette: righe.map(ricettaPubblica) };
    },
  );

  app.get(
    '/ricette/:ricettaId',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Ricetta con la composizione e le ricette che la usano',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        response: { 200: schemaDettaglioRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRicetta(tx, req.params.ricettaId);
        if (!r) throw nonTrovato();
        return dettaglio(tx, r);
      });
    },
  );

  app.get(
    '/ricette/:ricettaId/albero',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Composizione esplosa su tutti i livelli di semilavorati',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        response: { 200: schemaAlberoRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRicetta(tx, req.params.ricettaId);
        if (!r) throw nonTrovato();
        const ids = await ricetteDellAlbero(tx, r.id, LIVELLI_MAX_RICETTA);
        const righe = await composizioneDi(tx, ids);
        return { ricetta: ricettaPubblica(r), righe: esplodi(r.id, righe) };
      });
    },
  );

  app.get(
    '/ricette/:ricettaId/nutrizione',
    {
      schema: {
        tags: ['ricette'],
        summary:
          'Valori nutrizionali calcolati dagli ingredienti (per 100 g e per porzione), con gli avvisi',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        response: { 200: schemaNutrizioneRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRicetta(tx, req.params.ricettaId);
        if (!r) throw nonTrovato();
        const g = costruisciGrafo(await datiGrafoRicette(tx));
        return calcolaNutrizione(r.id, g.ricette, g.materie);
      });
    },
  );

  app.post(
    '/ricette',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Nuova ricetta o prodotto',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        // F-412: `id` facoltativo deciso dal client, uguale nei nuovi tentativi.
        body: schemaDatiRicetta.extend({ id: z.uuid().optional() }),
        response: { 201: schemaRicetta, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        // F-412 (collaudo B-34): stesso id = stesso invio ripetuto (doppio tocco, nuovo tentativo
        // dopo una risposta persa) ⇒ la ricetta già creata, non «Esiste già una ricetta».
        if (b.id) {
          await bloccaChiave(tx, `ricetta:${b.id}`);
          const esistente = await leggiRicetta(tx, b.id);
          if (esistente) {
            if (esistente.nome !== b.nome) throw idUsato();
            return ricettaPubblica(esistente);
          }
        }
        await controllaNomeLibero(tx, b.nome);
        const riga = await creaRicetta(tx, {
          ...(b.id ? { id: b.id } : {}),
          tenantId: ctx.tenantId,
          nome: b.nome,
          note: b.note ?? null,
          tipo: b.tipo ?? 'prodotto',
          resaPercentuale: b.resaPercentuale ?? null,
          pesoPorzioneG: b.pesoPorzioneG ?? null,
          porzioniPerRicetta: b.porzioniPerRicetta ?? null,
          aggiornatoDa: ctx.userId,
        });
        if (!riga) throw nomeDuplicato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'ricetta',
          entitaId: riga.id,
          dopo: ricettaPubblica(riga),
        });
        return ricettaPubblica(riga);
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/ricette/:ricettaId',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Modifica o disattiva una ricetta',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        body: schemaModificaRicetta,
        response: { 200: schemaRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiRicetta(tx, req.params.ricettaId);
        if (!prima) throw nonTrovato();
        if (b.attiva === false && prima.attiva) {
          const usata = await ricetteCheUsano(tx, prima.id);
          if (usata.length > 0)
            throw new ErroreApi(
              409,
              'RICETTA_IN_USO',
              `Usata come semilavorato in: ${usata.map((u) => u.nome).join(', ')}`,
              { ricette: usata },
            );
        }
        const campi = Object.fromEntries(
          (
            [
              'nome',
              'note',
              'attiva',
              'tipo',
              'resaPercentuale',
              'pesoPorzioneG',
              'porzioniPerRicetta',
            ] as const
          ).flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        if (b.nome !== undefined && b.nome !== prima.nome)
          await controllaNomeLibero(tx, b.nome, prima.id);
        let dopo;
        try {
          dopo = await modificaRicetta(tx, prima.id, { ...campi, aggiornatoDa: ctx.userId });
        } catch {
          throw nomeDuplicato();
        }
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'ricetta',
          entitaId: prima.id,
          prima: ricettaPubblica(prima),
          dopo: ricettaPubblica(dopo),
        });
        return ricettaPubblica(dopo);
      });
    },
  );

  app.put(
    '/ricette/:ricettaId/composizione',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Sostituisce la composizione (materie prime e semilavorati con quantità)',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        body: schemaDatiComposizione,
        response: { 200: schemaDettaglioRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const { righe } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await bloccaComposizioni(tx);
        const prima = await leggiRicetta(tx, req.params.ricettaId);
        if (!prima) throw nonTrovato();
        const vecchia = (await composizioneDi(tx, [prima.id])).map(ingredientePubblico);
        const nuove = [];
        for (const r of righe) {
          if ('materiaPrimaId' in r) {
            const m = await leggiMateriaPrima(tx, r.materiaPrimaId);
            if (!m) throw new ErroreApi(422, 'INGREDIENTE_NON_VALIDO', 'Materia prima inesistente');
            nuove.push({ materiaPrimaId: m.id, sottoRicettaId: null, ...quantita(r) });
          } else {
            const s = await leggiRicetta(tx, r.sottoRicettaId);
            if (!s?.attiva)
              throw new ErroreApi(
                422,
                'INGREDIENTE_NON_VALIDO',
                'Semilavorato inesistente o disattivato',
              );
            nuove.push({ materiaPrimaId: null, sottoRicettaId: s.id, ...quantita(r) });
          }
        }
        const figli = distinti(nuove.map((n) => n.sottoRicettaId));
        const grafo = await grafoRicette(tx);
        const ciclo = trovaCiclo(grafo, prima.id, figli);
        if (ciclo) {
          const nomi = new Map((await elencoRicette(tx, true)).map((x) => [x.id, x.nome]));
          throw new ErroreApi(
            422,
            'CICLO_RICETTA',
            `La ricetta finirebbe dentro sé stessa: ${ciclo.map((id) => nomi.get(id) ?? id).join(' → ')}`,
            { percorso: ciclo },
          );
        }
        if (livelliCatena(grafo, prima.id, figli) > LIVELLI_MAX_RICETTA)
          throw new ErroreApi(
            422,
            'TROPPO_ANNIDATA',
            `Al massimo ${String(LIVELLI_MAX_RICETTA)} livelli di semilavorati uno dentro l’altro`,
          );
        await salvaComposizione(tx, ctx.tenantId, prima.id, nuove);
        const dopo = await modificaRicetta(tx, prima.id, { aggiornatoDa: ctx.userId });
        if (!dopo) throw nonTrovato();
        const risultato = await dettaglio(tx, dopo);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'ricetta',
          entitaId: prima.id,
          prima: { composizione: vecchia },
          dopo: { composizione: risultato.composizione },
        });
        return risultato;
      });
    },
  );
}
