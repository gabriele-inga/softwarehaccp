/**
 * F-226 (docs/06): planimetria di ogni locale della sede con attrezzature, punti di controllo,
 * note e frecce di flusso. L'immagine riusa il meccanismo della planimetria degli infestanti
 * (F-042/F-156: file PNG/JPEG/WebP caricato per la sede, URL firmato a scadenza breve).
 * Lettura con `registri` in lettura (come la planimetria degli infestanti), modifica con
 * `config_registri` gestione (come attrezzature e punti); ogni salvataggio va nell'audit.
 */
import {
  audit,
  elencoAttrezzature,
  elencoPlanimetrie,
  elencoPunti,
  leggiFile,
  leggiLocale,
  leggiPlanimetriaLocale,
  leggiSede,
  salvaPlanimetriaLocale,
  withTenant,
  type Db,
  type RigaPlanimetriaLocale,
  type Tx,
} from '@haccp/db';
import {
  can,
  schemaElencoPlanimetrie,
  schemaErrore,
  schemaParametriLocale,
  schemaParametriSede,
  schemaPlanimetriaLocale,
  schemaSalvaPlanimetria,
  TIPI_PLANIMETRIA,
  planimetriaPubblica,
  type ElementoPlanimetria,
  type ElencoPlanimetrie,
  type PlanimetriaLocale,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import type { ArchivioFile } from '../file/archivio.js';
import { SCADENZA_URL_SECONDI } from '../file/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const TIPI = new Set<string>(TIPI_PLANIMETRIA);

/** Nomi attuali di attrezzature e punti della sede, con lo stato attivo. */
async function anagrafiche(tx: Tx, sedeId: string) {
  const voci = new Map<string, ElementoPlanimetria>();
  for (const a of await elencoAttrezzature(tx, sedeId))
    voci.set(a.id, { tipo: 'attrezzatura', nome: a.nome, attivo: a.attiva });
  for (const p of await elencoPunti(tx, sedeId))
    voci.set(p.id, { tipo: 'punto', nome: p.nome, attivo: p.attivo });
  return voci;
}

/**
 * Planimetrie dei locali della sede nella forma pubblica: le etichette di attrezzature e punti
 * sono i nomi attuali (riferimenti non più trovati: scartati). Usata anche da ispezione e PDF.
 */
export async function planimetrieSede(tx: Tx, sedeId: string): Promise<PlanimetriaLocale[]> {
  const righe = await elencoPlanimetrie(tx, sedeId);
  if (righe.length === 0) return [];
  const elementi = await anagrafiche(tx, sedeId);
  return righe.map((r) => planimetriaPubblica(r, elementi));
}

/** Contenuto confrontato nell'audit (prima/dopo). */
const perAudit = (r: Pick<RigaPlanimetriaLocale, 'fileId' | 'marcatori' | 'flussi' | 'note'>) => ({
  fileId: r.fileId,
  marcatori: r.marcatori,
  flussi: r.flussi,
  note: r.note,
});

export function rottePlanimetrie(
  istanza: FastifyInstance,
  { db, archivio }: { db: Db; archivio: ArchivioFile },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/planimetrie',
    {
      schema: {
        tags: ['registri'],
        summary: 'Planimetrie dei locali della sede con attrezzature, punti e flussi',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoPlanimetrie, ...errori },
      },
    },
    async (req): Promise<ElencoPlanimetrie> => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const { planimetrie, file, sede } = await withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await leggiSede(tx, sedeId);
        if (!s) throw nonTrovato();
        const p = await planimetrieSede(tx, sedeId);
        const file = new Map<string, Awaited<ReturnType<typeof leggiFile>>>();
        for (const x of p) if (x.fileId) file.set(x.fileId, await leggiFile(tx, x.fileId));
        return { planimetrie: p, file, sede: s };
      });
      const url = async (fileId: string | null) => {
        const f = fileId ? file.get(fileId) : null;
        // Un file bloccato dall'antivirus non si mostra: resta il disegno su foglio bianco.
        if (f?.stato !== 'caricato' || f.statoScansione === 'infetto') return null;
        return archivio.urlScaricamento(f.chiaveStorage, {
          nome: f.nomeOriginale,
          mime: f.mime,
          scadenzaSecondi: SCADENZA_URL_SECONDI,
        });
      };
      return {
        planimetrie: await Promise.all(
          planimetrie.map(async (p) => ({ ...p, url: await url(p.fileId) })),
        ),
        planimetriaSedeFileId: sede.planimetriaInfestantiFileId,
        puoModificare: can(ctx, 'config_registri', 'gestione', sedeId),
      };
    },
  );

  app.put(
    '/sedi/:sedeId/locali/:localeId/planimetria',
    {
      schema: {
        tags: ['registri'],
        summary: 'Salva la planimetria del locale (immagine, attrezzature, punti, note e flussi)',
        security: [{ sessione: [] }],
        params: schemaParametriLocale,
        body: schemaSalvaPlanimetria,
        response: { 200: schemaPlanimetriaLocale, ...errori },
      },
    },
    async (req): Promise<PlanimetriaLocale> => {
      const ctx = contesto(req);
      const { sedeId, localeId } = req.params;
      const b = req.body;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const l = await leggiLocale(tx, localeId);
        if (l?.sedeId !== sedeId || l.archiviatoIl) throw nonTrovato();
        if (b.fileId) {
          const f = await leggiFile(tx, b.fileId);
          if (
            f?.stato !== 'caricato' ||
            f.statoScansione === 'infetto' ||
            !TIPI.has(f.mime) ||
            (f.sedeId !== null && f.sedeId !== sedeId)
          )
            throw new ErroreApi(
              422,
              'PLANIMETRIA_NON_VALIDA',
              'La planimetria deve essere un’immagine PNG, JPEG o WebP già caricata per questa sede',
            );
        }
        // Attrezzature e punti solo della stessa sede (RLS non basta: altre sedi visibili).
        const voci = await anagrafiche(tx, sedeId);
        for (const m of b.marcatori) {
          if (m.tipo === 'nota') continue;
          const v = m.riferimentoId ? voci.get(m.riferimentoId) : undefined;
          if (v?.tipo !== m.tipo)
            throw new ErroreApi(
              422,
              'ELEMENTO_NON_VALIDO',
              'Attrezzatura o punto di controllo non trovato in questa sede',
            );
        }
        const marcatori = b.marcatori.map((m) => ({
          ...m,
          // Il nome di attrezzature e punti si legge sempre dall'anagrafica.
          etichetta: m.tipo === 'nota' ? m.etichetta : null,
          riferimentoId: m.tipo === 'nota' ? null : m.riferimentoId,
        }));
        const prima = await leggiPlanimetriaLocale(tx, localeId);
        const r = await salvaPlanimetriaLocale(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          localeId,
          fileId: b.fileId,
          proporzione: Math.round(b.proporzione * 10_000) / 10_000,
          marcatori,
          flussi: b.flussi,
          note: b.note || null,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'planimetria_locale',
          entitaId: r.id,
          sedeId,
          prima: prima ? perAudit(prima) : null,
          dopo: { localeId, ...perAudit(r) },
        });
        const [pubblica] = (await planimetrieSede(tx, sedeId)).filter((p) => p.id === r.id);
        if (!pubblica) throw nonTrovato();
        return pubblica;
      });
    },
  );
}
