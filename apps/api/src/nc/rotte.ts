/**
 * Non conformità (F-051, docs/06): elenco per sede, apertura manuale, dettaglio con lo storico,
 * modifica e passaggi di stato secondo la macchina a stati. Ogni operazione in `nc_evento` e
 * nell'audit log.
 */
import {
  accodaNotifica,
  aggiungiEventoNc,
  audit,
  bloccaChiave,
  eventoNcGiaPresente,
  elencoNc,
  eventiNc,
  leggiFile,
  leggiFirma,
  leggiNc,
  leggiNcPerModifica,
  leggiPunto,
  leggiSede,
  membriAttivi,
  modificaNc,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaNc,
  type Tx,
} from '@haccp/db';
import {
  giornoLocale,
  ncFinale,
  schemaAllegatoNc,
  schemaCommentoNc,
  schemaDettaglioNc,
  schemaElencoNc,
  schemaErrore,
  schemaFiltriNc,
  schemaModificaNc,
  schemaNc,
  schemaNuovaNc,
  schemaParametriSede,
  schemaTransizioneNc,
  schemaVerificaNc,
  transizioneValida,
  TIPI_EVENTO_NC,
  type StatoNc,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { contenutoFirmabile, hashCanonico } from '../firme/servizio.js';
import { apriNc, controllaGravita, ncPubbliche, permessiNc } from './servizio.js';

const parametriNc = z.object({ tenantId: z.uuid(), ncId: z.uuid() });
const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovata = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const idUsato = () =>
  new ErroreApi(409, 'ID_GIA_USATO', 'Identificativo già usato per un’altra non conformità');
const modificataNelFrattempo = () =>
  new ErroreApi(
    409,
    'MODIFICATA_NEL_FRATTEMPO',
    'La non conformità è stata modificata nel frattempo: ricarica la pagina.',
  );
const negato = () =>
  new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');

async function controllaPunto(tx: Tx, puntoId: string | null | undefined, sedeId: string) {
  if (!puntoId) return;
  const p = await leggiPunto(tx, puntoId);
  if (p?.sedeId !== sedeId)
    throw new ErroreApi(422, 'PUNTO_NON_VALIDO', 'Il punto di controllo non è della sede');
}

/**
 * NC visibile (RLS) e leggibile da chi chiede, altrimenti 404/403. Con `perModifica` la riga resta
 * bloccata fino alla fine della transazione (F-401): due invii contemporanei sulla stessa NC
 * passano uno alla volta e il secondo vede lo stato lasciato dal primo.
 */
async function ncLeggibile(
  tx: Tx,
  ctx: ContestoRichiesta,
  id: string,
  perModifica = false,
): Promise<RigaNc> {
  const nc = perModifica ? await leggiNcPerModifica(tx, id) : await leggiNc(tx, id);
  if (!nc) throw nonTrovata();
  richiedi(ctx, 'nc', 'lettura', nc.sedeId);
  return nc;
}

const pubblica = async (tx: Tx, ctx: ContestoRichiesta, nc: RigaNc) => {
  const [p] = await ncPubbliche(tx, ctx, [nc]);
  if (!p) throw nonTrovata();
  return p;
};

export function rotteNc(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** Passaggio di stato già autorizzato: aggiorna, evento `stato`, audit. */
  const passaStato = async (
    tx: Tx,
    ctx: ContestoRichiesta,
    prima: RigaNc,
    a: StatoNc,
    nota: string | null,
    firmaChiusuraId: string | null,
  ): Promise<RigaNc> => {
    const da = prima.stato as StatoNc;
    const dopo = await modificaNc(tx, prima.id, {
      stato: a,
      chiusaIl: a === 'chiusa' ? new Date() : prima.chiusaIl,
      ...(firmaChiusuraId ? { firmaChiusuraId } : {}),
      // Una nuova verifica riparte da zero.
      ...(a === 'in_verifica'
        ? { esitoVerifica: null, verificataDa: null, verificataIl: null }
        : {}),
    });
    if (!dopo) throw nonTrovata();
    await aggiungiEventoNc(tx, {
      tenantId: ctx.tenantId,
      sedeId: prima.sedeId,
      ncId: prima.id,
      tipo: 'stato',
      dati: {
        da,
        a,
        ...(nota ? { nota } : {}),
        ...(firmaChiusuraId ? { firmaId: firmaChiusuraId } : {}),
      },
      utenteId: ctx.userId,
    });
    await audit(tx, contestoAudit(ctx), {
      azione: 'stato',
      entitaTipo: 'non_conformita',
      entitaId: prima.id,
      sedeId: prima.sedeId,
      prima: { stato: da },
      dopo: { stato: a, nota, firmaChiusuraId },
    });
    return dopo;
  };

  /** Dettaglio con lo storico leggibile (`nc_evento`). */
  const dettaglio = (ctx: ContestoRichiesta, id: string) =>
    withTenant(db, contestoDb(ctx), async (tx) => {
      const nc = await ncLeggibile(tx, ctx, id);
      const eventi = await eventiNc(tx, nc.id);
      const nomi = await nomiUtenti(
        tx,
        eventi.flatMap((e) => (e.utenteId ? [e.utenteId] : [])),
      );
      return {
        nc: await pubblica(tx, ctx, nc),
        eventi: eventi.map((e) => ({
          id: e.id,
          tipo: z.enum(TIPI_EVENTO_NC).parse(e.tipo),
          dati: e.dati as Record<string, unknown>,
          utente: e.utenteId ? { id: e.utenteId, nome: nomi.get(e.utenteId) ?? '' } : null,
          il: e.il.toISOString(),
        })),
      };
    });

  app.get(
    '/sedi/:sedeId/nc',
    {
      schema: {
        tags: ['nc'],
        summary: 'Non conformità della sede, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriNc,
        response: { 200: schemaElencoNc, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'nc', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovata();
        const q = req.query;
        const righe = await elencoNc(tx, sedeId, {
          stato: q.stato,
          gravitaId: q.gravita,
          ...(q.dal ? { da: giornoLocale(q.dal).inizio } : {}),
          ...(q.al ? { a: giornoLocale(q.al).fine } : {}),
        });
        return { nc: await ncPubbliche(tx, ctx, righe) };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/nc',
    {
      schema: {
        tags: ['nc'],
        summary: 'Apertura manuale di una non conformità',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovaNc,
        response: { 201: schemaNc, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const b = req.body;
      richiedi(ctx, 'nc', 'scrittura', sedeId);
      const rilevataIl = b.rilevataIl ? new Date(b.rilevataIl) : new Date();
      if (rilevataIl.getTime() > Date.now() + 5 * 60_000) {
        throw new ErroreApi(422, 'ORARIO_NEL_FUTURO', 'La data di rilevazione è nel futuro');
      }
      const nc = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovata();
        // F-401: stesso id = stesso invio ripetuto ⇒ la NC già creata, non un doppione.
        if (b.id) {
          await bloccaChiave(tx, `nc:${b.id}`);
          const esistente = await leggiNc(tx, b.id);
          if (esistente) {
            if (esistente.sedeId !== sedeId || esistente.rilevataDa !== ctx.userId) throw idUsato();
            return pubblica(tx, ctx, esistente);
          }
        }
        await controllaGravita(tx, b.gravitaId);
        await controllaPunto(tx, b.puntoId, sedeId);
        const nuova = await apriNc(tx, ctx, {
          ...(b.id ? { id: b.id } : {}),
          sedeId,
          origine: 'manuale',
          titolo: b.titolo,
          descrizione: b.descrizione ?? null,
          gravitaId: b.gravitaId ?? null,
          azioneImmediata: b.azioneImmediata ?? null,
          puntoId: b.puntoId ?? null,
          rilevataIl,
        });
        // Id già usato in un'altra sede (non visibile): mai un doppione né un 500.
        if (!nuova) throw idUsato();
        return pubblica(tx, ctx, nuova);
      });
      return reply.code(201).send(nc);
    },
  );

  app.get(
    '/nc/:ncId',
    {
      schema: {
        tags: ['nc'],
        summary: 'Dettaglio della non conformità con lo storico',
        security: [{ sessione: [] }],
        params: parametriNc,
        response: { 200: schemaDettaglioNc, ...errori },
      },
    },
    async (req) => dettaglio(contesto(req), req.params.ncId),
  );

  app.patch(
    '/nc/:ncId',
    {
      schema: {
        tags: ['nc'],
        summary: 'Modifica: gravità, responsabile, causa, azione correttiva, scadenza',
        security: [{ sessione: [] }],
        params: parametriNc,
        body: schemaModificaNc,
        response: { 200: schemaNc, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { prima: letti, ...b } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await ncLeggibile(tx, ctx, req.params.ncId, true);
        const p = permessiNc(ctx, prima);
        if (!p.modifica) throw negato();
        // F-401: un campo che si vuole cambiare è stato cambiato da altri dopo che chi salva l'ha
        // letto (altra scheda, altra persona): si avvisa invece di sovrascrivere.
        const cambiatoDaAltri = Object.entries(letti ?? {}).some(
          ([k, v]) =>
            JSON.stringify(v ?? null) !== JSON.stringify(prima[k as keyof RigaNc] ?? null),
        );
        if (cambiatoDaAltri) throw modificataNelFrattempo();
        // Chi ha solo rilevato la NC completa la descrizione e l'azione immediata.
        const campiRilevatore = ['titolo', 'descrizione', 'azioneImmediata'];
        const cambiati = Object.keys(b).filter(
          (k) =>
            JSON.stringify(b[k as keyof typeof b] ?? null) !==
            JSON.stringify(prima[k as keyof RigaNc] ?? null),
        );
        if (!p.gestione && !p.responsabile && cambiati.some((k) => !campiRilevatore.includes(k)))
          throw negato();
        if (b.responsabileId !== undefined && cambiati.includes('responsabileId')) {
          if (!p.gestione) throw negato();
          if (
            b.responsabileId &&
            !(await membriAttivi(tx, ctx.tenantId, [b.responsabileId])).has(b.responsabileId)
          ) {
            throw new ErroreApi(
              422,
              'RESPONSABILE_NON_VALIDO',
              'Il responsabile non è un membro attivo',
            );
          }
        }
        if (cambiati.includes('gravitaId')) await controllaGravita(tx, b.gravitaId);
        if (cambiati.length === 0) return pubblica(tx, ctx, prima);

        const valori = Object.fromEntries(
          cambiati.map((k) => [k, b[k as keyof typeof b] ?? null]),
        ) as Partial<RigaNc>;
        const dopo = await modificaNc(tx, prima.id, valori);
        if (!dopo) throw nonTrovata();
        const base = {
          tenantId: ctx.tenantId,
          sedeId: prima.sedeId,
          ncId: prima.id,
          utenteId: ctx.userId,
        };
        if (cambiati.includes('responsabileId')) {
          await aggiungiEventoNc(tx, {
            ...base,
            tipo: 'assegnata',
            dati: { responsabileId: dopo.responsabileId },
          });
          // F-066: notifica al nuovo responsabile (se non si è assegnata da sé).
          if (dopo.responsabileId) {
            await accodaNotifica(tx, {
              tenantId: ctx.tenantId,
              sedeId: prima.sedeId,
              evento: 'nc.assegnata',
              chiave: `nc:${prima.id}:assegnata:${dopo.responsabileId}`,
              titolo: `Non conformità ${prima.codice} assegnata a te`,
              corpo: prima.titolo,
              link: `/t/${ctx.tenantId}/nc/${prima.id}`,
              utenti: [dopo.responsabileId],
              escludi: [ctx.userId],
            });
          }
        }
        const altri = cambiati.filter((k) => k !== 'responsabileId');
        if (altri.length > 0) {
          await aggiungiEventoNc(tx, { ...base, tipo: 'modificata', dati: { campi: altri } });
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'non_conformita',
          entitaId: prima.id,
          sedeId: prima.sedeId,
          prima: Object.fromEntries(cambiati.map((k) => [k, prima[k as keyof RigaNc] ?? null])),
          dopo: valori,
        });
        return pubblica(tx, ctx, dopo);
      });
    },
  );

  app.post(
    '/nc/:ncId/transizioni',
    {
      schema: {
        tags: ['nc'],
        summary: 'Passaggio di stato (aperta → in trattamento → in verifica → chiusa; annullata)',
        security: [{ sessione: [] }],
        params: parametriNc,
        body: schemaTransizioneNc,
        response: { 200: schemaNc, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { a, nota, firmaId } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await ncLeggibile(tx, ctx, req.params.ncId, true);
        const da = prima.stato as StatoNc;
        // F-401: già nello stato chiesto (doppio tocco, altra scheda): nessun passaggio in più.
        if (da === a) return pubblica(tx, ctx, prima);
        if (!transizioneValida(da, a)) {
          throw new ErroreApi(422, 'TRANSIZIONE_NON_VALIDA', `Da “${da}” non si passa a “${a}”`);
        }
        if (!permessiNc(ctx, prima).transizioni.includes(a)) throw negato();
        let firmaChiusuraId: string | null = null;
        if (a === 'chiusa') {
          // F-053: si chiude solo dopo una verifica efficace, con la propria firma sulla NC.
          if (prima.esitoVerifica !== 'efficace') {
            throw new ErroreApi(
              422,
              'VERIFICA_NON_EFFICACE',
              'Serve una verifica di efficacia con esito efficace',
            );
          }
          const f = firmaId ? await leggiFirma(tx, firmaId) : null;
          const contenuto = await contenutoFirmabile(tx, 'non_conformita', prima.id);
          if (
            !f ||
            f.entitaTipo !== 'non_conformita' ||
            f.entitaId !== prima.id ||
            f.azione !== 'chiude' ||
            f.utenteId !== ctx.userId ||
            !contenuto ||
            f.hashContenuto !== hashCanonico(contenuto.contenuto)
          ) {
            throw new ErroreApi(
              422,
              'FIRMA_OBBLIGATORIA',
              'Per chiudere serve la tua firma sulla non conformità',
            );
          }
          firmaChiusuraId = f.id;
        }
        return pubblica(
          tx,
          ctx,
          await passaStato(tx, ctx, prima, a, nota ?? null, firmaChiusuraId),
        );
      });
    },
  );

  app.post(
    '/nc/:ncId/verifica',
    {
      schema: {
        tags: ['nc'],
        summary:
          'Verifica di efficacia: efficace (si può chiudere) o non efficace (torna in trattamento)',
        security: [{ sessione: [] }],
        params: parametriNc,
        body: schemaVerificaNc,
        response: { 200: schemaNc, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { esito, nota } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await ncLeggibile(tx, ctx, req.params.ncId, true);
        if (prima.stato !== 'in_verifica') {
          throw new ErroreApi(422, 'TRANSIZIONE_NON_VALIDA', 'La non conformità non è in verifica');
        }
        if (!permessiNc(ctx, prima).verifica) throw negato();
        // F-401: la stessa verifica efficace inviata due volte si registra una volta.
        if (
          esito === 'efficace' &&
          prima.esitoVerifica === esito &&
          prima.verificataDa === ctx.userId
        )
          return pubblica(tx, ctx, prima);
        const verificata = await modificaNc(tx, prima.id, {
          esitoVerifica: esito,
          verificataDa: ctx.userId,
          verificataIl: new Date(),
        });
        if (!verificata) throw nonTrovata();
        await aggiungiEventoNc(tx, {
          tenantId: ctx.tenantId,
          sedeId: prima.sedeId,
          ncId: prima.id,
          tipo: 'modificata',
          dati: { campi: ['esitoVerifica'], esito, ...(nota ? { nota } : {}) },
          utenteId: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'verifica',
          entitaTipo: 'non_conformita',
          entitaId: prima.id,
          sedeId: prima.sedeId,
          prima: { esitoVerifica: prima.esitoVerifica },
          dopo: { esitoVerifica: esito, nota: nota ?? null },
        });
        // Non efficace ⇒ di nuovo in trattamento (docs/07 W-05).
        const dopo =
          esito === 'non_efficace'
            ? await passaStato(tx, ctx, verificata, 'in_trattamento', nota ?? null, null)
            : verificata;
        return pubblica(tx, ctx, dopo);
      });
    },
  );

  // F-054: commenti e allegati, in ogni stato tranne chiusa/annullata; storico in `nc_evento`.
  const nuovoEvento = async (
    tx: Tx,
    ctx: ContestoRichiesta,
    nc: RigaNc,
    tipo: 'commento' | 'allegato',
    dati: Record<string, unknown>,
  ) => {
    await aggiungiEventoNc(tx, {
      tenantId: ctx.tenantId,
      sedeId: nc.sedeId,
      ncId: nc.id,
      tipo,
      dati,
      utenteId: ctx.userId,
    });
    await audit(tx, contestoAudit(ctx), {
      azione: tipo,
      entitaTipo: 'non_conformita',
      entitaId: nc.id,
      sedeId: nc.sedeId,
      dopo: dati,
    });
  };
  const ncAperta = async (tx: Tx, ctx: ContestoRichiesta, id: string) => {
    const nc = await ncLeggibile(tx, ctx, id, true);
    richiedi(ctx, 'nc', 'scrittura', nc.sedeId);
    if (ncFinale(nc.stato as StatoNc)) {
      throw new ErroreApi(422, 'NC_CHIUSA', 'La non conformità è chiusa o annullata');
    }
    return nc;
  };

  app.post(
    '/nc/:ncId/commenti',
    {
      schema: {
        tags: ['nc'],
        summary: 'Commento sulla non conformità',
        security: [{ sessione: [] }],
        params: parametriNc,
        body: schemaCommentoNc,
        response: { 200: schemaDettaglioNc, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const nc = await ncAperta(tx, ctx, req.params.ncId);
        const { testo, chiave } = req.body;
        // F-401: lo stesso commento (stessa chiave) inviato di nuovo non si ripete.
        if (chiave && (await eventoNcGiaPresente(tx, nc.id, 'commento', 'chiave', chiave))) return;
        await nuovoEvento(tx, ctx, nc, 'commento', { testo, ...(chiave ? { chiave } : {}) });
      });
      return dettaglio(ctx, req.params.ncId);
    },
  );

  app.post(
    '/nc/:ncId/allegati',
    {
      schema: {
        tags: ['nc'],
        summary: 'Allegato (foto o documento già caricato) sulla non conformità',
        security: [{ sessione: [] }],
        params: parametriNc,
        body: schemaAllegatoNc,
        response: { 200: schemaDettaglioNc, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const nc = await ncAperta(tx, ctx, req.params.ncId);
        const f = await leggiFile(tx, req.body.fileId);
        if (f?.stato !== 'caricato' || f.funzionalita !== 'nc' || f.sedeId !== nc.sedeId) {
          throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File non caricato o di un’altra sede');
        }
        if (await eventoNcGiaPresente(tx, nc.id, 'allegato', 'fileId', f.id)) return;
        await nuovoEvento(tx, ctx, nc, 'allegato', {
          fileId: f.id,
          nome: f.nomeOriginale,
          mime: f.mime,
        });
      });
      return dettaglio(ctx, req.params.ncId);
    },
  );
}
