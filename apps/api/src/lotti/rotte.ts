/**
 * Materie prime e lotti al ricevimento (F-139, docs/06). Anagrafica delle materie prime con
 * `anagrafica` (lettura anche per chi registra i controlli, per scegliere al ricevimento); lotti
 * aggiunti a una registrazione di ricevimento con `registri` in scrittura sulla sede; giacenza
 * con `registri` in lettura. Audit su ogni creazione e modifica.
 */
import {
  audit,
  bloccaChiave,
  creaDdt,
  creaLotti,
  creaLottoInterno,
  elencoDdt,
  leggiFile,
  creaMateriaPrima,
  elencoLotti,
  elencoMateriePrime,
  tuttiIFornitori,
  leggiCodiceMateria,
  leggiFormatoCodiceLotto,
  leggiFornitore,
  salvaCostoLotto,
  leggiLotto,
  leggiMateriaPrima,
  leggiModello,
  leggiRegistrazione,
  modificaMateriaPrima,
  prossimoProgressivo,
  segnaLottoEsaurito,
  withTenant,
  type Db,
  type RigaMateriaPrima,
  type Tx,
} from '@haccp/db';
import {
  can,
  chiaveProgressivo,
  componiCodiceLotto,
  formatoUsaProdotto,
  LUNGHEZZA_MASSIMA_CODICE_LOTTO,
  type AzzeramentoProgressivo,
  schemaDatiDdt,
  schemaDatiMateriaPrima,
  schemaDdt,
  schemaElencoDdt,
  schemaFiltriDdt,
  type Ddt,
  schemaElencoLotti,
  schemaElencoMateriePrime,
  schemaErrore,
  schemaFiltriLotti,
  schemaMateriaPrima,
  schemaModificaMateriaPrima,
  schemaCostoLotto,
  schemaNuoviLotti,
  schemaParametriSede,
  schemaParametriTenant,
  analizzaCsvTabella,
  COLONNE_CSV_MATERIE_PRIME,
  preparaMateriaPrimaCsv,
  schemaEsitoImportCsv,
  schemaMateriaPrimaCsv,
  schemaRichiestaImportCsv,
  siNoTesto,
  type Lotto,
  type MateriaPrima,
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
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const materiaPubblica = (m: RigaMateriaPrima): MateriaPrima => ({
  id: m.id,
  nome: m.nome,
  categoria: m.categoria,
  unita: m.unita,
  fornitori: m.fornitori,
  attiva: m.attiva,
  durataGiorni: m.durataGiorni,
});

/**
 * Lotto ricevuto per il client. Il costo d'acquisto (F-207) solo a chi legge il food cost
 * (`vediCosti`, F-248/F-211): chi registra i ricevimenti può scriverlo, non rileggerlo.
 */
export const lottoPubblico = (
  r: Awaited<ReturnType<typeof elencoLotti>>[number],
  vediCosti = false,
): Lotto => ({
  id: r.lotto.id,
  sedeId: r.lotto.sedeId,
  materiaPrimaId: r.lotto.materiaPrimaId,
  materia: r.materia,
  codice: r.lotto.codice,
  scadenza: r.lotto.scadenza,
  tipoScadenza: r.lotto.tipoScadenza as Lotto['tipoScadenza'],
  quantita: r.lotto.quantita,
  unita: r.lotto.unita,
  fornitoreId: r.lotto.fornitoreId,
  fornitore: r.fornitore,
  registrazioneId: r.lotto.registrazioneId,
  ricevutoIl: r.lotto.ricevutoIl.toISOString(),
  esaurito: r.lotto.esauritoIl !== null,
  codiceInterno: r.codiceInterno,
  bloccato: r.motivoBlocco !== null,
  motivoBlocco: r.motivoBlocco,
  costo:
    !vediCosti || r.costoUnitario === null || r.unitaCosto === null
      ? null
      : { costoUnitario: r.costoUnitario, unita: r.unitaCosto as 'kg' | 'l' | 'pz' },
});

/** Lettura delle materie prime: anagrafica, oppure chi registra i controlli in qualche sede. */
export function richiediLetturaMaterie(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'anagrafica', 'lettura', s) || can(ctx, 'registri', 'scrittura', s),
  );
  if (!puo) richiedi(ctx, 'anagrafica', 'lettura');
}

