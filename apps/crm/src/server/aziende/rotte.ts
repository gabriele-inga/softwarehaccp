/**
 * F-346: elenco delle aziende (docs/12-crm.md §4). `POST /api/aziende/cerca` non modifica nulla:
 * è una `POST` perché il testo cercato può contenere dati di persone e non deve stare in un
 * indirizzo (S-34).
 */
import { dataLocale } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { Dipendenze } from '../contesto.js';
import { sha256 } from '../cripto.js';
import { LettureRecenti, registra } from '../registro.js';
import { leggi } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import {
  calcolatoIl,
  contaElenco,
  contaViste,
  prossimiPromemoria,
  righeElenco,
  statoCalcolo,
} from './elenco.js';
import { rottaEsporta } from './esporta.js';
import { filtriPerRegistro, schemaCerca } from './filtri.js';
import { rotteScheda } from './scheda.js';

/**
 * `POST` che non modificano nulla: nel registro contano come letture e si possono raggruppare
 * (S-56). Elenco fisso, con il motivo. L'esportazione non ci sta: è una modifica.
 */
export const POST_DI_SOLA_LETTURA: Readonly<Record<string, string>> = {
  'POST /api/aziende/cerca': 'il testo cercato può contenere dati di persone: sta nel corpo',
};

export function rotteAziende(app: FastifyInstance, d: Dipendenze): void {
  rottaEsporta(app, d);
  rotteScheda(app, d);
  const letture = new LettureRecenti();

  app.post('/api/aziende/cerca', async (req) => {
    const s = sessioneDi(req);
    const { pagina, perPagina, ...filtri } = leggi(schemaCerca, req.body);
    const adesso = d.orologio();
    const oggi = dataLocale(adesso);
    // Righe, totale e conteggi dallo stesso istante, anche se intanto finisce un calcolo.
    const r = await d.sql.begin('isolation level repeatable read read only', async (tx) => {
      const righe = await righeElenco(tx, filtri, oggi, {
        quante: perPagina,
        salta: (pagina - 1) * perPagina,
      });
      const promemoria = await prossimiPromemoria(
        tx,
        righe.map((a) => a.id),
      );
      return {
        aziende: righe.map((a) => ({ ...a, prossimoPromemoria: promemoria.get(a.id) ?? null })),
        totale: await contaElenco(tx, filtri, oggi),
        conteggi: await contaViste(tx, oggi),
        calcolato: await calcolatoIl(tx),
      };
    });
    // In memoria solo l'impronta dei parametri, mai il testo cercato.
    const impronta = sha256(JSON.stringify([filtri, pagina, perPagina]));
    await letture.registra(
      {
        sessioneId: s.id,
        rotta: 'POST /api/aziende/cerca',
        parametri: impronta,
        adesso,
        automatica: req.automatica,
      },
      () =>
        registra(d.sql, req, {
          azione: 'elenco.consultato',
          operatoreId: s.operatoreId,
          dettagli: { filtri: filtriPerRegistro(filtri), pagina, righe: r.aziende.length },
        }),
    );
    return {
      aziende: r.aziende,
      totale: r.totale,
      conteggi: r.conteggi,
      oggi,
      ...statoCalcolo(r.calcolato, adesso),
    };
  });
}
