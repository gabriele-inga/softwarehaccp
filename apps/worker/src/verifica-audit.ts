import {
  hashCatenaAccessiA,
  hashCatenaAuditA,
  testaCatenaAccessi,
  testaCatenaAudit,
  verificaCatenaAccessi,
  verificaCatenaAudit,
  type PuntoCatena,
} from '@haccp/db';
import { z } from 'zod';
import { catenaTenant, type ArchivioAncore } from './archivio-ancore.js';
import { contestoSistema, definisciJob, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';
import type { Log } from './log.js';

/** Ogni lunedì alle 04:15 (Europe/Rome), fuori dalle ore di servizio (docs/09 "Garanzie" 3). */
export const CRON_VERIFICA_AUDIT = '15 4 * * 1';
export const NOME_VERIFICA_AUDIT = 'verifica-audit';
export const NOME_VERIFICA_AUDIT_TENANT = 'verifica-audit-tenant';
export const NOME_VERIFICA_AUDIT_ACCESSI = 'verifica-audit-accessi';

export type AvvisoIntegrita =
  | {
      tipo: 'catena_rotta';
      catena: string;
      primoAnelloRotto: number;
      motivo: string;
    }
  | {
      tipo: 'ancora_discordante';
      catena: string;
      progressivo: number;
      hashAncorato: string;
      hashAttuale: string | null;
    };

/** Segnala all'operatore piattaforma un problema di integrità dell'audit. */
export type Avvisa = (avviso: AvvisoIntegrita, log: Log) => Promise<void>;

/** Default: riga di log `errore` riconoscibile, da cui parte l'allarme del monitoraggio. */
export const avvisaNelLog: Avvisa = (avviso, log) => {
  log('errore', 'ALLARME integrità audit', { ...avviso });
  return Promise.resolve();
};

interface Catena {
  nome: string;
  verifica(): Promise<
    { valida: true } | { valida: false; primoAnelloRotto: number; motivo: string }
  >;
  testa(): Promise<PuntoCatena | null>;
  hashA(progressivo: number): Promise<string | null>;
}

interface Dipendenze {
  archivio: ArchivioAncore;
  avvisa?: Avvisa;
  adesso?: () => Date;
}

/**
 * Verifica la catena, confronta l'ultima ancora esterna con la catena attuale e salva la nuova
 * testa. Con un problema la testa **non** viene salvata: l'ancora buona resta il riferimento e
 * l'allarme si ripete a ogni esecuzione finché qualcuno non interviene.
 */
export async function verificaEAncora(c: Catena, d: Dipendenze, log: Log): Promise<boolean> {
  const avvisa = d.avvisa ?? avvisaNelLog;
  let integra = true;

  const esito = await c.verifica();
  if (!esito.valida) {
    integra = false;
    await avvisa(
      {
        tipo: 'catena_rotta',
        catena: c.nome,
        primoAnelloRotto: esito.primoAnelloRotto,
        motivo: esito.motivo,
      },
      log,
    );
  }

  const ancora = await d.archivio.ultima(c.nome);
  if (ancora) {
    const attuale = await c.hashA(ancora.progressivo);
    if (attuale !== ancora.hash) {
      integra = false;
      await avvisa(
        {
          tipo: 'ancora_discordante',
          catena: c.nome,
          progressivo: ancora.progressivo,
          hashAncorato: ancora.hash,
          hashAttuale: attuale,
        },
        log,
      );
    }
  }

  const testa = await c.testa();
  if (
    integra &&
    testa &&
    (testa.progressivo !== ancora?.progressivo || testa.hash !== ancora.hash)
  ) {
    const il = (d.adesso?.() ?? new Date()).toISOString();
    await d.archivio.salva({
      catena: c.nome,
      progressivo: testa.progressivo,
      hash: testa.hash,
      il,
    });
    log('info', 'testa della catena di audit ancorata', { catena: c.nome, ...testa, il });
  }
  return integra;
}

/** Job della verifica settimanale: fan-out sui tenant + catena degli accessi. */
export function jobVerificaAudit(d: Dipendenze): DefinizioneJob[] {
  const perTenant = definisciJob({
    nome: NOME_VERIFICA_AUDIT_TENANT,
    dati: z.object({ tenantId: z.uuid() }),
    esegui: async ({ tenantId }, { db, log }) => {
      const ctx = contestoSistema(tenantId);
      await verificaEAncora(
        {
          nome: catenaTenant(tenantId),
          verifica: () => verificaCatenaAudit(db, ctx),
          testa: () => testaCatenaAudit(db, ctx),
          hashA: (p) => hashCatenaAuditA(db, ctx, p),
        },
        d,
        log,
      );
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_VERIFICA_AUDIT,
    cron: CRON_VERIFICA_AUDIT,
    job: perTenant,
    dati: {},
    finestraSecondi: 86_400,
  });
  const accessi = definisciJob({
    nome: NOME_VERIFICA_AUDIT_ACCESSI,
    dati: z.object({}).strict(),
    ricorrenza: { cron: CRON_VERIFICA_AUDIT, dati: {} },
    esegui: async (_, { db, log }) => {
      await verificaEAncora(
        {
          nome: 'accessi',
          verifica: () => verificaCatenaAccessi(db),
          testa: () => testaCatenaAccessi(db),
          hashA: (p) => hashCatenaAccessiA(db, p),
        },
        d,
        log,
      );
    },
  });
  return [fanOut, perTenant, accessi] as DefinizioneJob[];
}
