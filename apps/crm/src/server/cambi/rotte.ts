/**
 * F-353: cambio di stato, piano ed eccezioni di un'azienda (docs/12-crm.md §4 e §5, S-50…S-55).
 * Il cambio lo fanno le funzioni del database, che ricontrollano tutto e scrivono nei due registri;
 * qui stanno la conferma (nome e codice) e l'aggiornamento dell'elenco, nella stessa transazione.
 *
 * Ordine dei blocchi: operatore, sessione, riepilogo, azienda, registri. Anche il calcolo scrive i
 * riepiloghi prima del registro: al contrario i due si aspetterebbero a vicenda.
 */
import { crm } from '@haccp/db';
import {
  dataLocale,
  FUNZIONI,
  PIANI,
  STATI_TENANT,
  type FeatureFlags,
  type Funzione,
} from '@haccp/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { consumaCodice } from '../accesso/operatori.js';
import { calcolatoIl } from '../aziende/elenco.js';
import { trovaAzienda } from '../aziende/scheda.js';
import type { Dipendenze } from '../contesto.js';
import { eccezioniMostrabili } from '../eccezioni.js';
import { ErroreCrm, ErroreValidazione, nonAutenticato } from '../errori.js';
import { almenoUno, riga, type Tx } from '../lavoro/comuni.js';
import {
  bloccaPerConferma,
  confermaErrata,
  contaConfermaErrata,
  operatoreDellaSessione,
} from '../profilo/conferma.js';
import { codiceSeiCifre, leggi, schemaId } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import { togliCookieSessione } from '../sessioni.js';
import { BLOCCO_CALCOLO } from '../utilizzo/calcolo.js';
import { calcolaIndicatore } from '../utilizzo/indicatore.js';
import { nomeConferma, pulisciNome } from './nome.js';

const conferma = {
  causale: z.string().regex(/^[a-z_]{1,40}$/),
  /** Resta per sempre nel registro del CRM; il cliente non lo vede. */
  motivo: riga(500).pipe(
    // Contano solo i caratteri che si vedono: un motivo invisibile non spiega niente (L-27).
    z
      .string()
      .min(10)
      .refine((t) => pulisciNome(t).length >= 10),
  ),
  confermaNome: z.string().min(1).max(1000),
  /** Solo il codice dell'app: un codice di recupero non vale. */
  codice: codiceSeiCifre,
};
export const schemaStato = z.strictObject({
  statoAttuale: z.enum(STATI_TENANT),
  nuovoStato: z.enum(STATI_TENANT),
  ...conferma,
});
export const schemaPiano = z.strictObject({
  pianoAttuale: z.enum(PIANI),
  piano: z.enum(PIANI),
  ...conferma,
});
/** Una chiave fuori dall'elenco delle funzioni è un errore: non viene ignorata. */
const perFunzione = <T extends z.ZodType>(valore: T) =>
  z.strictObject(
    Object.fromEntries(FUNZIONI.map((f) => [f, valore.optional()])) as Record<
      Funzione,
      z.ZodOptional<T>
    >,
  );
export const schemaEccezioni = z.strictObject({
  /** Quelle che la pagina ha mostrato. */
  eccezioniAttuali: perFunzione(z.boolean()),
  /** Solo le chiavi da cambiare; `null` torna a ciò che prevede il piano. */
  modifiche: perFunzione(z.boolean().nullable()).refine(almenoUno),
  ...conferma,
});

const nonAmmesso = () =>
  new ErroreCrm(400, 'CAMBIO_NON_AMMESSO', 'Questo cambio non è tra quelli previsti');
const cambiato = () =>
  new ErroreCrm(409, 'CAMBIATO_NEL_FRATTEMPO', 'Il valore è cambiato: ricarica la scheda');

const occupato = () => new ErroreCrm(503, 'OCCUPATO', 'Servizio occupato: riprova tra poco', 2);

const ERRORI: Record<crm.RifiutoAzioneCrm, () => Error> = {
  sessione_non_valida: nonAutenticato,
  non_ammesso: nonAmmesso,
  motivo_non_valido: () => new ErroreValidazione(),
  azienda_inesistente: () => new ErroreCrm(404, 'NON_TROVATO', 'Risorsa non trovata'),
  cambiato_nel_frattempo: cambiato,
};

