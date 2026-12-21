/**
 * F-346: `POST /api/aziende/esporta` (docs/12-crm.md §4, S-37). Porta fuori dal CRM i dati di tutte
 * le aziende scelte: è trattata come una modifica, chiede un codice nuovo e lascia sempre la sua
 * riga, scritta prima di mandare il file.
 */
import { dataLocale, scriviCsv } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { consumaCodice } from '../accesso/operatori.js';
import type { Dipendenze } from '../contesto.js';
import { sha256 } from '../cripto.js';
import {
  bloccaPerConferma,
  confermaErrata,
  contaConfermaErrata,
  operatoreDellaSessione,
} from '../profilo/conferma.js';
import { registra } from '../registro.js';
import { codiceSeiCifre, leggi } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import { togliCookieSessione } from '../sessioni.js';
import { righeElenco, type RigaElenco } from './elenco.js';
import { filtriPerRegistro, schemaFiltri } from './filtri.js';

export const FILE_ESPORTAZIONE = 'aziende-crm.csv';
const schemaEsporta = z.strictObject({ ...schemaFiltri.shape, codice: codiceSeiCifre });

/** Elenco approvato delle colonne: una colonna nuova si aggiunge solo qui. */
export const COLONNE_CSV: readonly (readonly [
  string,
  (r: RigaElenco) => string | number | null,
])[] = [
  ['ragione_sociale', (r) => r.ragioneSociale],
  ['partita_iva', (r) => r.piva],
  ['comuni', (r) => r.comuni.join(', ')],
  ['sedi_attive', (r) => r.sediAttive],
  ['stato', (r) => r.stato],
  ['piano', (r) => r.piano],
  ['iscritta_il', (r) => r.iscrittaIl],
  ['ultimo_accesso', (r) => r.ultimoAccesso],
  ['utenti_attivi_7', (r) => r.utentiAttivi7],
  ['utenti_attivi_30', (r) => r.utentiAttivi30],
  ['operazioni_7', (r) => r.operazioni7],
  ['indicatore', (r) => r.indicatore ?? 'non_valutato'],
  ['fine_prova', (r) => r.fineProva],
  ['stato_commerciale', (r) => r.statoCommerciale],
  ['etichette', (r) => r.etichette.map((e) => e.nome).join(', ')],
];

export function rottaEsporta(app: FastifyInstance, d: Dipendenze): void {
  app.post('/api/aziende/esporta', async (req, reply) => {
    const s = sessioneDi(req);
    const { codice, ...filtri } = leggi(schemaEsporta, req.body);
    const operatore = await operatoreDellaSessione(d, s);
    const adesso = d.orologio();
    const r = await d.sql.begin(async (tx) => {
      await bloccaPerConferma(tx, s, operatore);
      if (!(await consumaCodice(tx, d, operatore, codice, adesso))) {
        return { sessioneChiusa: await contaConfermaErrata(tx, d, req, s, 'esportazione') };
      }
      await tx`update crm.sessione set conferme_fallite = 0 where id = ${s.id}`;
      const righe = await righeElenco(tx, filtri, dataLocale(adesso));
      const csv = scriviCsv(
        COLONNE_CSV.map(([nome]) => nome),
        righe.map((riga) => COLONNE_CSV.map(([, valore]) => valore(riga))),
      );
      await registra(tx, req, {
        azione: 'elenco.esportato',
        operatoreId: s.operatoreId,
        dettagli: {
          filtri: filtriPerRegistro(filtri),
          righe: righe.length,
          colonne: COLONNE_CSV.map(([nome]) => nome),
          sha256: sha256(csv),
        },
      });
      return { csv };
    });
    if ('sessioneChiusa' in r) {
      if (r.sessioneChiusa) togliCookieSessione(reply);
      throw confermaErrata();
    }
    return reply
      .header('content-disposition', `attachment; filename="${FILE_ESPORTAZIONE}"`)
      .type('text/csv; charset=utf-8')
      .send(r.csv);
  });
}
