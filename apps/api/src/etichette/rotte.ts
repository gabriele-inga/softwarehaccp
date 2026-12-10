/**
 * Etichetta UE di prodotto (F-304, corsia B; docs/06): dati di etichetta di una ricetta di tipo
 * prodotto e anteprima composta (ingredienti in ordine di peso, allergeni evidenziati, QUID,
 * date, lotto, dichiarazione nutrizionale). Lettura come le ricette; scrittura con
 * `config_registri` in scrittura, come la composizione delle ricette. Ogni modifica va
 * nell'audit log. Il PDF è l'export `etichetta_prodotto`.
 * Fonte: docs/ricerche/F-304-etichetta-ue.md
 */
import {
  audit,
  datiGrafoRicette,
  leggiEtichettaProdotto,
  leggiRicetta,
  salvaEtichettaProdotto,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  componiEtichetta,
  costruisciGrafo,
  datiEtichettaDaRiga,
  schemaDatiEtichetta,
  schemaErrore,
  schemaEtichettaProdotto,
  schemaStampaEtichetta,
  type DatiEtichetta,
  type EtichettaProdotto,
  type StampaEtichetta,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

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

/** Dati salvati, righe selezionabili per il QUID e anteprima composta. */
export async function etichettaDi(
  tx: Tx,
  ricettaId: string,
  stampa: StampaEtichetta,
  dati?: DatiEtichetta,
): Promise<EtichettaProdotto> {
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
    anteprima: componiEtichetta(ricettaId, g.ricette, g.materie, d, stampa),
  };
}

export function rotteEtichette(istanza: FastifyInstance, { db }: { db: Db }): void {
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
        return etichettaDi(tx, r.id, req.query);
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
        const attuale = await etichettaDi(tx, r.id, {}, b);
        const ammessi = new Set(attuale.righe.map((x) => x.id));
        const quid = [...new Set(b.quid)];
        if (quid.some((id) => !ammessi.has(id)))
          throw new ErroreApi(
            422,
            'QUID_NON_VALIDO',
            'L’indicazione quantitativa vale solo per gli ingredienti della ricetta',
          );
        const salvata = await salvaEtichettaProdotto(tx, ctx.tenantId, r.id, {
          ...b,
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
}
