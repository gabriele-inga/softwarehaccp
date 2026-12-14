/**
 * Scadenze (F-157, F-070): ogni ora, per ogni tenant, documenti, attestati di formazione, piani
 * di manutenzione, verifiche degli strumenti di misura (F-221), riesami del piano (F-228),
 * campionamenti del piano delle analisi (F-222) e rivalutazioni dei fornitori (F-232) generano un
 * avviso quando entrano nel preavviso ("in scadenza") e uno quando
 * scadono, una sola volta per soglia e per data di scadenza (`scadenza_avvisata`): una nuova
 * data (rinnovo, intervento) riapre gli avvisi. Il preavviso è quello dell'elemento (categoria
 * del documento, attestato, piano), altrimenti l'anticipo della regola di notifica (F-067);
 * senza nessuno dei due si avvisa solo la scadenza.
 */
import {
  accodaNotifica,
  attestatiInScadenza,
  documentiInScadenza,
  elencoRegole,
  manutenzioniInScadenza,
  riesamiInScadenza,
  rivalutazioniInScadenza,
  segnaSogliaAvvisata,
  strumentiInScadenza,
  vociCampionamentoInScadenza,
  type ScadenzaDaValutare,
  type Tx,
} from '@haccp/db';
import { dataLocale, statoScadenza } from '@haccp/shared';
import { z } from 'zod';
import { jobPerTenant, jobSuTuttiITenant, type DefinizioneJob } from './coda.js';

export const CRON_SCADENZE = '35 * * * *';
export const NOME_SCADENZE = 'scadenze';
export const NOME_SCADENZE_TENANT = 'scadenze-tenant';

const dataIt = (d: string) => d.split('-').reverse().join('/');
/** Preavviso massimo ammesso (categorie, attestati, piani: 1–365 giorni). */
const ORIZZONTE_GIORNI = 366;

interface Tipo {
  entitaTipo:
    | 'documento'
    | 'attestato_formazione'
    | 'manutenzione_piano'
    | 'strumento_misura'
    | 'riesame_piano'
    | 'voce_campionamento'
    | 'fornitore_rivalutazione';
  chiave: string;
  /** Evento per soglia e quello che porta l'anticipo nelle regole. */
  eventi: { in_scadenza: string; scaduto: string };
  eventoAnticipo: string;
  titoli: { in_scadenza: string; scaduto: string };
  elenco: (tx: Tx, entro: string) => Promise<ScadenzaDaValutare[]>;
  link: (tenantId: string, s: ScadenzaDaValutare) => string;
  corpo: (s: ScadenzaDaValutare) => string;
}

