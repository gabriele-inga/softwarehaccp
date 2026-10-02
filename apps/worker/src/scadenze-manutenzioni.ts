/**
 * Scadenze delle manutenzioni (F-157): ogni ora, per ogni tenant, i piani attivi scaduti e non
 * ancora notificati generano una notifica ai responsabili HACCP e agli amministratori della
 * sede, una sola volta per scadenza (un intervento sposta la data e riapre l'avviso).
 */
import { accodaNotifica, scadutiDaNotificare, segnaScadenzaNotificata } from '@haccp/db';
import { dataLocale } from '@haccp/shared';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

export const CRON_SCADENZE_MANUTENZIONI = '35 * * * *';
export const NOME_SCADENZE_MANUTENZIONI = 'scadenze-manutenzioni';
export const NOME_SCADENZE_MANUTENZIONI_TENANT = 'scadenze-manutenzioni-tenant';

const dataIt = (d: string) => d.split('-').reverse().join('/');

export function jobScadenzeManutenzioni(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_SCADENZE_MANUTENZIONI_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const scaduti = await scadutiDaNotificare(tx, dataLocale(adesso()));
      for (const { piano: p, attrezzatura } of scaduti) {
        await accodaNotifica(tx, {
          tenantId,
          sedeId: p.sedeId,
          evento: 'manutenzione.scaduta',
          chiave: `manut:${p.id}:${p.prossimaIl}`,
          titolo: `Manutenzione scaduta: ${attrezzatura}`,
          corpo: `${p.descrizione} — prevista il ${dataIt(p.prossimaIl)}`,
          link: `/t/${tenantId}/attrezzature/${p.sedeId}/${p.attrezzaturaId}`,
          ruoli: ['responsabile_haccp', 'admin'],
        });
        await segnaScadenzaNotificata(tx, p.id, p.prossimaIl);
      }
      if (scaduti.length > 0)
        log('info', 'manutenzioni scadute notificate', { tenantId, n: scaduti.length });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_SCADENZE_MANUTENZIONI,
    cron: CRON_SCADENZE_MANUTENZIONI,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
