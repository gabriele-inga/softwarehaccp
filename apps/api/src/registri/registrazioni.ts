/**
 * Registrazione di un controllo (F-030, docs/06). Idempotente sull'id del client; valori
 * validati sulla versione corrente del modello; esito e campi fuori limite calcolati con i
 * limiti del punto (mai inventati); azione correttiva obbligatoria se fuori limite; doppio orario
 * e "inserimento tardivo" oltre la soglia della sede (Q-007). La riga è immutabile (Q-006).
 */
import {
  audit,
  controlloDaCollegare,
  inserisciRegistrazione,
  leggiFile,
  leggiLocale,
  leggiModello,
  leggiPunto,
  leggiRegistrazione,
  leggiSede,
  oggiDellaSede,
  segnaEseguito,
  sogliaTardiva,
  withTenant,
  type Db,
  type RigaRegistrazione,
} from '@haccp/db';
import {
  dataLocale,
  giornoLocale,
  schemaCampo,
  schemaCompilazione,
  schemaErrore,
  schemaEsitoRegistrazione,
  schemaLimiti,
  schemaNuovaRegistrazione,
  schemaOggi,
  schemaParametriPunto,
  schemaParametriSede,
  schemaValori,
  TOLLERANZA_FUTURO_MINUTI,
  valutaLimiti,
  type EsitoRegistrazione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const regola = (codice: string, messaggio: string, dettagli?: unknown) =>
  new ErroreApi(422, codice, messaggio, dettagli);

function esitoPubblico(r: RigaRegistrazione): EsitoRegistrazione {
  return {
    id: r.id,
    esito: r.esito as EsitoRegistrazione['esito'],
    fuoriLimite: r.campiFuoriLimite,
    tardiva: r.tardiva,
    controlloAttesoId: r.controlloAttesoId,
    ncId: null,
  };
}

export function rotteRegistrazioni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  // F-032: schermata "Oggi" (docs/07 W-01) nel fuso Europe/Rome.
  app.get(
    '/sedi/:sedeId/oggi',
    {
      schema: {
        tags: ['registri'],
        summary: 'Controlli del giorno: da fare, mancati (anche di ieri), fatti e a evento',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ data: z.iso.date().optional() }),
        response: { 200: schemaOggi, 400: schemaErrore, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const adesso = new Date();
      const data = req.query.data ?? dataLocale(adesso);
      const giorno = giornoLocale(data);
      // I mancati si mostrano anche del giorno prima, per l'inserimento tardivo.
      const da = new Date(giorno.inizio.getTime() - 86_400_000);
      const dati = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId)))
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        return oggiDellaSede(tx, sedeId, da, giorno.fine);
      });
      const voce = (c: (typeof dati.controlli)[number]) => ({
        controlloId: c.controlloId,
        puntoId: c.puntoId,
        nome: c.nome,
        locale: c.locale,
        finestraInizio: c.finestraInizio.toISOString(),
        finestraFine: c.finestraFine.toISOString(),
        inCorso: c.finestraInizio <= adesso,
      });
      // Una finestra chiusa è mancata anche se il job orario non l'ha ancora segnata.
      const scaduto = (c: (typeof dati.controlli)[number]) =>
        c.stato === 'mancato' || c.finestraFine <= adesso;
      return {
        data,
        daFare: dati.controlli
          .filter(
            (c) => !scaduto(c) && c.finestraInizio < giorno.fine && c.finestraFine > giorno.inizio,
          )
          .map(voce),
        mancati: dati.controlli.filter(scaduto).map(voce),
        fatti: dati.fatti
          .filter((f) => f.eseguitaIl >= giorno.inizio)
          .map((f) => ({
            registrazioneId: f.registrazioneId,
            puntoId: f.puntoId,
            nome: f.nome,
            eseguitaIl: f.eseguitaIl.toISOString(),
            esito: f.esito as 'conforme' | 'non_conforme' | 'non_applicabile',
            valori: f.valori as Record<string, unknown>,
            tardiva: f.tardiva,
          })),
        aEvento: dati.aEvento,
      };
    },
  );

  // F-033: dati per il form di compilazione (W-02), per chi registra i controlli della sede.
  app.get(
    '/sedi/:sedeId/punti-controllo/:puntoId/compilazione',
    {
      schema: {
        tags: ['registri'],
        summary: 'Campi, limiti e azioni correttive per compilare un punto di controllo',
        security: [{ sessione: [] }],
        params: schemaParametriPunto,
        response: { 200: schemaCompilazione, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, puntoId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const punto = await leggiPunto(tx, puntoId);
        if (punto?.sedeId !== sedeId)
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const modello = await leggiModello(tx, punto.modelloId);
        const loc = punto.localeId ? await leggiLocale(tx, punto.localeId) : null;
        return {
          puntoId: punto.id,
          sedeId,
          nome: punto.nome,
          locale: loc?.nome ?? null,
          attivo: punto.attivo,
          configurato: punto.configurato,
          valoriEsempio: punto.valoriEsempio,
          apreNcAuto: punto.apreNcAuto,
          campi: z.array(schemaCampo).parse(modello?.campi ?? []),
          limiti: schemaLimiti.parse(punto.limiti),
          azioniCorrettive: punto.azioniCorrettive,
        };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/registrazioni',
    {
      schema: {
        tags: ['registri'],
        summary: 'Nuova registrazione (id del client, idempotente)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovaRegistrazione,
        response: {
          200: schemaEsitoRegistrazione,
          201: schemaEsitoRegistrazione,
          400: schemaErrore,
          403: schemaErrore,
          404: schemaErrore,
          409: schemaErrore,
          422: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const b = req.body;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const adesso = new Date();
      const eseguitaIl = new Date(b.eseguitaIl);

      const esito = await withTenant(db, contestoDb(ctx), async (tx) => {
        // Invio ripetuto (rete instabile, coda offline): si restituisce quanto già salvato.
        const esistente = await leggiRegistrazione(tx, b.id);
        if (esistente) {
          if (esistente.puntoControlloId !== b.puntoId || esistente.sedeId !== sedeId) {
            throw new ErroreApi(
              409,
              'ID_GIA_USATO',
              'Identificativo già usato per un’altra registrazione',
            );
          }
          return { nuova: false, riga: esistente };
        }

        const punto = await leggiPunto(tx, b.puntoId);
        if (punto?.sedeId !== sedeId)
          throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        if (!punto.attivo || !punto.configurato) {
          throw regola(
            'PUNTO_NON_CONFIGURATO',
            'Il punto di controllo non è attivo o non è ancora configurato',
          );
        }
        const modello = await leggiModello(tx, punto.modelloId);
        if (!modello)
          throw regola('PUNTO_NON_CONFIGURATO', 'Modello del punto di controllo mancante');
        const campi = z.array(schemaCampo).parse(modello.campi);

        const letti = schemaValori(campi).safeParse(b.valori);
        if (!letti.success) {
          throw new ErroreApi(
            400,
            'VALIDAZIONE',
            'Valori non validi',
            z.flattenError(letti.error).fieldErrors,
          );
        }
        const valori = letti.data as Record<string, unknown>;
        for (const c of campi.filter((x) => x.tipo === 'foto')) {
          for (const fileId of (valori[c.chiave] as string[] | null | undefined) ?? []) {
            const f = await leggiFile(tx, fileId);
            if (f?.stato !== 'caricato' || f.funzionalita !== 'registri' || f.sedeId !== sedeId) {
              throw regola('FOTO_NON_VALIDA', 'Foto non caricata o di un’altra sede');
            }
          }
        }
        if (eseguitaIl.getTime() > adesso.getTime() + TOLLERANZA_FUTURO_MINUTI * 60_000) {
          throw regola(
            'ORARIO_NEL_FUTURO',
            'L’orario del controllo è nel futuro: controlla l’ora del dispositivo',
          );
        }

        const { esito: risultato, fuoriLimite } = valutaLimiti(
          campi,
          valori,
          schemaLimiti.parse(punto.limiti),
        );
        const azioneCorrettiva = b.azioneCorrettiva ?? null;
        if (risultato === 'non_conforme' && !azioneCorrettiva) {
          throw regola(
            'AZIONE_CORRETTIVA_OBBLIGATORIA',
            'Valore fuori limite: indica l’azione correttiva',
            {
              fuoriLimite,
            },
          );
        }
        const soglia = await sogliaTardiva(tx, sedeId);
        const tardiva =
          soglia !== null && adesso.getTime() - eseguitaIl.getTime() > soglia * 60_000;
        const motivoRitardo = b.motivoRitardo ?? null;
        if (tardiva && !motivoRitardo) {
          throw regola('MOTIVO_RITARDO_OBBLIGATORIO', 'Inserimento tardivo: indica il motivo');
        }

        const controlloId = await controlloDaCollegare(tx, punto.id, eseguitaIl);
        const salvata = await inserisciRegistrazione(tx, {
          id: b.id,
          tenantId: ctx.tenantId,
          sedeId,
          puntoControlloId: punto.id,
          modelloId: modello.id,
          modelloVersione: modello.versione,
          controlloAttesoId: controlloId,
          eseguitaIl,
          eseguitaDa: ctx.userId,
          valori,
          esito: risultato,
          campiFuoriLimite: fuoriLimite,
          azioneCorrettiva,
          note: b.note ?? null,
          tardiva,
          motivoRitardo,
          offline: b.offline ?? false,
        });
        if (salvata.nuova) {
          if (controlloId) await segnaEseguito(tx, controlloId, b.id);
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'registrazione',
            entitaId: b.id,
            sedeId,
            dopo: {
              puntoControlloId: punto.id,
              eseguitaIl: eseguitaIl.toISOString(),
              valori,
              esito: risultato,
              fuoriLimite,
              azioneCorrettiva,
              tardiva,
              hash: salvata.riga.hash,
            },
          });
        }
        return salvata;
      });
      return reply.code(esito.nuova ? 201 : 200).send(esitoPubblico(esito.riga));
    },
  );
}
