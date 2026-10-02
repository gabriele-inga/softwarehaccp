/**
 * Pianificazione dei controlli (F-029): ogni ora, per ogni tenant non disdetto, chiude come
 * `mancato` le finestre scadute senza registrazione e porta i controlli attesi fino
 * all'orizzonte di pianificazione (le finestre già iniziate non si toccano). L'api fa lo stesso
 * per un punto appena configurato, così i controlli compaiono subito.
 * F-068: il job `controlli-mancati` (ogni 5 minuti) chiude i mancati anche tra un'ora e
 * l'altra; quelli dei punti attivi e configurati generano l'evento `controllo.mancato`, una
 * notifica per sede e per esecuzione con l'elenco dei punti (destinatari dalle regole, F-067).
 */
import {
  type Tx,
  accodaNotifica,
  allineaAttesi,
  audit,
  descriviMancati,
  puntiDaPianificare,
  segnaMancati,
} from '@haccp/db';
import { finestreDelPunto } from '@haccp/shared';
import { z } from 'zod';
import { contestoSistema, jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

/** Ogni ora al minuto 5. */
export const CRON_PIANIFICAZIONE = '5 * * * *';
export const NOME_PIANIFICAZIONE = 'pianificazione';
export const NOME_PIANIFICAZIONE_TENANT = 'pianificazione-tenant';

/** F-068: chiude le finestre scadute, con audit di sistema e avviso per sede. */
async function chiudiMancati(tx: Tx, tenantId: string, ora: Date): Promise<number> {
  const chiusi = await segnaMancati(tx, ora);
  if (chiusi.length === 0) return 0;
  await audit(tx, contestoSistema(tenantId), {
    azione: 'segna_mancati',
    entitaTipo: 'controllo_atteso',
    dopo: { mancati: chiusi.length },
  });
  const perSede = new Map<string, { nome: string; punti: Map<string, number> }>();
  for (const m of await descriviMancati(tx, chiusi)) {
    const g = perSede.get(m.sedeId) ?? { nome: m.sedeNome, punti: new Map<string, number>() };
    g.punti.set(m.puntoNome, (g.punti.get(m.puntoNome) ?? 0) + 1);
    perSede.set(m.sedeId, g);
  }
  for (const [sedeId, g] of perSede) {
    const n = [...g.punti.values()].reduce((x, y) => x + y, 0);
    await accodaNotifica(tx, {
      tenantId,
      sedeId,
      evento: 'controllo.mancato',
      chiave: `mancati:${sedeId}:${ora.toISOString()}`,
      titolo:
        n === 1
          ? `Controllo non effettuato: ${g.nome}`
          : `${String(n)} controlli non effettuati: ${g.nome}`,
      corpo: [...g.punti].map(([nome, k]) => (k > 1 ? `${nome} (${String(k)})` : nome)).join(', '),
      link: `/t/${tenantId}/oggi`,
      ruoli: ['responsabile_haccp'], // ESEMPIO – da definire con le regole di notifica (F-067)
    });
  }
  return chiusi.length;
}

/** Ogni 5 minuti. */
export const CRON_MANCATI = '*/5 * * * *';
export const NOME_MANCATI = 'controlli-mancati';
export const NOME_MANCATI_TENANT = 'controlli-mancati-tenant';

export function jobControlliMancati(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_MANCATI_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const mancati = await chiudiMancati(tx, tenantId, adesso());
      if (mancati > 0) log('info', 'controlli mancati', { tenantId, mancati });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_MANCATI,
    cron: CRON_MANCATI,
    job: perTenant,
    dati: {},
    finestraSecondi: 300,
  });
  return [fanOut, perTenant as DefinizioneJob];
}

export function jobPianificazione(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_PIANIFICAZIONE_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const ora = adesso();
      const mancati = await chiudiMancati(tx, tenantId, ora);
      let inserite = 0;
      let annullate = 0;
      for (const p of await puntiDaPianificare(tx)) {
        const r = await allineaAttesi(tx, p, finestreDelPunto(p, ora), ora);
        inserite += r.inserite;
        annullate += r.annullate;
      }
      log('info', 'pianificazione dei controlli', { tenantId, mancati, inserite, annullate });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_PIANIFICAZIONE,
    cron: CRON_PIANIFICAZIONE,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