type DatiConferma = z.output<z.ZodObject<typeof conferma>>;
type Comuni = Omit<Parameters<typeof crm.cambiaStatoCrm>[1], 'atteso' | 'nuovo'>;

interface Cambio<T> {
  azione: crm.AzioneCrm;
  /** Solo per lo stato: il passaggio deve essere tra quelli previsti. */
  da?: string;
  a?: string;
  /** Valori prima e dopo, letti adesso; rifiuta se non è più ciò che la pagina ha mostrato. */
  prepara: (a: crm.AziendaCrm) => {
    prima: T;
    dopo: T;
    elenco: { stato?: crm.AziendaCrm['stato']; piano?: string; eccezioni?: number };
    esegui: (tx: Tx, c: Comuni) => Promise<void>;
  };
}

/**
 * Scheda ed elenco devono dire lo stesso: l'elenco legge questa riga, riscritta dal calcolo. Cambia
 * anche `calcolato_il`, che fa da versione: un calcolo già partito la trova diversa e la salta. Se
 * la riga non c'è (azienda nata dopo l'ultimo calcolo) nasce con il prossimo; ma se un calcolo è in
 * corso può avere già letto i valori di prima e la farebbe nascere vecchia: si chiede di riprovare
 * (L-25). Il blocco condiviso tiene fuori i calcoli nuovi fino alla fine del cambio.
 */
async function aggiornaElenco(
  tx: Tx,
  id: string,
  nuovi: { stato?: crm.AziendaCrm['stato']; piano?: string; eccezioni?: number },
  adesso: Date,
): Promise<void> {
  const leggiRiga = () => tx<
    {
      stato: crm.AziendaCrm['stato'];
      piano: string;
      eccezioni: number;
      iscrittaIl: string;
      ultimoAccesso: string | null;
      operazioni7: number;
      operazioni30: number;
      passi: number;
    }[]
  >`
    select stato as "stato", piano as "piano", eccezioni as "eccezioni",
      iscritta_il::text as "iscrittaIl", ultimo_accesso::text as "ultimoAccesso",
      operazioni_7 as "operazioni7", operazioni_30 as "operazioni30",
      pg_catalog.num_nonnulls(passo_sede, passo_invito, passo_giro, passo_registrazione) as "passi"
    from crm.riepilogo_azienda where azienda_id = ${id} for no key update`;
  let [r] = await leggiRiga();
  if (!r) {
    const [blocco] = await tx<{ preso: boolean }[]>`
      select pg_catalog.pg_try_advisory_xact_lock_shared(${BLOCCO_CALCOLO}) as preso`;
    if (!blocco?.preso) throw occupato();
    // Un calcolo finito proprio adesso può averla scritta.
    [r] = await leggiRiga();
    if (!r) return;
  }
  const dopo = { ...r, ...nuovi };
  // Il giorno è quello dell'ultimo calcolo, come gli altri numeri della riga.
  const i = calcolaIndicatore({ ...dopo, oggi: dataLocale((await calcolatoIl(tx)) ?? adesso) });
  await tx`
    update crm.riepilogo_azienda set stato = ${dopo.stato}, piano = ${dopo.piano},
      eccezioni = ${dopo.eccezioni}, indicatore = ${i.livello}, indicatore_regola = ${i.regola},
      indicatore_numeri = ${tx.json(i.numeri)}, calcolato_il = pg_catalog.clock_timestamp()
    where azienda_id = ${id}`;
}

