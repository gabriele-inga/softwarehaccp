/**
 * Scadenze delle manutenzioni (F-157): ogni ora, per ogni tenant, i piani attivi scaduti (o, con
 * l'anticipo della regola di notifica F-067, in scadenza) e non ancora notificati generano una
 * notifica ai responsabili HACCP e agli amministratori della sede (o ai destinatari della
 * regola), una sola volta per scadenza (un intervento sposta la data e riapre l'avviso).
 */
import {
  accodaNotifica,
  elencoRegole,
  scadutiDaNotificare,
  segnaScadenzaNotificata,
} from '@haccp/db';
import { dataLocale } from '@haccp/shared';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

const EVENTO = 'manutenzione.scaduta';
export const CRON_SCADENZE_MANUTENZIONI = '35 * * * *';
export const NOME_SCADENZE_MANUTENZIONI = 'scadenze-manutenzioni';
export const NOME_SCADENZE_MANUTENZIONI_TENANT = 'scadenze-manutenzioni-tenant';

const dataIt = (d: string) => d.split('-').reverse().join('/');

export function jobScadenzeManutenzioni(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_SCADENZE_MANUTENZIONI_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      // F-067: anticipo in giorni dalla regola dell'evento (di sede, poi aziendale; nessuna = 0).
      const regole = (await elencoRegole(tx)).filter((r) => r.evento === EVENTO && r.attiva);
      const giorni = (sedeId: string) => {
        const r = regole.find((x) => x.sedeId === sedeId) ?? regole.find((x) => x.sedeId === null);
        return Math.floor((r?.anticipoMinuti ?? 0) / 1440);
      };
      const oggi = dataLocale(adesso());
      const piu = (n: number) => dataLocale(new Date(adesso().getTime() + n * 86_400_000));
      const massimo = Math.max(0, ...regole.map((r) => Math.floor((r.anticipoMinuti ?? 0) / 1440)));
      const candidati = await scadutiDaNotificare(tx, piu(massimo));
      const scaduti = candidati.filter(({ piano: p }) => p.prossimaIl < piu(giorni(p.sedeId)));
      for (const { piano: p, attrezzatura } of scaduti) {
        const scaduto = p.prossimaIl < oggi;
        await accodaNotifica(tx, {
          tenantId,
          sedeId: p.sedeId,
          evento: EVENTO,
          chiave: `manut:${p.id}:${p.prossimaIl}`,
          titolo: `${scaduto ? 'Manutenzione scaduta' : 'Manutenzione in scadenza'}: ${attrezzatura}`,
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
