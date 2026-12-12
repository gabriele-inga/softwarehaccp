/**
 * Giacenze etichettate (F-146, corsia B): ogni ora, per ogni tenant, gli alimenti etichettati
 * ancora in giacenza generano un avviso quando entrano nell'anticipo scelto dall'azienda («in
 * scadenza») e uno quando la scadenza è passata, una sola volta per soglia e per data di
 * scadenza (colonne `avvisata_*` della giacenza: una nuova stampa con un'altra data li riapre).
 * Senza anticipo configurato si avvisa solo lo scaduto. Giorni contati in Europe/Rome.
 */
import {
  accodaNotifica,
  giacenzeDaValutare,
  leggiPreavvisoGiacenze,
  segnaGiacenzaAvvisata,
} from '@haccp/db';
import { statoGiacenza } from '@haccp/shared';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

export const CRON_GIACENZE = '40 * * * *';
export const NOME_GIACENZE = 'giacenze';
export const NOME_GIACENZE_TENANT = 'giacenze-tenant';

const dataIt = (d: string) => d.split('-').reverse().join('/');

export function jobGiacenze(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_GIACENZE_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const ora = adesso();
      const preavviso = await leggiPreavvisoGiacenze(tx);
      let avvisi = 0;
      for (const g of await giacenzeDaValutare(tx)) {
        if (!g.scadenza) continue;
        const stato = statoGiacenza(g.scadenza, preavviso, ora);
        if (stato !== 'scaduto' && stato !== 'in_scadenza') continue;
        const giaAvvisata = stato === 'scaduto' ? g.avvisataScaduta : g.avvisataInScadenza;
        if (giaAvvisata === g.scadenza) continue;
        await segnaGiacenzaAvvisata(tx, g.id, stato, g.scadenza);
        const scaduta = stato === 'scaduto';
        await accodaNotifica(tx, {
          tenantId,
          sedeId: g.sedeId,
          evento: scaduta ? 'giacenza.scaduta' : 'giacenza.in_scadenza',
          chiave: `giacenza:${g.id}:${g.scadenza}:${stato}`,
          titolo: `${scaduta ? 'Alimento scaduto' : 'Alimento in scadenza'}: ${g.nome}`,
          corpo: `Lotto ${g.lottoInterno} — da consumare entro il ${dataIt(g.scadenza)}`,
          link: `/t/${tenantId}/giacenze`,
          // ESEMPIO – destinatari da definire con le regole di notifica (F-067).
          ruoli: ['responsabile_haccp', 'admin'],
        });
        avvisi += 1;
      }
      if (avvisi > 0) log('info', 'avvisi sulle giacenze', { tenantId, avvisi });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_GIACENZE,
    cron: CRON_GIACENZE,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