async function cambia<T>(
  d: Dipendenze,
  req: FastifyRequest,
  reply: FastifyReply,
  dati: DatiConferma,
  cambio: Cambio<T>,
): Promise<{ prima: T; dopo: T }> {
  const s = sessioneDi(req);
  const { id } = leggi(schemaId, req.params);
  const operatore = await operatoreDellaSessione(d, s);
  const adesso = d.orologio();
  try {
    const r = await d.sql.begin(async (tx) => {
      await bloccaPerConferma(tx, s, operatore);
      // Prima del codice tutto ciò che non dipende da lui: un nome scritto male non lo consuma e
      // non conta tra i tentativi. Chi ha una sessione vede già ciò che questi errori rivelano.
      const azienda = await trovaAzienda(tx, id);
      const c = cambio.prepara(azienda);
      const previsto = (await crm.passaggiCrm(tx)).some(
        (p) =>
          p.azione === cambio.azione &&
          p.causale === dati.causale &&
          p.da === (cambio.da ?? null) &&
          p.a === (cambio.a ?? null),
      );
      if (!previsto) throw nonAmmesso();
      if (pulisciNome(dati.confermaNome) !== nomeConferma(azienda)) {
        throw new ErroreCrm(400, 'NOME_DIVERSO', 'Il nome scritto non è uguale');
      }
      if (!(await consumaCodice(tx, d, operatore, dati.codice, adesso))) {
        return { sessioneChiusa: await contaConfermaErrata(tx, d, req, s, cambio.azione, id) };
      }
      await tx`update crm.sessione set conferme_fallite = 0 where id = ${s.id}`;
      await aggiornaElenco(tx, id, c.elenco, adesso);
      const ua = req.headers['user-agent'];
      await c.esegui(tx, {
        aziendaId: id,
        causale: dati.causale,
        motivo: dati.motivo,
        operatoreId: s.operatoreId,
        sessioneId: s.id,
        ip: req.ip.slice(0, 64),
        userAgent: typeof ua === 'string' ? ua : null,
        requestId: req.id.slice(0, 64),
      });
      return { prima: c.prima, dopo: c.dopo };
    });
    if ('sessioneChiusa' in r) {
      if (r.sessioneChiusa) togliCookieSessione(reply);
      throw confermaErrata();
    }
    return r;
  } catch (e) {
    throw e instanceof crm.ErroreAzioneCrm ? ERRORI[e.rifiuto]() : e;
  }
}

const uguali = (a: FeatureFlags, b: FeatureFlags) => FUNZIONI.every((f) => a[f] === b[f]);

export function rotteCambi(app: FastifyInstance, d: Dipendenze): void {
  app.post('/api/aziende/:id/stato', (req, reply) => {
    const { statoAttuale, nuovoStato, ...dati } = leggi(schemaStato, req.body);
    return cambia(d, req, reply, dati, {
      azione: 'cambia_stato',
      da: statoAttuale,
      a: nuovoStato,
      prepara: (a) => {
        if (a.stato !== statoAttuale) throw cambiato();
        return {
          prima: statoAttuale,
          dopo: nuovoStato,
          elenco: { stato: nuovoStato },
          esegui: (tx, c) =>
            crm.cambiaStatoCrm(tx, { ...c, atteso: statoAttuale, nuovo: nuovoStato }),
        };
      },
    });
  });

  app.post('/api/aziende/:id/piano', (req, reply) => {
    const { pianoAttuale, piano, ...dati } = leggi(schemaPiano, req.body);
    return cambia(d, req, reply, dati, {
      azione: 'cambia_piano',
      prepara: (a) => {
        if (a.piano !== pianoAttuale) throw cambiato();
        if (piano === pianoAttuale) throw nonAmmesso();
        return {
          prima: pianoAttuale,
          dopo: piano,
          elenco: { piano },
          esegui: (tx, c) => crm.cambiaPianoCrm(tx, { ...c, atteso: pianoAttuale, nuovo: piano }),
        };
      },
    });
  });

  app.post('/api/aziende/:id/eccezioni', (req, reply) => {
    const { eccezioniAttuali, modifiche, ...dati } = leggi(schemaEccezioni, req.body);
    return cambia<FeatureFlags>(d, req, reply, dati, {
      azione: 'cambia_eccezioni',
      prepara: (a) => {
        const prima = eccezioniMostrabili(a.featureFlags);
        if (!uguali(prima, eccezioniAttuali as FeatureFlags)) throw cambiato();
        const dopo = eccezioniMostrabili({ ...prima, ...modifiche });
        if (uguali(prima, dopo)) throw nonAmmesso();
        return {
          prima,
          dopo,
          elenco: { eccezioni: Object.keys(dopo).length },
          // L'oggetto intero, anche con le chiavi che il CRM non mostra: la funzione lo confronta.
          esegui: (tx, c) =>
            crm.cambiaEccezioniCrm(tx, {
              ...c,
              atteso: a.featureFlags as Record<string, unknown>,
              modifiche: modifiche as crm.ModificheEccezioniCrm,
            }),
        };
      },
    });
  });
}
