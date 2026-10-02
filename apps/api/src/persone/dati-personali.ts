/**
 * F-080: export dei dati personali dell'utente della sessione (diritto di accesso), in JSON:
 * account, preferenze, eventi di accesso e, per ogni azienda, le registrazioni eseguite e le
 * firme apposte (nell'ambito di sedi della propria membership). Nessun segreto.
 */
import { fromNodeHeaders } from 'better-auth/node';
import {
  accessiPropri,
  datiAccount,
  firmeDiUtente,
  leggiDigest,
  membershipAttive,
  membershipNelTenant,
  preferenzeUtente,
  registrazioniDiUtente,
  withTenant,
  withUtente,
  type Db,
} from '@haccp/db';
import {
  descriviUserAgent,
  ORA_DIGEST_PREDEFINITA,
  schemaDatiPersonali,
  schemaErrore,
  schemaMieiAccessi,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { stato as statoDueFattori } from '../auth/due-fattori/servizio.js';
import { inviaErrore } from '../errori.js';

/** Accessi mostrati in "I miei accessi" (parametro di visualizzazione). */
const ULTIMI_ACCESSI = 30;

export function rotteDatiPersonali(
  istanza: FastifyInstance,
  { db, auth }: { db: Db; auth: Auth },
): void {
  // F-124: "I miei accessi": gli ultimi eventi riusciti dell'utente (niente tentativi falliti).
  istanza.withTypeProvider<ZodTypeProvider>().get(
    '/me/accessi',
    {
      schema: {
        tags: ['auth'],
        summary: 'I propri ultimi accessi (login, logout e altri eventi riusciti)',
        security: [{ sessione: [] }],
        response: { 200: schemaMieiAccessi, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const accessi = await withUtente(db, sessione.user.id, (tx) => accessiPropri(tx));
      return reply.send({
        accessi: accessi
          .slice(-ULTIMI_ACCESSI)
          .reverse()
          .map((a) => ({
            il: a.il,
            azione: a.azione,
            ip: a.ip,
            dispositivo: descriviUserAgent(a.userAgent),
          })),
      });
    },
  );

  istanza.withTypeProvider<ZodTypeProvider>().get(
    '/me/dati-personali',
    {
      schema: {
        tags: ['auth'],
        summary: 'I propri dati personali in JSON (diritto di accesso)',
        security: [{ sessione: [] }],
        response: { 200: schemaDatiPersonali, 401: schemaErrore, 403: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const utenteId = sessione.user.id;
      const df = await statoDueFattori(db, utenteId);
      if (df.richiesta && !df.attiva) {
        return inviaErrore(
          reply,
          403,
          'DUE_FATTORI_DA_ATTIVARE',
          'Attiva la verifica in due passaggi per continuare',
        );
      }
      const account = await datiAccount(db, utenteId);
      if (!account) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const personali = await withUtente(db, utenteId, async (tx) => ({
        digest: await leggiDigest(tx, utenteId),
        preferenze: await preferenzeUtente(tx, utenteId),
        accessi: await accessiPropri(tx),
      }));
      const aziende = [];
      for (const m of await membershipAttive(db, utenteId)) {
        const ambito = await membershipNelTenant(db, utenteId, m.tenantId);
        if (!ambito) continue;
        const dati = await withTenant(
          db,
          { tenantId: m.tenantId, userId: utenteId, sedi: ambito.sedi },
          async (tx) => ({
            registrazioni: await registrazioniDiUtente(tx, utenteId),
            firme: await firmeDiUtente(tx, utenteId),
          }),
        );
        aziende.push({
          tenantId: m.tenantId,
          ragioneSociale: m.ragioneSociale,
          ruolo: m.ruolo,
          validoAl: m.validoAl?.toISOString() ?? null,
          registrazioni: dati.registrazioni.map((r) => ({
            ...r,
            eseguitaIl: r.eseguitaIl.toISOString(),
          })),
          firme: dati.firme.map((f) => ({ ...f, firmataIl: f.firmataIl.toISOString() })),
        });
      }
      void reply.header(
        'content-disposition',
        `attachment; filename="dati-personali-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      return reply.send({
        generatoIl: new Date().toISOString(),
        utente: { ...account, creatoIl: account.creatoIl.toISOString() },
        preferenzeNotifiche: {
          digest: {
            attivo: personali.digest?.attivo ?? true,
            ora: personali.digest?.ora ?? ORA_DIGEST_PREDEFINITA,
          },
          spente: personali.preferenze
            .filter((p) => !p.attiva)
            .map((p) => ({ evento: p.evento, canale: p.canale })),
        },
        accessi: personali.accessi,
        aziende,
      });
    },
  );
}
