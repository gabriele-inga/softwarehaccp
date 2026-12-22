/**
 * F-343: rotte di sessione (docs/12-crm.md §4, §6.5). `GET /api/sessione` è la richiesta che la
 * pagina fa da sola: non rinnova l'inattività e non va nel registro. Per restare dentro c'è
 * `POST /api/sessione/rinnova`, una richiesta voluta dall'operatore.
 */
import { crm } from '@haccp/db';
import { CONFIG_PIANI, PIANI, STATI_TENANT } from '@haccp/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { limitaAttesa } from '../attesa.js';
import type { Dipendenze } from '../contesto.js';
import { ECCEZIONI_MOSTRABILI } from '../eccezioni.js';
import { ErroreCrm, nonAutenticato } from '../errori.js';
import { ultimoNumero } from '../novita/novita.js';
import { ORA_MS, secondiA, piu } from '../orologio.js';
import { LettureRecenti, registra } from '../registro.js';
import { leggi, schemaId, schemaVuoto } from '../schemi.js';
import {
  INATTIVITA_MS,
  chiudiSessione,
  chiudiSessioniOperatore,
  rinnovaSessione,
  togliCookieSessione,
  type SessioneAttiva,
} from '../sessioni.js';
import { SOGLIE } from '../utilizzo/soglie.js';

/** Un calcolo dei riepiloghi più vecchio di così è «vecchio» (docs/12-crm.md §3.4). */
const RIEPILOGO_VECCHIO_MS = 2 * ORA_MS;

/** Elenchi fissi usati dalle pagine. Gli stessi valori dei vincoli del database. */
export const OPZIONI = {
  stati: STATI_TENANT,
  piani: PIANI,
  eccezioni: ECCEZIONI_MOSTRABILI,
  statiCommerciali: ['nuovo', 'contattato', 'in_trattativa', 'cliente', 'da_richiamare', 'perso'],
  tipiNota: ['telefonata', 'email', 'demo', 'accordo', 'altro'],
  statiPromemoria: ['aperto', 'completato', 'annullato'],
  moduli: crm.MODULI_CRM,
  soglie: SOGLIE,
  /** Che cosa prevede ogni piano; `null` è senza limite. */
  configPiani: Object.fromEntries(
    PIANI.map((p) => [
      p,
      {
        funzioni: CONFIG_PIANI[p].funzioni,
        sedi: CONFIG_PIANI[p].limiti.sedi,
        storageGb: CONFIG_PIANI[p].limiti.storageGb,
      },
    ]),
  ),
} as const;

/** La sessione c'è sempre sulle rotte protette: se manca è un errore del servizio, non un 200. */
export function sessioneDi(req: FastifyRequest): SessioneAttiva {
  if (!req.sessione) throw nonAutenticato();
  return req.sessione;
}