const ddtPubblico = (r: Awaited<ReturnType<typeof elencoDdt>>[number]): Ddt => ({
  id: r.ddt.id,
  sedeId: r.ddt.sedeId,
  numero: r.ddt.numero,
  data: r.ddt.data,
  fornitoreId: r.ddt.fornitoreId,
  fornitore: r.fornitore,
  registrazioneId: r.ddt.registrazioneId,
  pagine: r.ddt.pagine,
  note: r.ddt.note,
});

/** Fornitore indicato nei valori di una registrazione di ricevimento. */
function fornitoreDi(valori: unknown): string | null {
  const f = (valori as Record<string, unknown>)['fornitore'];
  return f && typeof f === 'object' && 'id' in f ? String(f.id) : null;
}

const TENTATIVI_CODICE = 20;

/** Giorno `AAAA-MM-GG` di un istante nel fuso Europe/Rome. */
const giornoRoma = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

/**
 * F-240: codice lotto interno di un lotto appena ricevuto. Indicato a mano: deve essere libero
 * nell'azienda (409). Vuoto: generato dal formato `materia_prima`, se l'azienda l'ha impostato;
 * se il formato usa `{PROD}` e la materia prima non ha un codice, il lotto resta senza codice
 * interno (si riconosce comunque dal lotto del fornitore).
 */
async function assegnaCodiceInterno(
  tx: Tx,
  v: {
    tenantId: string;
    sedeId: string;
    lottoId: string;
    materiaPrimaId: string;
    ricevutoIl: Date;
    codice: string | null | undefined;
  },
): Promise<string | null> {
  const base = { tenantId: v.tenantId, sedeId: v.sedeId, lottoId: v.lottoId };
  if (v.codice) {
    if (!(await creaLottoInterno(tx, { ...base, codice: v.codice })))
      throw new ErroreApi(409, 'CODICE_INTERNO_OCCUPATO', 'Codice lotto interno già usato', {
        codice: v.codice,
      });
    return v.codice;
  }
  const f = await leggiFormatoCodiceLotto(tx, 'materia_prima');
  if (!f) return null;
  const codiceMateria = formatoUsaProdotto(f.formato)
    ? await leggiCodiceMateria(tx, v.materiaPrimaId)
    : null;
  if (formatoUsaProdotto(f.formato) && !codiceMateria) return null;
  const data = giornoRoma(v.ricevutoIl);
  const chiave = chiaveProgressivo(
    { azzeramento: f.azzeramento as AzzeramentoProgressivo, perProdotto: f.perProdotto },
    data,
    v.materiaPrimaId,
  );
  for (let i = 0; i < TENTATIVI_CODICE; i++) {
    const progressivo = await prossimoProgressivo(tx, v.tenantId, 'materia_prima', chiave);
    const codice = componiCodiceLotto(f.formato, {
      data,
      progressivo,
      codiceProdotto: codiceMateria,
    });
    if (codice.length > LUNGHEZZA_MASSIMA_CODICE_LOTTO)
      throw new ErroreApi(422, 'CODICE_TROPPO_LUNGO', 'Il codice generato è troppo lungo');
    if (await creaLottoInterno(tx, { ...base, codice })) return codice;
  }
  throw new ErroreApi(409, 'CODICE_INTERNO_OCCUPATO', 'Riprova: codici interni già usati');
}

async function lottiDiRegistrazione(
  tx: Tx,
  ctx: ContestoRichiesta,
  sedeId: string,
  registrazioneId: string,
) {
  const vediCosti = can(ctx, 'food_cost', 'lettura', sedeId);
  return (await elencoLotti(tx, sedeId, { registrazioneId })).map((r) =>
    lottoPubblico(r, vediCosti),
  );
}

