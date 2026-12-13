/**
 * F-249: avviso al consumatore di un richiamo (F-244) e avviso di revoca, sul «Modello standard per
 * i richiami» del Ministero della Salute (docs/ricerche/F-244-richiami.md, docs/06).
 *
 * - Lettura con `richiami` in lettura.
 * - Salvataggio e stampa con l'approvazione su `richiami`, come apertura e chiusura del registro.
 * - Solo i richiami al consumatore (tipo `richiamo`) hanno l'avviso.
 * - Le foto sono file confermati della stessa sede, funzionalità `richiami`, immagini.
 * - La stampa vuole i campi obbligatori e almeno una foto; prima stampa e ristampe vanno
 *   nell'audit.
 *
 * Il software non pubblica e non invia nulla all'autorità.
 */
import {
  audit,
  elencoAvvisiRichiamo,
  leggiAvvisoRichiamo,
  leggiAzienda,
  leggiFile,
  leggiRichiamo,
  leggiSede,
  nomiUtenti,
  registraStampaAvvisoRichiamo,
  salvaAvvisoRichiamo,
  withTenant,
  type Db,
  type RigaAvvisoRichiamo,
  type RigaRichiamo,
  type Tx,
} from '@haccp/db';
import {
  mancanzeAvvisoRichiamo,
  schemaAlberoTracciabilita,
  schemaAvvisiRichiamo,
  schemaAvvisoRichiamo,
  schemaCampiAvvisoRichiamo,
  schemaDatiAvvisoRichiamo,
  schemaErrore,
  schemaParametriSede,
  TIPI_AVVISO_RICHIAMO,
  type AvvisoRichiamo,
  type CampiAvvisoRichiamo,
  type CanaleDiffusioneRichiamo,
  type PassoPromemoriaRichiamo,
  type TipoAvvisoRichiamo,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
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
const IMMAGINI = ['image/jpeg', 'image/png', 'image/webp'];

function voce(r: RigaAvvisoRichiamo, nomi: Map<string, string>): AvvisoRichiamo {
  return {
    id: r.id,
    richiamoId: r.richiamoId,
    tipo: r.tipo as TipoAvvisoRichiamo,
    campi: schemaCampiAvvisoRichiamo.parse(r.campi),
    foto1FileId: r.foto1FileId,
    foto2FileId: r.foto2FileId,
    canali: r.canali as CanaleDiffusioneRichiamo[],
    promemoria: r.promemoria as PassoPromemoriaRichiamo[],
    aggiornatoIl: r.aggiornatoIl.toISOString(),
    aggiornatoDa: nomi.get(r.aggiornatoDa) ?? '',
    stampe: r.stampe,
    ultimaStampaIl: r.ultimaStampaIl?.toISOString() ?? null,
  };
}

/** Data di oggi nel fuso dell'app (Europe/Rome), aaaa-mm-gg. */
const oggi = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

/** Campi che il registro conosce già: lotto, prodotto, produttore, scadenza, operatore, sede. */
async function proposta(tx: Tx, r: RigaRichiamo, tenantId: string): Promise<CampiAvvisoRichiamo> {
  const origine = schemaAlberoTracciabilita.parse(r.albero).origine;
  const azienda = await leggiAzienda(tx, tenantId);
  const sede = await leggiSede(tx, r.sedeId);
  const indirizzo = sede
    ? [
        sede.indirizzo,
        [sede.cap, sede.comune].filter(Boolean).join(' '),
        sede.provincia ? `(${sede.provincia})` : '',
      ]
        .filter(Boolean)
        .join(', ')
        .replace(', (', ' (')
    : '';
  const [a, m, g] = (origine.scadenza ?? '').split('-');
  const operatore = azienda?.ragioneSociale ?? '';
  return schemaCampiAvvisoRichiamo.parse({
    data: oggi(),
    denominazione: origine.nome,
    operatore,
    lotto: origine.codice,
    // Materia prima: il produttore è il fornitore; lotto prodotto in sede: l'azienda stessa.
    produttore: origine.tipo === 'materia' ? (origine.fornitore ?? '') : operatore,
    sedeStabilimento: origine.tipo === 'produzione' ? indirizzo : '',
    scadenza: origine.scadenza ? `${g ?? ''}/${m ?? ''}/${a ?? ''}` : '',
    motivo: r.motivo,
  });
}

/** Il file è una foto confermata della sede, caricata per i richiami e non bloccata? */
async function verificaFoto(tx: Tx, sedeId: string, fileId: string | null): Promise<void> {
  if (!fileId) return;
  const f = await leggiFile(tx, fileId);
  if (
    f?.stato !== 'caricato' ||
    f.funzionalita !== 'richiami' ||
    f.sedeId !== sedeId ||
    !IMMAGINI.includes(f.mime) ||
    f.statoScansione === 'infetto'
  ) {
    throw new ErroreApi(422, 'FILE_NON_VALIDO', 'Foto del prodotto non valida');
  }
}

/** Il richiamo della sede, solo se è un richiamo al consumatore. */
async function richiamoConAvviso(tx: Tx, sedeId: string, id: string): Promise<RigaRichiamo> {
  const r = await leggiRichiamo(tx, sedeId, id);
  if (!r) throw nonTrovato();
  if (r.tipo !== 'richiamo') {
    throw new ErroreApi(
      409,
      'AVVISO_NON_PREVISTO',
      'L’avviso al consumatore si prepara solo per i richiami al consumatore',
    );
  }
  return r;
}

export function rotteAvvisiRichiamo(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = schemaParametriSede.extend({ richiamoId: z.uuid() });
  const parametriTipo = parametri.extend({ tipo: z.enum(TIPI_AVVISO_RICHIAMO) });

  app.get(
    '/sedi/:sedeId/richiami/:richiamoId/avvisi',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Avvisi al consumatore e di revoca del richiamo, con i campi proposti',
        security: [{ sessione: [] }],
        params: parametri,
        response: { 200: schemaAvvisiRichiamo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, richiamoId } = req.params;
      richiedi(ctx, 'richiami', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRichiamo(tx, sedeId, richiamoId);
        if (!r) throw nonTrovato();
        const righe = await elencoAvvisiRichiamo(tx, sedeId, richiamoId);
        const nomi = await nomiUtenti(
          tx,
          righe.map((a) => a.aggiornatoDa),
        );
        return {
          consentito: r.tipo === 'richiamo',
          avvisi: righe.map((a) => voce(a, nomi)),
          proposta: await proposta(tx, r, ctx.tenantId),
        };
      });
    },
  );

  app.put(
    '/sedi/:sedeId/richiami/:richiamoId/avvisi/:tipo',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Salva l’avviso al consumatore o di revoca (anche incompleto)',
        security: [{ sessione: [] }],
        params: parametriTipo,
        body: schemaDatiAvvisoRichiamo,
        response: { 200: schemaAvvisoRichiamo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, richiamoId, tipo } = req.params;
      richiedi(ctx, 'richiami', 'approvazione', sedeId);
      const d = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await richiamoConAvviso(tx, sedeId, richiamoId);
        await verificaFoto(tx, sedeId, d.foto1FileId);
        await verificaFoto(tx, sedeId, d.foto2FileId);
        const prima = await leggiAvvisoRichiamo(tx, sedeId, richiamoId, tipo);
        const a = await salvaAvvisoRichiamo(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          richiamoId,
          tipo,
          campi: d.campi,
          foto1FileId: d.foto1FileId,
          foto2FileId: d.foto2FileId,
          canali: d.canali,
          promemoria: d.promemoria,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'avviso_richiamo',
          entitaId: a.id,
          sedeId,
          ...(prima
            ? {
                prima: {
                  campi: prima.campi,
                  canali: prima.canali,
                  promemoria: prima.promemoria,
                },
              }
            : {}),
          dopo: {
            tipo,
            richiamoId,
            campi: d.campi,
            foto: [d.foto1FileId, d.foto2FileId].filter(Boolean),
            canali: d.canali,
            promemoria: d.promemoria,
          },
        });
        const nomi = await nomiUtenti(tx, [ctx.userId]);
        return voce(a, nomi);
      });
    },
  );

  app.post(
    '/sedi/:sedeId/richiami/:richiamoId/avvisi/:tipo/stampa',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registra la stampa dell’avviso (campi obbligatori e almeno una foto)',
        security: [{ sessione: [] }],
        params: parametriTipo,
        response: { 200: schemaAvvisoRichiamo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, richiamoId, tipo } = req.params;
      richiedi(ctx, 'richiami', 'approvazione', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await richiamoConAvviso(tx, sedeId, richiamoId);
        const a = await leggiAvvisoRichiamo(tx, sedeId, richiamoId, tipo);
        if (!a) throw nonTrovato();
        const mancano = mancanzeAvvisoRichiamo({
          campi: schemaCampiAvvisoRichiamo.parse(a.campi),
          foto1FileId: a.foto1FileId,
          foto2FileId: a.foto2FileId,
        });
        if (mancano.length > 0) {
          throw new ErroreApi(
            409,
            'AVVISO_INCOMPLETO',
            `Completa l’avviso prima di stamparlo (mancano: ${mancano.join(', ')})`,
          );
        }
        const s = await registraStampaAvvisoRichiamo(tx, sedeId, a.id);
        if (!s) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: s.stampe > 1 ? 'ristampa' : 'crea',
          entitaTipo: 'avviso_richiamo_stampa',
          entitaId: s.id,
          sedeId,
          dopo: { tipo, richiamoId, stampa: s.stampe },
        });
        const nomi = await nomiUtenti(tx, [s.aggiornatoDa]);
        return voce(s, nomi);
      });
    },
  );
}
