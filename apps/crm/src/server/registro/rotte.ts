/**
 * F-348: consultazione del registro del CRM (docs/12-crm.md §4). Solo letture. Si scorre con il
 * progressivo dell'ultima riga vista e non con un numero di pagina: ogni consultazione aggiunge una
 * riga e le pagine slitterebbero.
 */
import { crm } from '@haccp/db';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { nomiAziende } from '../aziende/nomi.js';
import type { Dipendenze } from '../contesto.js';
import { ErroreValidazione, troppiTentativi } from '../errori.js';
import type { Limite } from '../limiti.js';
import { LettureRecenti, registra } from '../registro.js';
import { giorno, leggi } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import { confrontaAncora } from './ancore.js';
import {
  AZIONI_AUTOMATICHE,
  azioniDelGruppo,
  dettagliMostrabili,
  GRUPPI,
  type GruppoRegistro,
} from './voci.js';

const RIGHE_PER_VOLTA = 50;
const GIORNI_MASSIMI = 366;
/** Ricalcola tutta la catena: una al minuto in tutto, chiunque la chieda. */
export const LIMITE_VERIFICA: Limite = { massimo: 1, finestraSecondi: 60 };

export const schemaRegistro = z.strictObject({
  dal: giorno.optional(),
  al: giorno.optional(),
  operatoreId: z.uuid().optional(),
  gruppo: z.enum(GRUPPI).optional(),
  aziendaId: z.uuid().optional(),
  /** Letture rifatte dalla pagina da sola (F-358): di partenza si vedono. */
  automatiche: z.enum(['mostra', 'nascondi']).default('mostra'),
  primaDi: z
    .string()
    .regex(/^[1-9][0-9]{0,14}$/)
    .transform(Number)
    .optional(),
});

interface RigaRegistro {
  progressivo: string;
  il: Date;
  attore: string;
  operatore_id: string | null;
  operatore: string | null;
  azione: string;
  esito: string;
  azienda_id: string | null;
  dettagli: Record<string, unknown>;
  ip: string | null;
  user_agent: string | null;
}

export function rotteRegistro(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  /**
   * `comandi` sono tutte e sole le righe dei comandi sul server. `sistema` prende anche le azioni
   * non previste: una riga non sparisce mai da tutti i gruppi.
   */
  function delGruppo(gruppo: GruppoRegistro) {
    if (gruppo === 'comandi') return d.sql`and r.attore = 'comando'`;
    if (gruppo === 'sistema') {
      const altre = GRUPPI.filter((g) => g !== 'sistema').flatMap(azioniDelGruppo);
      return d.sql`and r.attore <> 'comando' and r.azione <> all(${altre})`;
    }
    return d.sql`and r.attore <> 'comando' and r.azione = any(${azioniDelGruppo(gruppo)})`;
  }

  app.get('/api/registro', async (req) => {
    const s = sessioneDi(req);
    const f = leggi(schemaRegistro, req.query);
    if (f.dal && f.al) {
      const giorni = (Date.parse(f.al) - Date.parse(f.dal)) / 86_400_000 + 1;
      if (giorni < 1 || giorni > GIORNI_MASSIMI) throw new ErroreValidazione();
    }
    const { sql } = d;
    const trovate = await sql<RigaRegistro[]>`
      select r.progressivo, r.il, r.attore, r.operatore_id, o.nome as operatore, r.azione, r.esito,
        r.azienda_id, r.dettagli, r.ip, r.user_agent
      from crm.registro r left join crm.operatore o on o.id = r.operatore_id
      where true
        ${f.primaDi ? sql`and r.progressivo < ${f.primaDi}` : sql``}
        ${f.dal ? sql`and r.il >= ${f.dal}::date::timestamp at time zone 'Europe/Rome'` : sql``}
        ${f.al ? sql`and r.il < (${f.al}::date + 1)::timestamp at time zone 'Europe/Rome'` : sql``}
        ${f.operatoreId ? sql`and r.operatore_id = ${f.operatoreId}` : sql``}
        ${f.aziendaId ? sql`and r.azienda_id = ${f.aziendaId}` : sql``}
        ${f.gruppo ? delGruppo(f.gruppo) : sql``}
        ${
          f.automatiche === 'nascondi'
            ? sql`and not (r.azione = any(${[...AZIONI_AUTOMATICHE]})
                and r.dettagli @> '{"automatica": true}'::jsonb)`
            : sql``
        }
      order by r.progressivo desc limit ${RIGHE_PER_VOLTA + 1}`;
    const righe = trovate.slice(0, RIGHE_PER_VOLTA);
    const nomi = await nomiAziende(sql, [
      ...new Set([...righe.map((r) => r.azienda_id), f.aziendaId].filter((x) => x != null)),
    ]);
    const azienda = (id: string) => ({ id, nome: nomi.get(id) ?? null });
    await letture.registra(
      { sessioneId: s.id, rotta: 'GET /api/registro', parametri: f, adesso: d.orologio() },
      () =>
        registra(d.sql, req, {
          azione: 'registro.consultato',
          operatoreId: s.operatoreId,
          aziendaId: f.aziendaId ?? null,
          dettagli: {
            ...(f.dal ? { dal: f.dal } : {}),
            ...(f.al ? { al: f.al } : {}),
            ...(f.gruppo ? { gruppo: f.gruppo } : {}),
            ...(f.operatoreId ? { operatore: f.operatoreId } : {}),
            ...(f.automatiche === 'nascondi' ? { automatiche: f.automatiche } : {}),
            righe: righe.length,
          },
        }),
    );
    return {
      righe: righe.map((r) => ({
        progressivo: Number(r.progressivo),
        il: r.il.toISOString(),
        attore: r.attore,
        operatore: r.operatore_id ? { id: r.operatore_id, nome: r.operatore } : null,
        azione: r.azione,
        esito: r.esito,
        azienda: r.azienda_id ? azienda(r.azienda_id) : null,
        dettagli: dettagliMostrabili(r.azione, r.dettagli),
        indirizzo: r.ip,
        browser: r.user_agent,
      })),
      altre: trovate.length > RIGHE_PER_VOLTA,
      ...(f.aziendaId ? { azienda: azienda(f.aziendaId) } : {}),
    };
  });

  // Non scrive l'ancora: quella resta al giro giornaliero del servizio.
  app.get('/api/registro/verifica', async (req) => {
    const s = sessioneDi(req);
    const attesa = d.limitatore.consuma('registro:verifica', LIMITE_VERIFICA);
    if (attesa !== null) throw troppiTentativi(attesa);
    const catena = await crm.verificaRegistroCrm(d.sql);
    const c = d.config.cartellaAncore
      ? await confrontaAncora(d.sql, d.config.cartellaAncore)
      : { stato: 'non_configurata' as const };
    await registra(d.sql, req, {
      azione: 'registro.verificato',
      operatoreId: s.operatoreId,
      dettagli: { integra: catena.integra, righe: catena.righe, confronto: c.stato },
    });
    return {
      integra: catena.integra,
      righe: catena.righe,
      primoAnelloRotto: catena.primoAnelloRotto,
      motivo: catena.motivo,
      confronto: c.stato,
      ancora: 'ancora' in c ? { progressivo: c.ancora.progressivo, il: c.ancora.il } : null,
    };
  });
}