export function rotteSessione(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  app.get('/api/sessione', async (req) => {
    const s = sessioneDi(req);
    const adesso = d.orologio();
    const [riepilogo] = await d.sql<{ calcolato_il: Date | null }[]>`
      select max(finito_il) as calcolato_il from crm.calcolo where esito = 'ok'`;
    const calcolatoIl = riepilogo?.calcolato_il ?? null;
    // L'avviso dell'accesso non è partito? Lo dice la riga scritta nel registro dopo l'invio. Si
    // cerca dopo la riga dell'accesso per progressivo, non per ora: le righe hanno l'ora del
    // database, la sessione quella del servizio, e i due orologi possono non coincidere (L-7).
    const [fallito] = await d.sql`
      select 1 from crm.registro
      where azione = 'avviso.fallito' and dettagli->>'sessione' = ${s.id}
        and progressivo > (
          select progressivo from crm.registro
          where operatore_id = ${s.operatoreId} and azione = 'accesso.riuscito'
            and dettagli->>'sessione' = ${s.id}
          order by il desc limit 1)
      limit 1`;
    const [recupero] = await d.sql<{ rimasti: number }[]>`
      select count(*)::int as rimasti from crm.codice_recupero
      where operatore_id = ${s.operatoreId} and usato_il is null`;
    return {
      operatore: { id: s.operatoreId, nome: s.nome },
      scadenze: {
        inattivitaTraSecondi: secondiA(piu(s.ultimaAttivitaIl, INATTIVITA_MS), adesso),
        assolutaTraSecondi: secondiA(s.scadeIl, adesso),
      },
      riepilogoCalcolatoIl: calcolatoIl ? calcolatoIl.toISOString() : null,
      riepilogoVecchio:
        calcolatoIl === null || adesso.getTime() - calcolatoIl.getTime() > RIEPILOGO_VECCHIO_MS,
      avvisoAccessoFallito: fallito !== undefined,
      // Solo quanti: i codici non si possono rileggere (P-002).
      codiciRecuperoRimasti: recupero?.rimasti ?? 0,
      // Da dove parte il segnale delle novità: si legge prima dei dati, così niente va perso (F-358).
      novita: await ultimoNumero(d.sql),
    };
  });

  app.post('/api/sessione/rinnova', async (req, reply) => {
    const s = sessioneDi(req);
    leggi(schemaVuoto, req.body);
    const adesso = d.orologio();
    await d.sql.begin(async (tx) => {
      await limitaAttesa(tx);
      await rinnovaSessione(tx, s.id, adesso);
      await registra(tx, req, {
        azione: 'sessione.rinnovata',
        operatoreId: s.operatoreId,
        dettagli: { sessione: s.id },
      });
    });
    return reply.code(204).send();
  });

  app.post('/api/uscita', async (req, reply) => {
    const s = sessioneDi(req);
    leggi(schemaVuoto, req.body);
    await d.sql.begin(async (tx) => {
      await limitaAttesa(tx);
      await chiudiSessione(tx, s.id, 'uscita', d.orologio());
      await registra(tx, req, {
        azione: 'accesso.uscita',
        operatoreId: s.operatoreId,
        dettagli: { sessione: s.id },
      });
    });
    togliCookieSessione(reply);
    return reply.code(204).send();
  });

  app.post('/api/uscita-ovunque', async (req, reply) => {
    const s = sessioneDi(req);
    leggi(schemaVuoto, req.body);
    await d.sql.begin(async (tx) => {
      await limitaAttesa(tx);
      const chiuse = await chiudiSessioniOperatore(
        tx,
        s.operatoreId,
        'uscita_ovunque',
        d.orologio(),
      );
      await registra(tx, req, {
        azione: 'sessioni.chiuse_tutte',
        operatoreId: s.operatoreId,
        dettagli: { chiuse },
      });
    });
    togliCookieSessione(reply);
    return reply.code(204).send();
  });

  app.get('/api/sessioni', async (req) => {
    const s = sessioneDi(req);
    const adesso = d.orologio();
    const righe = await d.sql<
      {
        id: string;
        creato_il: Date;
        ultima_attivita_il: Date;
        ip: string | null;
        user_agent: string | null;
      }[]
    >`
      select id, creato_il, ultima_attivita_il, ip, user_agent from crm.sessione
      where operatore_id = ${s.operatoreId} and chiusa_il is null and scade_il > ${adesso}
        and ultima_attivita_il > ${piu(adesso, -INATTIVITA_MS)}
      order by creato_il desc limit 50`;
    await letture.registra({ sessioneId: s.id, rotta: 'GET /api/sessioni', adesso }, () =>
      registra(d.sql, req, {
        azione: 'sessioni.consultate',
        operatoreId: s.operatoreId,
        dettagli: { righe: righe.length },
      }),
    );
    return {
      sessioni: righe.map((r) => ({
        id: r.id,
        iniziataIl: r.creato_il.toISOString(),
        ultimaAttivitaIl: r.ultima_attivita_il.toISOString(),
        indirizzo: r.ip,
        browser: r.user_agent,
        attuale: r.id === s.id,
      })),
    };
  });

  app.delete('/api/sessioni/:id', async (req, reply) => {
    const s = sessioneDi(req);
    const { id } = leggi(schemaId, req.params);
    leggi(schemaVuoto, req.body);
    const chiusa = await d.sql.begin(async (tx) => {
      await limitaAttesa(tx);
      // Solo le proprie: la sessione di un altro operatore risulta «non trovata».
      const r = await tx`
        update crm.sessione set chiusa_il = ${d.orologio()}, motivo_chiusura = 'chiusa_da_operatore'
        where id = ${id} and operatore_id = ${s.operatoreId} and chiusa_il is null returning id`;
      if (r.length !== 1) return false;
      await registra(tx, req, {
        azione: 'sessione.chiusa',
        operatoreId: s.operatoreId,
        dettagli: { sessione: id },
      });
      return true;
    });
    if (!chiusa) throw new ErroreCrm(404, 'NON_TROVATO', 'Risorsa non trovata');
    if (id === s.id) togliCookieSessione(reply);
    return reply.code(204).send();
  });

  app.get('/api/operatori', async (req) => {
    const s = sessioneDi(req);
    // Anche chi non può entrare: nel registro resta il suo nome (F-348).
    const righe = await d.sql<{ id: string; nome: string; attivo: boolean }[]>`
      select id, nome, (disattivato_il is null and password_hash is not null
                        and totp_attivato_il is not null) as attivo
      from crm.operatore order by attivo desc, nome, id`;
    await letture.registra(
      { sessioneId: s.id, rotta: 'GET /api/operatori', adesso: d.orologio() },
      () =>
        registra(d.sql, req, {
          azione: 'operatori.consultati',
          operatoreId: s.operatoreId,
          dettagli: { righe: righe.length },
        }),
    );
    return { operatori: righe.map((r) => ({ id: r.id, nome: r.nome, attivo: r.attivo })) };
  });

  // Nessun dato: solo elenchi fissi. Non va nel registro (eccezione motivata, §4).
  app.get('/api/opzioni', async (req) => {
    sessioneDi(req);
    // I cambi ammessi e il testo per il cliente stanno solo nel database (F-352).
    return { ...OPZIONI, passaggi: await crm.passaggiCrm(d.sql) };
  });
}
