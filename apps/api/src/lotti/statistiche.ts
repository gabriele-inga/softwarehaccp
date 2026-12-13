/**
 * F-208: statistiche della sede su un periodo (docs/06): produzione, consumi con valore,
 * fornitori, clienti, scadenze con giacenza, richiami con durata, costi dei lotti; JSON e CSV.
 * Lettura con `registri` sulla sede; i valori economici solo con `anagrafica` in lettura (il
 * report dei costi la richiede). Il CSV scrive la voce di audit `export`.
 */
import {
  audit,
  clientiNelPeriodo,
  consumiNelPeriodo,
  elencoLottiProduzione,
  lottiMateriaPrimaConResiduo,
  lottiProdottiNelPeriodo,
  lottiRicevutiNelPeriodo,
  ncFornitoriNelPeriodo,
  produzioneNelPeriodo,
  richiamiNelPeriodo,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  can,
  colonneStatistica,
  durataLeggibile,
  euroAiCentesimi,
  schemaErrore,
  schemaFiltriStatistiche,
  schemaParametriSede,
  schemaStatistica,
  sommaQuantitaMillesimi,
  sommaValoriLotti,
  STATISTICHE_ECONOMICHE,
  totaliStatistica,
  VOCI_STATISTICHE,
  type FiltriStatistiche,
  type RigaStatistica,
  type Statistica,
  type VoceValoreLotto,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { costoEffettivo } from './produzione.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

const giornoRoma = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const dataIt = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '');
const costo = (importo: number | null, unita: string | null) =>
  importo !== null && unita ? { costoUnitario: importo, unita } : null;

/** Righe e indicatore dei valori incompleti di una statistica. */
async function righeDi(
  tx: Tx,
  f: FiltriStatistiche & { sedeId: string },
): Promise<{ righe: RigaStatistica[]; incompleti: boolean }> {
  switch (f.tipo) {
    case 'produzione':
      return { righe: await produzioneNelPeriodo(tx, f), incompleti: false };
    case 'consumi': {
      const consumi = await consumiNelPeriodo(tx, f);
      const chiave = (c: (typeof consumi)[number]) => `${c.materia}\u0000${c.unita ?? ''}`;
      const { valori, incompleto } = sommaValoriLotti(
        consumi.map((c): VoceValoreLotto => ({
          chiave: chiave(c),
          quantita: c.quantita,
          unita: c.unita,
          costo: costo(c.costo_unitario, c.unita_costo),
        })),
      );
      const gruppi = new Map<string, typeof consumi>();
      for (const c of consumi) gruppi.set(chiave(c), [...(gruppi.get(chiave(c)) ?? []), c]);
      return {
        righe: [...gruppi].map(([k, g]) => ({
          materia: g[0]?.materia ?? '',
          lotti: new Set(g.map((c) => c.lotto_id)).size,
          quantita: sommaQuantitaMillesimi(g.map((c) => c.quantita)),
          unita: g[0]?.unita ?? null,
          valore: valori.get(k) ?? null,
        })),
        incompleti: incompleto,
      };
    }
    case 'fornitori': {
      const lotti = await lottiRicevutiNelPeriodo(tx, f);
      const nc = new Map(
        (await ncFornitoriNelPeriodo(tx, f)).map((r) => [r.fornitore ?? '', r.nc]),
      );
      const { valori, incompleto } = sommaValoriLotti(
        lotti.map((l) => ({
          chiave: l.fornitore ?? '',
          quantita: l.quantita,
          unita: l.unita,
          costo: costo(l.costo_unitario, l.unita_costo),
        })),
      );
      const gruppi = new Map<string, typeof lotti>();
      for (const l of lotti) {
        const k = l.fornitore ?? '';
        gruppi.set(k, [...(gruppi.get(k) ?? []), l]);
      }
      return {
        righe: [...gruppi].map(([k, g]) => ({
          fornitore: k || VOCI_STATISTICHE.senzaFornitore,
          consegne: new Set(g.flatMap((l) => (l.registrazione_id ? [l.registrazione_id] : [])))
            .size,
          lotti: g.length,
          respinti: g.filter((l) => l.respinto).length,
          nc: nc.get(k) ?? 0,
          acquistato: valori.get(k) ?? null,
        })),
        incompleti: incompleto,
      };
    }
    case 'clienti':
      return { righe: await clientiNelPeriodo(tx, f), incompleti: false };
    case 'scadenze': {
      const dentro = (s: string | null) => s !== null && s >= f.dal && s <= f.al;
      const materie = (await lottiMateriaPrimaConResiduo(tx, f.sedeId))
        .filter((l) => dentro(l.scadenza) && l.residuo !== 0)
        .map((l) => ({
          scadenza: l.scadenza,
          tipo: VOCI_STATISTICHE.materia,
          codice: l.codice,
          nome: l.materia,
          residuo: l.residuo,
          unita: l.unita,
        }));
      const prodotti = (await elencoLottiProduzione(tx, f.sedeId))
        .filter(
          (r) =>
            (r.lotto.stato === 'aperto' || r.lotto.stato === 'rilasciato') &&
            dentro(r.lotto.scadenza) &&
            r.residuo > 0,
        )
        .map((r) => ({
          scadenza: r.lotto.scadenza,
          tipo: VOCI_STATISTICHE.prodotto,
          codice: r.lotto.codice,
          nome: r.prodotto,
          residuo: r.residuo,
          unita: r.lotto.unita,
        }));
      return {
        righe: [...materie, ...prodotti].sort(
          (a, b) =>
            (a.scadenza ?? '').localeCompare(b.scadenza ?? '') || a.codice.localeCompare(b.codice),
        ),
        incompleti: false,
      };
    }
    case 'richiami':
      return {
        righe: (await richiamiNelPeriodo(tx, f)).map((r) => ({
          apertoIl: giornoRoma(r.apertoIl),
          tipo: VOCI_STATISTICHE[r.tipo as 'simulazione' | 'ritiro' | 'richiamo'] ?? r.tipo,
          origine: r.origineCodice,
          motivo: r.motivo,
          lottiBloccati: r.lottiBloccati,
          chiusoIl: r.chiusoIl ? giornoRoma(r.chiusoIl) : null,
          durata: r.chiusoIl
            ? Math.max(0, Math.round((r.chiusoIl.getTime() - r.apertoIl.getTime()) / 1000))
            : null,
        })),
        incompleti: false,
      };
    case 'costi': {
      const righe: RigaStatistica[] = [];
      let incompleti = false;
      const memo = new Map<string, Awaited<ReturnType<typeof costoEffettivo>>>();
      for (const l of await lottiProdottiNelPeriodo(tx, f)) {
        const c = await costoEffettivo(tx, f.sedeId, l.id, memo);
        if (!c) incompleti = true;
        righe.push({
          prodottoIl: l.prodotto_il,
          codice: l.codice,
          prodotto: l.prodotto,
          quantita: l.quantita,
          unita: l.unita,
          costoUnitario: c ? euroAiCentesimi(c) : null,
          costoTotale: c ? euroAiCentesimi(c.times(l.quantita)) : null,
        });
      }
      return { righe, incompleti };
    }
  }
}