const TIPI: readonly Tipo[] = [
  {
    entitaTipo: 'documento',
    chiave: 'doc',
    eventi: { in_scadenza: 'documento.in_scadenza', scaduto: 'documento.scaduto' },
    eventoAnticipo: 'documento.in_scadenza',
    titoli: { in_scadenza: 'Documento in scadenza', scaduto: 'Documento scaduto' },
    elenco: documentiInScadenza,
    link: (t, s) => `/t/${t}/documenti/${s.id}`,
    corpo: (s) => `Scadenza: ${dataIt(s.scadenza)}`,
  },
  {
    entitaTipo: 'attestato_formazione',
    chiave: 'att',
    eventi: { in_scadenza: 'formazione.in_scadenza', scaduto: 'formazione.scaduta' },
    eventoAnticipo: 'formazione.in_scadenza',
    titoli: { in_scadenza: 'Attestato in scadenza', scaduto: 'Attestato scaduto' },
    elenco: attestatiInScadenza,
    link: (t) => `/t/${t}/formazione`,
    corpo: (s) => `Scadenza: ${dataIt(s.scadenza)}`,
  },
  {
    entitaTipo: 'manutenzione_piano',
    chiave: 'manut',
    // Un solo evento per le manutenzioni (F-157): la regola vale per entrambe le soglie.
    eventi: { in_scadenza: 'manutenzione.scaduta', scaduto: 'manutenzione.scaduta' },
    eventoAnticipo: 'manutenzione.scaduta',
    titoli: { in_scadenza: 'Manutenzione in scadenza', scaduto: 'Manutenzione scaduta' },
    elenco: manutenzioniInScadenza,
    link: (t, s) => `/t/${t}/attrezzature/${s.sedeId ?? ''}/${s.attrezzaturaId ?? ''}`,
    corpo: (s) => `${s.descrizione ?? ''} — prevista il ${dataIt(s.scadenza)}`,
  },
  {
    // F-221: prossima verifica o taratura di uno strumento di misura.
    entitaTipo: 'strumento_misura',
    chiave: 'strum',
    eventi: {
      in_scadenza: 'strumento.verifica_scaduta',
      scaduto: 'strumento.verifica_scaduta',
    },
    eventoAnticipo: 'strumento.verifica_scaduta',
    titoli: {
      in_scadenza: 'Verifica dello strumento in scadenza',
      scaduto: 'Verifica dello strumento scaduta',
    },
    elenco: strumentiInScadenza,
    link: (t, s) => `/t/${t}/strumenti/${s.sedeId ?? ''}/${s.id}`,
    corpo: (s) => `Verifica prevista entro il ${dataIt(s.scadenza)}`,
  },
  {
    // F-228: prossimo riesame periodico del piano HACCP (configurato dall'azienda).
    entitaTipo: 'riesame_piano',
    chiave: 'riesame',
    eventi: { in_scadenza: 'piano.riesame_scaduto', scaduto: 'piano.riesame_scaduto' },
    eventoAnticipo: 'piano.riesame_scaduto',
    titoli: {
      in_scadenza: 'Riesame del piano in scadenza',
      scaduto: 'Riesame del piano scaduto',
    },
    elenco: riesamiInScadenza,
    link: (t, s) => `/t/${t}/piano/${s.id}/riesame`,
    corpo: (s) => `Riesame previsto entro il ${dataIt(s.scadenza)}`,
  },
  {
    // F-222: prossimo campionamento di una voce del piano delle analisi di laboratorio.
    entitaTipo: 'voce_campionamento',
    chiave: 'camp',
    eventi: {
      in_scadenza: 'analisi.campionamento_scaduto',
      scaduto: 'analisi.campionamento_scaduto',
    },
    eventoAnticipo: 'analisi.campionamento_scaduto',
    titoli: {
      in_scadenza: 'Campionamento in scadenza',
      scaduto: 'Campionamento scaduto',
    },
    elenco: vociCampionamentoInScadenza,
    link: (t, s) => `/t/${t}/analisi/${s.sedeId ?? ''}/${s.id}`,
    corpo: (s) => `Campionamento previsto entro il ${dataIt(s.scadenza)}`,
  },
  {
    // F-232: prossima rivalutazione di un fornitore (solo con la qualifica attiva).
    entitaTipo: 'fornitore_rivalutazione',
    chiave: 'fornitore',
    eventi: {
      in_scadenza: 'fornitore.rivalutazione_scaduta',
      scaduto: 'fornitore.rivalutazione_scaduta',
    },
    eventoAnticipo: 'fornitore.rivalutazione_scaduta',
    titoli: {
      in_scadenza: 'Rivalutazione del fornitore in scadenza',
      scaduto: 'Rivalutazione del fornitore scaduta',
    },
    elenco: rivalutazioniInScadenza,
    link: (t, s) => `/t/${t}/fornitori/${s.id}`,
    corpo: (s) => `Rivalutazione prevista entro il ${dataIt(s.scadenza)}`,
  },
];

export function jobScadenze(adesso: () => Date = () => new Date()): DefinizioneJob[] {
  const perTenant = jobPerTenant({
    nome: NOME_SCADENZE_TENANT,
    dati: z.object({}),
    esegui: async (tx, { tenantId }, { log }) => {
      const ora = adesso();
      const oggi = dataLocale(ora);
      const entro = dataLocale(new Date(ora.getTime() + ORIZZONTE_GIORNI * 86_400_000));
      const regole = (await elencoRegole(tx)).filter((r) => r.attiva);
      let avvisi = 0;
      for (const tipo of TIPI) {
        // Anticipo della regola (di sede, poi aziendale) quando l'elemento non ha un preavviso.
        const anticipo = (sedeId: string | null) => {
          const r =
            regole.find((x) => x.evento === tipo.eventoAnticipo && x.sedeId === sedeId) ??
            regole.find((x) => x.evento === tipo.eventoAnticipo && x.sedeId === null);
          const g = Math.floor((r?.anticipoMinuti ?? 0) / 1440);
          return g > 0 ? g : null;
        };
        for (const s of await tipo.elenco(tx, entro)) {
          const stato = statoScadenza(s.scadenza, s.preavvisoGiorni ?? anticipo(s.sedeId), oggi);
          if (stato !== 'in_scadenza' && stato !== 'scaduto') continue;
          const nuova = await segnaSogliaAvvisata(tx, {
            tenantId,
            entitaTipo: tipo.entitaTipo,
            entitaId: s.id,
            scadenza: s.scadenza,
            soglia: stato,
          });
          if (!nuova) continue;
          await accodaNotifica(tx, {
            tenantId,
            sedeId: s.sedeId,
            evento: tipo.eventi[stato],
            chiave: `${tipo.chiave}:${s.id}:${s.scadenza}:${stato}`,
            titolo: `${tipo.titoli[stato]}: ${s.nome}`,
            corpo: tipo.corpo(s),
            link: tipo.link(tenantId, s),
            // ESEMPIO – destinatari da definire con le regole di notifica (F-067).
            ruoli: ['responsabile_haccp', 'admin'],
          });
          avvisi += 1;
        }
      }
      if (avvisi > 0) log('info', 'avvisi di scadenza', { tenantId, avvisi });
    },
  });
  const fanOut = jobSuTuttiITenant({
    nome: NOME_SCADENZE,
    cron: CRON_SCADENZE,
    job: perTenant,
    dati: {},
    finestraSecondi: 3600,
  });
  return [fanOut, perTenant as DefinizioneJob];
}