export function rotteLotti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriMateria = z.object({ tenantId: z.uuid(), materiaId: z.uuid() });
  const parametriRegistrazione = schemaParametriSede.extend({ registrazioneId: z.uuid() });
  const parametriLotto = schemaParametriSede.extend({ lottoId: z.uuid() });

  app.get(
    '/materie-prime',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Materie prime dell’azienda (solo attive, salvo `tutte`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutte: z.stringbool().optional() }),
        response: { 200: schemaElencoMateriePrime, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaMaterie(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoMateriePrime(tx, req.query.tutte === true),
      );
      return { materie: righe.map(materiaPubblica) };
    },
  );

  app.get(
    '/materie-prime/anagrafica.csv',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Elenco CSV delle materie prime (anche le disattivate), reimportabile',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      // I nomi dei fornitori sono nel file: serve la lettura dell'anagrafica.
      richiedi(ctx, 'anagrafica', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        const fornitori = new Map((await tuttiIFornitori(tx)).map((f) => [f.id, f.ragioneSociale]));
        const materie = await elencoMateriePrime(tx, true);
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'materia_prima',
          dopo: { formato: 'csv', righe: materie.length },
        });
        return materie.map((m) => [
          m.nome,
          m.categoria ?? '',
          m.unita ?? '',
          m.fornitori
            .map((f) => fornitori.get(f))
            .filter(Boolean)
            .join(' | '),
          m.durataGiorni ?? '',
          siNoTesto(m.attiva),
        ]);
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="materie-prime.csv"')
        .send(
          csv(
            COLONNE_CSV_MATERIE_PRIME.map((c) => c.intestazione),
            righe,
          ),
        );
    },
  );

  app.post(
    '/materie-prime/anagrafica/importa',
    {
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['lotti'],
        summary: 'Import CSV delle materie prime: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      // Come la creazione singola: importa solo chi può già aggiungere una materia prima a mano.
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const chiave = (n: string) => n.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it');
        const fornitori = new Map<string, string>();
        for (const f of await tuttiIFornitori(tx))
          if (!fornitori.has(chiave(f.ragioneSociale)))
            fornitori.set(chiave(f.ragioneSociale), f.id);
        // Già presente: stesso nome (senza badare a maiuscole e spazi).
        const esistenti = new Map(
          (await elencoMateriePrime(tx, true)).map((m) => [chiave(m.nome), m]),
        );
        const analisi = analizzaCsvTabella(b.csv, {
          colonne: COLONNE_CSV_MATERIE_PRIME,
          obbligatori: ['nome'],
          schema: schemaMateriaPrimaCsv,
          campoNome: 'nome',
          prepara: preparaMateriaPrimaCsv,
          chiavi: (d) => [chiave(d.nome)],
          esistente: (d) => esistenti.has(chiave(d.nome)),
        });
        for (const r of analisi.righe) {
          const ignoti = (r.dati?.fornitori ?? []).filter((n) => !fornitori.has(chiave(n)));
          if (ignoti.length > 0)
            r.errori.push(`Fornitori: «${ignoti.join('», «')}» non è tra i fornitori`);
        }
        const fornitoriDi = (d: { fornitori?: string[] | undefined }) => [
          ...new Set((d.fornitori ?? []).flatMap((n) => fornitori.get(chiave(n)) ?? [])),
        ];
        return applicaImportCsv(analisi, b, {
          trova: (d) => esistenti.get(chiave(d.nome)),
          crea: async (d) => {
            const riga = await creaMateriaPrima(tx, {
              tenantId: ctx.tenantId,
              nome: d.nome,
              categoria: d.categoria ?? null,
              unita: d.unita ?? null,
              fornitori: fornitoriDi(d),
              durataGiorni: d.durataGiorni ?? null,
            });
            if (!riga) throw new ErroreApi(409, 'NOME_DUPLICATO', `Nome già presente: ${d.nome}`);
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'materia_prima',
              entitaId: riga.id,
              dopo: { ...materiaPubblica(riga), origine: 'import CSV' },
            });
          },
          aggiorna: async (prima, d, presenti) => {
            // Solo le colonne del file: le altre restano com'erano. «Attiva» non cambia.
            const c = (k: string) => presenti.includes(k);
            const dopo = await modificaMateriaPrima(tx, prima.id, {
              ...(c('nome') ? { nome: d.nome } : {}),
              ...(c('categoria') ? { categoria: d.categoria ?? null } : {}),
              ...(c('unita') ? { unita: d.unita ?? null } : {}),
              ...(c('fornitori') ? { fornitori: fornitoriDi(d) } : {}),
              ...(c('durataGiorni') ? { durataGiorni: d.durataGiorni ?? null } : {}),
            });
            if (!dopo) throw nonTrovato();
            await audit(tx, contestoAudit(ctx), {
              azione: 'modifica',
              entitaTipo: 'materia_prima',
              entitaId: prima.id,
              prima: { ...materiaPubblica(prima) },
              dopo: { ...materiaPubblica(dopo), origine: 'import CSV' },
            });
          },
        });
      });
    },
  );

  app.post(
    '/materie-prime',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Nuova materia prima',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        // F-412: `id` facoltativo deciso dal client, uguale nei nuovi tentativi.
        body: schemaDatiMateriaPrima.extend({ id: z.uuid().optional() }),
        response: { 201: schemaMateriaPrima, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const m = await withTenant(db, contestoDb(ctx), async (tx) => {
        // F-412 (collaudo B-34): stesso id = stesso invio ripetuto ⇒ la materia prima già creata,
        // non un 409 che il browser mostrava come «dati modificati nel frattempo».
        if (b.id) {
          await bloccaChiave(tx, `materia_prima:${b.id}`);
          const esistente = await leggiMateriaPrima(tx, b.id);
          if (esistente) {
            if (esistente.nome !== b.nome)
              throw new ErroreApi(409, 'ID_GIA_USATO', 'Identificativo già usato');
            return materiaPubblica(esistente);
          }
        }
        for (const f of b.fornitori ?? [])
          if (!(await leggiFornitore(tx, f)))
            throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
        const riga = await creaMateriaPrima(tx, {
          ...(b.id ? { id: b.id } : {}),
          tenantId: ctx.tenantId,
          nome: b.nome,
          categoria: b.categoria ?? null,
          unita: b.unita ?? null,
          fornitori: b.fornitori ?? [],
          durataGiorni: b.durataGiorni ?? null,
        });
        if (!riga)
          throw new ErroreApi(
            409,
            'NOME_DUPLICATO',
            'Esiste già una materia prima con questo nome',
          );
        const p = materiaPubblica(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'materia_prima',
          entitaId: riga.id,
          dopo: { ...p },
        });
        return p;
      });
      return reply.code(201).send(m);
    },
  );

  app.patch(
    '/materie-prime/:materiaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Modifica o disattiva una materia prima',
        security: [{ sessione: [] }],
        params: parametriMateria,
        body: schemaModificaMateriaPrima,
        response: { 200: schemaMateriaPrima, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiMateriaPrima(tx, req.params.materiaId);
        if (!prima) throw nonTrovato();
        for (const f of b.fornitori ?? [])
          if (!(await leggiFornitore(tx, f)))
            throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
        const campi = Object.fromEntries(
          (['nome', 'categoria', 'unita', 'fornitori', 'attiva', 'durataGiorni'] as const).flatMap(
            (k) => (b[k] === undefined ? [] : [[k, b[k]]]),
          ),
        );
        let dopo;
        try {
          dopo = await modificaMateriaPrima(tx, prima.id, campi);
        } catch {
          throw new ErroreApi(
            409,
            'NOME_DUPLICATO',
            'Esiste già una materia prima con questo nome',
          );
        }
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'materia_prima',
          entitaId: prima.id,
          prima: materiaPubblica(prima),
          dopo: materiaPubblica(dopo),
        });
        return materiaPubblica(dopo);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/lotti',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Lotti ricevuti nella sede (in giacenza con `giacenza=true`)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriLotti,
        response: { 200: schemaElencoLotti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoLotti(tx, req.params.sedeId, {
          giacenza: req.query.giacenza === true,
          materiaPrimaId: req.query.materiaPrimaId,
          codice: req.query.codice,
        }),
      );
      const vediCosti = can(ctx, 'food_cost', 'lettura', req.params.sedeId);
      return { lotti: righe.map((r) => lottoPubblico(r, vediCosti)) };
    },
  );

  app.get(
    '/sedi/:sedeId/registrazioni/:registrazioneId/lotti',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Lotti registrati con un ricevimento',
        security: [{ sessione: [] }],
        params: parametriRegistrazione,
        response: { 200: schemaElencoLotti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      const lotti = await withTenant(db, contestoDb(ctx), (tx) =>
        lottiDiRegistrazione(tx, ctx, req.params.sedeId, req.params.registrazioneId),
      );
      return { lotti };
    },
  );

  app.post(
    '/sedi/:sedeId/registrazioni/:registrazioneId/lotti',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Aggiunge le righe (lotti) a una registrazione di ricevimento merci',
        security: [{ sessione: [] }],
        params: parametriRegistrazione,
        body: schemaNuoviLotti,
        response: { 201: schemaElencoLotti, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, registrazioneId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const lotti = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRegistrazione(tx, registrazioneId);
        if (r?.sedeId !== sedeId) throw nonTrovato();
        const modello = await leggiModello(tx, r.modelloId);
        if (modello?.tipo !== 'ricevimento') {
          throw new ErroreApi(
            422,
            'NON_RICEVIMENTO',
            'La registrazione non è un ricevimento merci',
          );
        }
        const fornitoreRicevimento = fornitoreDi(r.valori);
        const righe = [];
        for (const riga of req.body.righe) {
          const m = await leggiMateriaPrima(tx, riga.materiaPrimaId);
          if (!m?.attiva)
            throw new ErroreApi(
              422,
              'MATERIA_NON_VALIDA',
              'Materia prima inesistente o disattivata',
            );
          const fornitoreId = riga.fornitoreId ?? fornitoreRicevimento;
          if (fornitoreId && !(await leggiFornitore(tx, fornitoreId)))
            throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
          righe.push({
            tenantId: ctx.tenantId,
            sedeId,
            materiaPrimaId: m.id,
            codice: riga.codice,
            scadenza: riga.scadenza ?? null,
            tipoScadenza: riga.scadenza ? riga.tipoScadenza : null,
            quantita: riga.quantita ?? null,
            unita: riga.unita ?? m.unita,
            fornitoreId,
            registrazioneId: r.id,
            ricevutoIl: r.eseguitaIl,
            creatoDa: ctx.userId,
          });
        }
        for (const [i, riga] of righe.entries()) {
          // Un lotto alla volta: il codice interno va al lotto della sua riga.
          const [l] = await creaLotti(tx, [riga]);
          if (!l) throw new Error('lotto non creato');
          const codiceInterno = await assegnaCodiceInterno(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            lottoId: l.id,
            materiaPrimaId: l.materiaPrimaId,
            ricevutoIl: l.ricevutoIl,
            codice: req.body.righe[i]?.codiceInterno,
          });
          // F-207: costo d'acquisto del lotto, se indicato all'arrivo.
          const costo = req.body.righe[i]?.costo ?? null;
          if (costo)
            await salvaCostoLotto(tx, {
              tenantId: ctx.tenantId,
              sedeId,
              lottoId: l.id,
              costoUnitario: costo.costoUnitario,
              unita: costo.unita,
            });
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'lotto',
            entitaId: l.id,
            sedeId,
            dopo: {
              materiaPrimaId: l.materiaPrimaId,
              codice: l.codice,
              codiceInterno,
              costo,
              scadenza: l.scadenza,
              tipoScadenza: l.tipoScadenza,
              quantita: l.quantita,
              unita: l.unita,
              fornitoreId: l.fornitoreId,
              registrazioneId: l.registrazioneId,
            },
          });
        }
        return lottiDiRegistrazione(tx, ctx, sedeId, r.id);
      });
      return reply.code(201).send({ lotti });
    },
  );

  // F-207: costo d'acquisto di un lotto ricevuto (correzione o aggiunta dopo l'arrivo).
  app.put(
    '/sedi/:sedeId/lotti/:lottoId/costo',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Imposta il costo d’acquisto di un lotto ricevuto',
        security: [{ sessione: [] }],
        params: parametriLotto,
        body: schemaCostoLotto,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const [l] = await elencoLotti(tx, sedeId, { id: lottoId });
        if (!l) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        await salvaCostoLotto(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          lottoId,
          costoUnitario: req.body.costoUnitario,
          unita: req.body.unita,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'lotto',
          entitaId: lottoId,
          sedeId,
          prima: {
            costo:
              l.costoUnitario === null
                ? null
                : { costoUnitario: l.costoUnitario, unita: l.unitaCosto },
          },
          dopo: { costo: req.body },
        });
      });
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/sedi/:sedeId/lotti/:lottoId/esaurito',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Segna un lotto come esaurito (o di nuovo in giacenza)',
        security: [{ sessione: [] }],
        params: parametriLotto,
        body: z.object({ esaurito: z.boolean() }),
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const l = await leggiLotto(tx, lottoId);
        if (l?.sedeId !== sedeId) throw nonTrovato();
        if ((l.esauritoIl !== null) === req.body.esaurito) return;
        await segnaLottoEsaurito(tx, l.id, req.body.esaurito);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'lotto',
          entitaId: l.id,
          sedeId,
          prima: { esaurito: l.esauritoIl !== null },
          dopo: { esaurito: req.body.esaurito },
        });
      });
      return reply.code(204).send(null);
    },
  );

  // F-140: archivio dei DDT della sede.
  app.get(
    '/sedi/:sedeId/ddt',
    {
      schema: {
        tags: ['lotti'],
        summary: 'DDT della sede: ricerca per fornitore, numero e data',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriDdt,
        response: { 200: schemaElencoDdt, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoDdt(tx, req.params.sedeId, req.query),
      );
      return { ddt: righe.map(ddtPubblico) };
    },
  );

  app.post(
    '/sedi/:sedeId/ddt',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Archivia un DDT (foto delle pagine), facoltativamente collegato a un ricevimento',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiDdt,
        response: { 201: schemaDdt, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const b = req.body;
      const d = await withTenant(db, contestoDb(ctx), async (tx) => {
        let fornitoreId = b.fornitoreId ?? null;
        if (b.registrazioneId) {
          const r = await leggiRegistrazione(tx, b.registrazioneId);
          if (r?.sedeId !== sedeId) throw nonTrovato();
          if ((await leggiModello(tx, r.modelloId))?.tipo !== 'ricevimento')
            throw new ErroreApi(
              422,
              'NON_RICEVIMENTO',
              'La registrazione non è un ricevimento merci',
            );
          fornitoreId ??= fornitoreDi(r.valori);
        }
        if (fornitoreId && !(await leggiFornitore(tx, fornitoreId)))
          throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
        for (const id of b.pagine) {
          const f = await leggiFile(tx, id);
          if (f?.stato !== 'caricato' || f.funzionalita !== 'registri' || f.sedeId !== sedeId)
            throw new ErroreApi(422, 'FILE_NON_VALIDO', 'Pagina non caricata o di un’altra sede');
        }
        const riga = await creaDdt(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          fornitoreId,
          numero: b.numero,
          data: b.data,
          registrazioneId: b.registrazioneId ?? null,
          pagine: b.pagine,
          note: b.note ?? null,
          creatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'ddt',
          entitaId: riga.id,
          sedeId,
          dopo: {
            numero: riga.numero,
            data: riga.data,
            fornitoreId: riga.fornitoreId,
            registrazioneId: riga.registrazioneId,
            pagine: riga.pagine,
          },
        });
        const f = riga.fornitoreId ? await leggiFornitore(tx, riga.fornitoreId) : null;
        return ddtPubblico({ ddt: riga, fornitore: f?.ragioneSociale ?? null });
      });
      return reply.code(201).send(d);
    },
  );
}
