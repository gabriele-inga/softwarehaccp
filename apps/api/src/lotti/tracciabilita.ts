/**
 * Albero di tracciabilità fino ai clienti, simulazione di richiamo e blocco dei lotti (F-206,
 * docs/06). Lettura e CSV con `registri` lettura sulla sede (il CSV va nell'audit, marcato se è
 * una simulazione); blocco dei lotti coinvolti e blocco/sblocco di un lotto ricevuto con
 * l'approvazione su `registri`, una voce di audit per lotto.
 */
import {
  aValleDi,
  audit,
  bloccaLotto,
  bloccaLottiCoinvolti,
  cercaLottiTracciabili,
  leggiBloccoLotto,
  leggiLotto,
  lottiAMonte,
  lottiAValle,
  origineMateria,
  origineProduzione,
  sbloccaLotto,
  spedizioniDeiLotti,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  schemaBloccoLotti,
  schemaErrore,
  schemaEsitoBloccoLotti,
  schemaFiltriTracciabilita,
  schemaParametriSede,
  schemaRisultatoRicercaLotti,
  schemaAlberoTracciabilita,
  sommaPerUnita,
  type RisultatoRicercaLotti,
  type StatoLottoProduzione,
  type AlberoTracciabilita,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const dataIt = (giorno: string | null) =>
  giorno ? giorno.slice(0, 10).split('-').reverse().join('/') : '';

const STATI_BLOCCABILI: readonly string[] = ['aperto', 'rilasciato'];

/** Costruisce l'albero, le spedizioni e il riepilogo a partire da un lotto della sede. */
export async function tracciabilita(
  tx: Tx,
  sedeId: string,
  f: { lottoId?: string | undefined; lottoProduzioneId?: string | undefined; direzione: string },
): Promise<AlberoTracciabilita> {
  const daMateria = f.lottoId !== undefined;
  const o = daMateria
    ? await origineMateria(tx, sedeId, f.lottoId ?? '')
    : await origineProduzione(tx, sedeId, f.lottoProduzioneId ?? '');
  if (!o) throw nonTrovato();
  const conMonte = f.direzione !== 'valle' && !daMateria;
  const conValle = f.direzione !== 'monte';
  const direzione: AlberoTracciabilita['direzione'] =
    conMonte && conValle ? 'entrambe' : conMonte ? 'monte' : 'valle';

  const monte = conMonte ? await lottiAMonte(tx, o.id) : [];
  const valle = conValle
    ? await lottiAValle(tx, daMateria ? { lottoId: o.id } : { lottoProduzioneId: o.id })
    : [];
  const preparazioni = conValle && daMateria ? await aValleDi(tx, { lottoId: o.id }) : [];
  // Spedizioni: dell'origine (se prodotta) e dei lotti a valle.
  const lottiSpediti = [...(daMateria ? [] : [o.id]), ...valle.map((v) => v.id)];
  const spedizioni = conValle ? await spedizioniDeiLotti(tx, lottiSpediti) : [];

  const lotti: AlberoTracciabilita['riepilogo']['lotti'] = [
    {
      tipo: daMateria ? 'materia' : 'produzione',
      id: o.id,
      codice: o.codice,
      nome: o.nome,
      stato: o.stato,
      bloccabile: daMateria ? o.stato !== 'bloccato' : STATI_BLOCCABILI.includes(o.stato),
    },
    ...valle.map((v) => ({
      tipo: 'produzione' as const,
      id: v.id,
      codice: v.codice,
      nome: v.prodotto,
      stato: v.stato,
      bloccabile: STATI_BLOCCABILI.includes(v.stato),
    })),
  ];
  const clienti = new Map<string, AlberoTracciabilita['riepilogo']['clienti'][number]>();
  const righePerCliente = new Map<string, { quantita: number; unita: string }[]>();
  const documenti = new Map<string, Set<string>>();
  for (const s of spedizioni) {
    if (!clienti.has(s.clienteId))
      clienti.set(s.clienteId, {
        clienteId: s.clienteId,
        cliente: s.cliente,
        citta: s.citta,
        email: s.email,
        telefono: s.telefono,
        spedizioni: 0,
        quantita: [],
      });
    righePerCliente.set(s.clienteId, [...(righePerCliente.get(s.clienteId) ?? []), s]);
    documenti.set(s.clienteId, (documenti.get(s.clienteId) ?? new Set()).add(s.spedizioneId));
  }
  for (const [id, c] of clienti) {
    c.spedizioni = documenti.get(id)?.size ?? 0;
    c.quantita = sommaPerUnita(righePerCliente.get(id) ?? []);
  }
  const fornitori = new Set<string>();
  if (o.fornitore) fornitori.add(o.fornitore);
  for (const m of monte) if (m.fornitore) fornitori.add(m.fornitore);

  return {
    origine: { tipo: daMateria ? 'materia' : 'produzione', ...o },
    direzione,
    monte: monte.map((m) => ({ ...m, ricevutoIl: m.ricevutoIl?.toISOString() ?? null })),
    valle: valle.map((v) => ({ ...v, stato: v.stato as StatoLottoProduzione })),
    preparazioni: preparazioni.map((p) => ({
      id: p.id,
      nome: p.nome,
      lottoInterno: p.lottoInterno,
      preparataIl: p.preparataIl.toISOString(),
    })),
    spedizioni,
    riepilogo: {
      lotti,
      clienti: [...clienti.values()].sort((a, b) => a.cliente.localeCompare(b.cliente)),
      fornitori: [...fornitori].sort((a, b) => a.localeCompare(b)),
      quantitaSpedita: sommaPerUnita(spedizioni),
    },
  };
}

const NOMI_STATO: Record<string, string> = {
  in_giacenza: 'In giacenza',
  esaurito: 'Esaurito',
  bloccato: 'Bloccato',
  aperto: 'Aperto',
  rilasciato: 'Rilasciato',
  richiamato: 'Richiamato',
};

/** CSV: una riga per lotto coinvolto o spedizione, con l'intestazione della simulazione. */
function csvTracciabilita(t: AlberoTracciabilita, simulazione: boolean) {
  const righe: unknown[][] = [];
  const intestazione = simulazione
    ? 'SIMULAZIONE DI RICHIAMO – documento di prova, nessun lotto bloccato'
    : 'Tracciabilità del lotto';
  righe.push(['Origine', intestazione, t.origine.codice, t.origine.nome, '', '', '', '', '', '']);
  for (const m of t.monte)
    righe.push([
      `A monte (livello ${String(m.livello)})`,
      m.tipo === 'materia' ? 'Lotto ricevuto' : 'Lotto di produzione',
      m.codice,
      m.nome,
      m.fornitore ?? '',
      dataIt(m.scadenza),
      NOMI_STATO[m.stato] ?? m.stato,
      m.quantita,
      m.unita ?? '',
      '',
    ]);
  for (const v of t.valle)
    righe.push([
      `A valle (livello ${String(v.livello)})`,
      'Lotto di produzione',
      v.codice,
      v.prodotto,
      '',
      dataIt(v.scadenza),
      NOMI_STATO[v.stato] ?? v.stato,
      v.quantitaUsata,
      '',
      '',
    ]);
  for (const p of t.preparazioni)
    righe.push(['A valle', 'Preparazione', p.lottoInterno, p.nome, '', '', '', '', '', '']);
  for (const s of t.spedizioni)
    righe.push([
      'Spedizione',
      dataIt(s.speditaIl),
      s.codiceLotto,
      s.cliente,
      [s.email, s.telefono].filter(Boolean).join(' · '),
      s.documento ?? '',
      '',
      s.quantita,
      s.unita,
      s.citta ?? '',
    ]);
  return csv(
    [
      'Sezione',
      'Tipo / data',
      'Lotto',
      'Nome / cliente',
      'Fornitore / recapiti',
      'Scadenza / documento',
      'Stato',
      'Quantità',
      'Unità',
      'Città',
    ],
    righe,
  );
}

export function rotteTracciabilita(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/tracciabilita/cerca',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Cerca lotti ricevuti e di produzione per codice, materia, fornitore o prodotto',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ q: z.string().trim().min(1).max(100) }),
        response: { 200: schemaRisultatoRicercaLotti, ...errori },
      },
    },
    async (req): Promise<RisultatoRicercaLotti> => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const r = await withTenant(db, contestoDb(ctx), (tx) =>
        cercaLottiTracciabili(tx, sedeId, req.query.q),
      );
      return {
        lottiMateria: r.lottiMateria.map((l) => ({
          ...l,
          ricevutoIl: l.ricevutoIl.toISOString(),
        })),
        lottiProduzione: r.lottiProduzione.map((l) => ({
          ...l,
          stato: l.stato as StatoLottoProduzione,
        })),
      };
    },
  );

  const conOrigine = (f: {
    lottoId?: string | undefined;
    lottoProduzioneId?: string | undefined;
  }) => {
    if ((f.lottoId === undefined) === (f.lottoProduzioneId === undefined))
      throw new ErroreApi(400, 'ORIGINE_NON_VALIDA', 'Indica un lotto ricevuto o di produzione');
  };

  app.get(
    '/sedi/:sedeId/tracciabilita',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Albero di tracciabilità di un lotto (a monte e a valle) fino ai clienti',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriTracciabilita,
        response: { 200: schemaAlberoTracciabilita, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      conOrigine(req.query);
      return withTenant(db, contestoDb(ctx), (tx) => tracciabilita(tx, sedeId, req.query));
    },
  );

  app.get(
    '/sedi/:sedeId/tracciabilita.csv',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Elenco CSV della tracciabilità (anche come simulazione di richiamo)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriTracciabilita,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      conOrigine(req.query);
      const simulazione = req.query.simulazione === true;
      const t = await withTenant(db, contestoDb(ctx), async (tx) => {
        const t = await tracciabilita(tx, sedeId, req.query);
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: t.origine.tipo === 'materia' ? 'lotto' : 'lotto_produzione',
          entitaId: t.origine.id,
          sedeId,
          dopo: {
            formato: 'csv',
            tracciabilita: t.direzione,
            simulazione,
            lotti: t.riepilogo.lotti.length,
            clienti: t.riepilogo.clienti.length,
          },
        });
        return t;
      });
      const nome = `${simulazione ? 'simulazione-richiamo' : 'tracciabilita'}-${t.origine.codice.replace(/[^A-Za-z0-9_-]+/g, '_')}.csv`;
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="${nome}"`)
        .send(csvTracciabilita(t, simulazione));
    },
  );

  app.post(
    '/sedi/:sedeId/tracciabilita/blocco',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Blocca i lotti coinvolti (ricevuti e di produzione aperti o rilasciati)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaBloccoLotti,
        response: { 200: schemaEsitoBloccoLotti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'approvazione', sedeId);
      const lotti: string[] = [];
      const produzioni: string[] = [];
      for (const l of req.body.lotti)
        if ('lottoId' in l) lotti.push(l.lottoId);
        else produzioni.push(l.lottoProduzioneId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await bloccaLottiCoinvolti(
          tx,
          sedeId,
          { lotti, produzioni },
          { utenteId: ctx.userId, motivo: req.body.motivo },
        );
        for (const l of r.lotti)
          await audit(tx, contestoAudit(ctx), {
            azione: 'blocca',
            entitaTipo: 'lotto',
            entitaId: l.id,
            sedeId,
            prima: { bloccato: false },
            dopo: { bloccato: true, codice: l.codice },
            motivo: req.body.motivo,
          });
        for (const p of r.produzioni)
          await audit(tx, contestoAudit(ctx), {
            azione: 'blocca',
            entitaTipo: 'lotto_produzione',
            entitaId: p.id,
            sedeId,
            dopo: { stato: 'bloccato', codice: p.codice },
            motivo: req.body.motivo,
          });
        return { modificati: r.lotti.length + r.produzioni.length };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/lotti/:lottoId/blocco',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Blocca (con motivo) o sblocca un lotto ricevuto',
        security: [{ sessione: [] }],
        params: schemaParametriSede.extend({ lottoId: z.uuid() }),
        body: z.discriminatedUnion('bloccato', [
          z.object({ bloccato: z.literal(true), motivo: z.string().trim().min(1).max(500) }),
          z.object({ bloccato: z.literal(false), motivo: z.string().trim().max(500).optional() }),
        ]),
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'registri', 'approvazione', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const l = await leggiLotto(tx, lottoId);
        if (l?.sedeId !== sedeId) throw nonTrovato();
        const b = req.body;
        const prima = await leggiBloccoLotto(tx, l.id);
        if ((prima !== null) === b.bloccato) return;
        if (b.bloccato)
          await bloccaLotto(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            lottoId: l.id,
            motivo: b.motivo,
            utenteId: ctx.userId,
          });
        else await sbloccaLotto(tx, l.id);
        await audit(tx, contestoAudit(ctx), {
          azione: b.bloccato ? 'blocca' : 'sblocca',
          entitaTipo: 'lotto',
          entitaId: l.id,
          sedeId,
          prima: { bloccato: prima !== null, motivoBlocco: prima?.motivo ?? null },
          dopo: { bloccato: b.bloccato, motivoBlocco: b.bloccato ? b.motivo : null },
          motivo: b.motivo ?? null,
        });
      });
      return reply.code(204).send(null);
    },
  );
}