async function statistica(
  tx: Tx,
  f: FiltriStatistiche & { sedeId: string },
  economici: boolean,
): Promise<Statistica> {
  const colonne = colonneStatistica(f.tipo, economici);
  const { righe, incompleti } = await righeDi(tx, f);
  const visibili = righe.map((r) =>
    Object.fromEntries(colonne.map((c) => [c.chiave, r[c.chiave] ?? null])),
  );
  return {
    tipo: f.tipo,
    dal: f.dal,
    al: f.al,
    colonne: colonne.map(({ chiave, etichetta, formato }) => ({ chiave, etichetta, formato })),
    righe: visibili,
    totali: totaliStatistica(colonne, visibili),
    valoriIncompleti: economici && incompleti,
  };
}

function cellaCsv(v: string | number | null, formato: string): string | number {
  if (v === null) return '';
  if (formato === 'data' && typeof v === 'string') return dataIt(v);
  if (formato === 'durata' && typeof v === 'number') return durataLeggibile(v);
  return v;
}

export function rotteStatistiche(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** Permessi: `registri` in lettura sulla sede; il report dei costi vuole l'anagrafica. */
  const permessi = (req: Parameters<typeof contesto>[0], f: FiltriStatistiche, sedeId: string) => {
    const ctx = contesto(req);
    richiedi(ctx, 'report', 'lettura', sedeId);
    if (STATISTICHE_ECONOMICHE.includes(f.tipo)) richiedi(ctx, 'food_cost', 'lettura');
    return { ctx, economici: can(ctx, 'food_cost', 'lettura') };
  };

  app.get(
    '/sedi/:sedeId/statistiche',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Statistica della sede su un periodo',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriStatistiche,
        response: { 200: schemaStatistica, ...errori },
      },
    },
    async (req) => {
      const { sedeId } = req.params;
      const { ctx, economici } = permessi(req, req.query, sedeId);
      return withTenant(db, contestoDb(ctx), (tx) =>
        statistica(tx, { ...req.query, sedeId }, economici),
      );
    },
  );

  app.get(
    '/sedi/:sedeId/statistiche.csv',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Statistica della sede su un periodo, in CSV',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriStatistiche,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const { sedeId } = req.params;
      const { ctx, economici } = permessi(req, req.query, sedeId);
      const s = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await statistica(tx, { ...req.query, sedeId }, economici);
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'statistica',
          sedeId,
          dopo: { formato: 'csv', tipo: r.tipo, dal: r.dal, al: r.al, righe: r.righe.length },
        });
        return r;
      });
      const righe = s.righe.map((r) =>
        s.colonne.map((c) => cellaCsv(r[c.chiave] ?? null, c.formato)),
      );
      if (s.totali) {
        const totali = s.totali;
        righe.push(
          s.colonne.map((c, i) =>
            i === 0 ? 'Totale' : cellaCsv(totali[c.chiave] ?? null, c.formato),
          ),
        );
      }
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header(
          'content-disposition',
          `attachment; filename="statistica-${s.tipo}-${s.dal}-${s.al}.csv"`,
        )
        .send(
          csv(
            s.colonne.map((c) => c.etichetta),
            righe,
          ),
        );
    },
  );
}
