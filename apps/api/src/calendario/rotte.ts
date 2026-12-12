/**
 * Calendario attività (F-097, docs/06, funzione Pro `calendario_attivita`): controlli attesi
 * (registrati e, oltre l'orizzonte di pianificazione, previsti dalla frequenza), manutenzioni e
 * scadenze di documenti e attestati della sede in un periodo. Ogni tipo compare solo con la
 * lettura sulla sua funzione.
 */
import {
  controlliDelPeriodo,
  puntiPianificatiDellaSede,
  verificheDelPeriodo,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  can,
  dataLocale,
  finestre,
  giornoLocale,
  haFunzione,
  schemaCalendario,
  schemaErrore,
  schemaFiltriCalendario,
  schemaFrequenza,
  schemaParametriSede,
  type EventoCalendario,
  type TipoEventoCalendario,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { puoLeggereAttrezzature } from '../attrezzature/rotte.js';
import { scadenzeUnificate } from '../documenti/rotte.js';
import { contesto, contestoDb, richiedi, richiediFunzione } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
/** Difesa contro frequenze molto fitte: oltre, i previsti non si aggiungono. */
const MASSIMO_EVENTI = 5000;

const ora = (d: Date) =>
  d.toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit' });

export function rotteCalendario(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/calendario',
    {
      schema: {
        tags: ['calendario'],
        summary: 'Controlli, manutenzioni e scadenze della sede in un periodo (max 62 giorni)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriCalendario,
        response: { 200: schemaCalendario, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const { dal, al, tipi } = req.query;
      const vede = {
        controllo: can(ctx, 'registri', 'lettura', sedeId),
        manutenzione: puoLeggereAttrezzature(ctx, sedeId),
        documento: can(ctx, 'documenti', 'lettura', sedeId),
        formazione: can(ctx, 'formazione', 'lettura', sedeId),
        // F-163: audit interni, se inclusi nel piano dell'azienda.
        audit: can(ctx, 'piano', 'lettura', sedeId) && haFunzione(ctx, 'audit_interni'),
      };
      // Nessuna delle quattro: errore come per i registri (404 fuori ambito, altrimenti 403).
      if (!Object.values(vede).some(Boolean)) richiedi(ctx, 'registri', 'lettura', sedeId);
      richiediFunzione(ctx, 'calendario_attivita');
      const vuoi = (t: TipoEventoCalendario) => vede[t] && (tipi.length === 0 || tipi.includes(t));
      const eventi = await withTenant(db, contestoDb(ctx), async (tx) => {
        const eventi: EventoCalendario[] = [];
        if (vuoi('controllo')) {
          const da = giornoLocale(dal).inizio;
          const a = giornoLocale(al).fine;
          const registrati = await controlliDelPeriodo(tx, sedeId, da, a);
          const visti = new Set(
            registrati.map((c) => `${c.puntoId}|${String(c.inizio.getTime())}`),
          );
          for (const c of registrati)
            eventi.push({
              tipo: 'controllo',
              id: c.id,
              giorno: dataLocale(c.inizio),
              ora: ora(c.inizio),
              titolo: c.nome,
              stato: c.stato as EventoCalendario['stato'],
              puntoId: c.puntoId,
              attrezzaturaId: null,
              documentoId: null,
              verificaId: null,
              sedeId,
            });
          // Oltre l'orizzonte delle finestre già create: previste dalla frequenza del punto.
          const adesso = new Date();
          const inizioPrevisti = adesso > da ? adesso : da;
          for (const p of await puntiPianificatiDellaSede(tx, sedeId)) {
            const f = schemaFrequenza.safeParse(p.frequenza);
            if (!f.success || inizioPrevisti >= a) continue;
            for (const w of finestre(f.data, inizioPrevisti, a)) {
              if (eventi.length >= MASSIMO_EVENTI) break;
              if (visti.has(`${p.id}|${String(w.inizio.getTime())}`)) continue;
              eventi.push({
                tipo: 'controllo',
                id: '',
                giorno: dataLocale(w.inizio),
                ora: ora(w.inizio),
                titolo: p.nome,
                stato: 'previsto',
                puntoId: p.id,
                attrezzaturaId: null,
                documentoId: null,
                verificaId: null,
                sedeId,
              });
            }
          }
        }
        if (vuoi('manutenzione') || vuoi('documento') || vuoi('formazione')) {
          for (const s of await scadenzeUnificate(tx, ctx, sedeId, true)) {
            // F-221/F-228/F-222: verifiche degli strumenti, riesami e campionamenti restano nelle
            // scadenze, non nel calendario.
            if (
              s.tipo === 'strumento' ||
              s.tipo === 'riesame' ||
              s.tipo === 'analisi' ||
              !vuoi(s.tipo) ||
              s.scadenza < dal ||
              s.scadenza > al
            )
              continue;
            eventi.push({
              tipo: s.tipo,
              id: s.id,
              giorno: s.scadenza,
              ora: null,
              titolo: s.titolo,
              stato: s.stato,
              puntoId: null,
              attrezzaturaId: s.attrezzaturaId ?? null,
              documentoId: s.tipo === 'documento' ? s.id : null,
              verificaId: null,
              sedeId: s.sedeId,
            });
          }
        }
        if (vuoi('audit')) {
          const da = giornoLocale(dal).inizio;
          const a = giornoLocale(al).fine;
          for (const v of await verificheDelPeriodo(tx, sedeId, { dal, al, da, a })) {
            const giorno = v.eseguitaIl ? dataLocale(v.eseguitaIl) : v.pianificataIl;
            if (giorno < dal || giorno > al) continue;
            eventi.push({
              tipo: 'audit',
              id: v.id,
              giorno,
              ora: null,
              titolo: v.titolo,
              stato: v.stato === 'completata' ? 'eseguito' : 'atteso',
              puntoId: null,
              attrezzaturaId: null,
              documentoId: null,
              verificaId: v.id,
              sedeId,
            });
          }
        }
        return eventi;
      });
      eventi.sort(
        (x, y) =>
          x.giorno.localeCompare(y.giorno) ||
          (x.ora ?? '99').localeCompare(y.ora ?? '99') ||
          x.titolo.localeCompare(y.titolo),
      );
      return { dal, al, eventi };
    },
  );
}
