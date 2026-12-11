/**
 * Formazione del personale (F-059, docs/06): attestati per addetto con scadenza inserita a mano
 * (Q-015). Lettura con `formazione`: chi legge l'anagrafica vede gli addetti delle sue sedi (o
 * senza sede), gli altri (es. il Dipendente) solo i propri attestati. Scrittura con
 * `formazione` in scrittura. Le scadenze entrano in `GET /scadenze`.
 */
import {
  addettoDiUtente,
  attestatoDiFile,
  audit,
  creaAttestato,
  elencoAddetti,
  elencoAttestati,
  leggiAttestato,
  leggiFile,
  modificaAttestato,
  withTenant,
  type Db,
  type RigaAddetto,
  type RigaAttestato,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  schemaAttestato,
  schemaDatiAttestato,
  schemaElencoAttestati,
  schemaErrore,
  schemaFiltriAttestati,
  schemaModificaAttestato,
  statoScadenza,
  type Attestato,
  type Scadenza,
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

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const CAMPI = [
  'tipo',
  'ente',
  'rilasciatoIl',
  'scadeIl',
  'preavvisoGiorni',
  'fileId',
  'attivo',
] as const;

/** Addetti di cui chi chiede vede gli attestati (eventualmente solo quelli della sede). */
async function addettiVisibili(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
): Promise<RigaAddetto[]> {
  if (!can(ctx, 'anagrafica', 'lettura')) {
    const proprio = await addettoDiUtente(tx, ctx.userId);
    return proprio ? [proprio] : [];
  }
  const tutti = await elencoAddetti(tx, {});
  return tutti.filter(
    (a) =>
      (ctx.sedi === '*' || a.sedi.length === 0 || a.sedi.some((s) => ctx.sedi.includes(s))) &&
      (!sede || a.sedi.length === 0 || a.sedi.includes(sede)),
  );
}

const nomeAddetto = (a: RigaAddetto) => `${a.nome} ${a.cognome}`;

function pubblico(r: RigaAttestato, addetti: readonly RigaAddetto[], oggi: string): Attestato {
  const a = addetti.find((x) => x.id === r.addettoId);
  return {
    id: r.id,
    addettoId: r.addettoId,
    addetto: a ? nomeAddetto(a) : '',
    tipo: r.tipo,
    ente: r.ente,
    rilasciatoIl: r.rilasciatoIl,
    scadeIl: r.scadeIl,
    preavvisoGiorni: r.preavvisoGiorni,
    fileId: r.fileId,
    attivo: r.attivo,
    statoScadenza: statoScadenza(r.scadeIl, r.preavvisoGiorni, oggi),
  };
}

/** F-148: attestati attivi non scaduti degli addetti della sede visibili a chi chiede. */
export async function attestatiValidi(tx: Tx, ctx: ContestoRichiesta, sede: string) {
  const addetti = await addettiVisibili(tx, ctx, sede);
  const oggi = dataLocale(new Date());
  const righe = await elencoAttestati(tx, { addetti: addetti.map((a) => a.id), soloAttivi: true });
  return righe
    .map((r) => pubblico(r, addetti, oggi))
    .filter((a) => a.statoScadenza !== 'scaduto')
    .map((a) => ({ id: a.id, addetto: a.addetto, tipo: a.tipo, scadeIl: a.scadeIl }));
}

/**
 * F-229: addetti attivi della sede (o senza sede) visibili a chi chiede e stato dei loro
 * attestati attivi. "In scadenza" usa il preavviso inserito su ogni attestato.
 */
export async function riepilogoFormazione(tx: Tx, ctx: ContestoRichiesta, sede: string) {
  const addetti = (await addettiVisibili(tx, ctx, sede)).filter((a) => a.attivo);
  const oggi = dataLocale(new Date());
  const righe = await elencoAttestati(tx, { addetti: addetti.map((a) => a.id), soloAttivi: true });
  const stati = righe.map((r) => ({
    addettoId: r.addettoId,
    stato: statoScadenza(r.scadeIl, r.preavvisoGiorni, oggi),
  }));
  const conValido = new Set(stati.filter((s) => s.stato !== 'scaduto').map((s) => s.addettoId));
  return {
    addetti: addetti.length,
    senzaAttestatoValido: addetti.filter((a) => !conValido.has(a.id)).length,
    scaduti: stati.filter((s) => s.stato === 'scaduto').length,
    inScadenza: stati.filter((s) => s.stato === 'in_scadenza').length,
  };
}

/** F-059: attestati attivi scaduti o nel preavviso, per chi li può vedere. */
export async function scadenzeFormazione(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  tutte = false,
): Promise<Scadenza[]> {
  if (!can(ctx, 'formazione', 'lettura', sede)) return [];
  const addetti = await addettiVisibili(tx, ctx, sede);
  const oggi = dataLocale(new Date());
  const righe = await elencoAttestati(tx, {
    addetti: addetti.map((a) => a.id),
    soloAttivi: true,
  });
  return righe.flatMap((r) => {
    const stato = statoScadenza(r.scadeIl, r.preavvisoGiorni, oggi);
    const a = addetti.find((x) => x.id === r.addettoId);
    return r.scadeIl &&
      a &&
      (stato === 'in_scadenza' || stato === 'scaduto' || (tutte && stato === 'valido'))
      ? [
          {
            tipo: 'formazione' as const,
            id: r.id,
            addettoId: r.addettoId,
            titolo: `${nomeAddetto(a)}: ${r.tipo}`,
            sedeId: null,
            scadenza: r.scadeIl,
            stato,
          },
        ]
      : [];
  });
}

/**
 * F-158: chi può aprire il file di formazione: chi vede l'attestato che lo contiene; un file non
 * ancora collegato solo chi può scrivere attestati (sta compilando il modulo).
 */
export async function puoAprireFileFormazione(
  tx: Tx,
  ctx: ContestoRichiesta,
  fileId: string,
): Promise<boolean> {
  const a = await attestatoDiFile(tx, fileId);
  if (!a) return can(ctx, 'formazione', 'scrittura');
  return (await addettiVisibili(tx, ctx)).some((x) => x.id === a.addettoId);
}

async function controllaFile(tx: Tx, fileId: string | null | undefined) {
  if (!fileId) return;
  const f = await leggiFile(tx, fileId);
  if (f?.stato !== 'caricato' || f.funzionalita !== 'formazione') {
    throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File dell’attestato non caricato');
  }
}

export function rotteFormazione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = z.object({ tenantId: z.uuid(), attestatoId: z.uuid() });

  app.get(
    '/formazione/attestati',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Attestati di formazione visibili (il Dipendente vede solo i propri)',
        security: [{ sessione: [] }],
        querystring: schemaFiltriAttestati,
        response: { 200: schemaElencoAttestati, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'formazione', 'lettura');
      const oggi = dataLocale(new Date());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const addetti = (await addettiVisibili(tx, ctx)).filter(
          (a) => !req.query.addetto || a.id === req.query.addetto,
        );
        const righe = await elencoAttestati(tx, {
          addetti: addetti.map((a) => a.id),
          soloAttivi: !req.query.archiviati,
        });
        return { attestati: righe.map((r) => pubblico(r, addetti, oggi)) };
      });
    },
  );

  app.post(
    '/formazione/attestati',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Nuovo attestato (scadenza inserita a mano, nessuna validità calcolata)',
        security: [{ sessione: [] }],
        body: schemaDatiAttestato,
        response: { 201: schemaAttestato, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'formazione', 'scrittura');
      const b = req.body;
      const a = await withTenant(db, contestoDb(ctx), async (tx) => {
        const addetti = await addettiVisibili(tx, ctx);
        if (!addetti.some((x) => x.id === b.addettoId)) throw nonTrovato();
        await controllaFile(tx, b.fileId);
        const riga = await creaAttestato(tx, {
          tenantId: ctx.tenantId,
          addettoId: b.addettoId,
          tipo: b.tipo,
          ente: b.ente ?? null,
          rilasciatoIl: b.rilasciatoIl,
          scadeIl: b.scadeIl ?? null,
          preavvisoGiorni: b.preavvisoGiorni ?? null,
          fileId: b.fileId ?? null,
        });
        const p = pubblico(riga, addetti, dataLocale(new Date()));
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'attestato_formazione',
          entitaId: riga.id,
          dopo: { addettoId: p.addettoId, ...Object.fromEntries(CAMPI.map((k) => [k, p[k]])) },
        });
        return p;
      });
      return reply.code(201).send(a);
    },
  );

  app.patch(
    '/formazione/attestati/:attestatoId',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Modifica o archivia un attestato',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaModificaAttestato,
        response: { 200: schemaAttestato, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'formazione', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiAttestato(tx, req.params.attestatoId);
        const addetti = await addettiVisibili(tx, ctx);
        if (!prima || !addetti.some((x) => x.id === prima.addettoId)) throw nonTrovato();
        await controllaFile(tx, b.fileId);
        const campi = Object.fromEntries(
          CAMPI.flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        const scade = b.scadeIl === undefined ? prima.scadeIl : b.scadeIl;
        const rilascio = b.rilasciatoIl ?? prima.rilasciatoIl;
        if (scade && scade < rilascio) {
          throw new ErroreApi(422, 'DATE_NON_VALIDE', 'La scadenza non può precedere il rilascio');
        }
        const dopo = await modificaAttestato(tx, prima.id, campi);
        if (!dopo) throw nonTrovato();
        const oggi = dataLocale(new Date());
        const [p, d] = [pubblico(prima, addetti, oggi), pubblico(dopo, addetti, oggi)];
        const cambiati = CAMPI.filter((k) => p[k] !== d[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'attestato_formazione',
            entitaId: prima.id,
            prima: Object.fromEntries(cambiati.map((k) => [k, p[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, d[k]])),
          });
        }
        return d;
      });
    },
  );
}
