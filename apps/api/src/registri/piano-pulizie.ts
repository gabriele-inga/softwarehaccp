/**
 * Piano pulizie (F-041, docs/05 `voce_piano_pulizie`): ogni voce crea il proprio punto di
 * controllo dal template "pulizia", quindi controlli attesi separati con la frequenza impostata
 * sul punto. L'elenco serve anche al Dipendente per segnare più pulizie insieme.
 */
import {
  addettiPulizie,
  audit,
  contaStoricoPulizie,
  creaPunto,
  creaVocePulizie,
  leggiPunto,
  leggiSede,
  leggiVocePulizie,
  modificaPunto,
  modificaVocePulizie,
  storicoPulizie,
  vociPianoPulizie,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  configurazioneCompleta,
  giornoLocale,
  schemaErrore,
  schemaFiltriStoricoPulizie,
  schemaModificaVocePulizie,
  schemaNuovaVocePulizie,
  schemaParametriSede,
  schemaParametriVocePulizie,
  schemaPianoPulizie,
  schemaStoricoPulizie,
  schemaVocePulizie,
  TEMPLATE_REGISTRO,
  type EsecuzionePulizia,
  type Frequenza,
  type VocePulizie,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { pianificaPunto } from './pianifica.js';
import { codificaCursore, decodificaCursore } from './registrazioni.js';
import {
  campiModello,
  CONFRONTATI,
  controllaLocale,
  modelloPerTemplate,
  puntoPubblico,
} from './punti.js';

/** Nome leggibile di un addetto (nome e cognome, altrimenti l'email). */
export const nomeAddetto = (u: { nome: string | null; cognome: string | null; email: string }) =>
  [u.nome, u.cognome].filter(Boolean).join(' ') || u.email;

/** F-173: riga di `storicoPulizie` nella forma pubblica (storico e modalità ispezione). */
export function esecuzionePubblica(
  r: Awaited<ReturnType<typeof storicoPulizie>>[number],
): EsecuzionePulizia {
  return {
    id: r.id,
    voceId: r.voceId,
    attivita: r.attivita as EsecuzionePulizia['attivita'],
    superficie: r.superficie,
    localeId: r.localeId,
    locale: r.locale,
    eseguitaIl: r.eseguitaIl.toISOString(),
    addettoId: r.addettoId,
    addetto: nomeAddetto({ nome: r.addettoNome, cognome: r.addettoCognome, email: r.addettoEmail }),
    tardiva: r.tardiva,
    motivoRitardo: r.motivoRitardo,
    versione: r.versione,
  };
}

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

export function rottePianoPulizie(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/piano-pulizie',
    {
      schema: {
        tags: ['registri'],
        summary: 'Voci del piano pulizie della sede con il punto di controllo collegato',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaPianoPulizie, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return vociPianoPulizie(tx, sedeId);
      });
      return {
        voci: righe.map((r): VocePulizie => ({
          id: r.voce.id,
          attivita: r.voce.attivita as VocePulizie['attivita'],
          superficie: r.voce.superficie,
          localeId: r.voce.localeId,
          locale: r.locale,
          prodotto: r.voce.prodotto,
          metodo: r.voce.metodo,
          puntoId: r.voce.puntoControlloId,
          attivo: r.punto.attivo,
          configurato: r.punto.configurato,
        })),
      };
    },
  );

  // F-173: storico delle esecuzioni per addetto, filtri e paginazione a cursore.
  app.get(
    '/sedi/:sedeId/piano-pulizie/storico',
    {
      schema: {
        tags: ['registri'],
        summary: 'Storico di pulizie e sanificazioni della sede: quando, cosa e chi ha registrato',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriStoricoPulizie,
        response: { 200: schemaStoricoPulizie, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const q = req.query;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const limite = q.limite ?? 50;
      const filtri = {
        sedeId,
        da: q.dal ? giornoLocale(q.dal).inizio : undefined,
        a: q.al ? giornoLocale(q.al).fine : undefined,
        localeId: q.locale,
        addettoId: q.addetto,
        attivita: q.attivita,
      };
      const dopo = q.cursore ? decodificaCursore(q.cursore) : undefined;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const trovate = await storicoPulizie(tx, { ...filtri, dopo, limite });
        const pagina = trovate.slice(0, limite);
        const ultima = pagina.at(-1);
        const locali = new Map<string, string>();
        for (const r of await vociPianoPulizie(tx, sedeId))
          if (r.voce.localeId && r.locale) locali.set(r.voce.localeId, r.locale);
        return {
          voci: pagina.map(esecuzionePubblica),
          totale: await contaStoricoPulizie(tx, filtri),
          cursore: trovate.length > limite && ultima ? codificaCursore(ultima) : null,
          addetti: (await addettiPulizie(tx, sedeId)).map((u) => ({
            id: u.id,
            nome: nomeAddetto(u),
          })),
          locali: [...locali]
            .map(([id, nome]) => ({ id, nome }))
            .sort((x, y) => x.nome.localeCompare(y.nome, 'it')),
        };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/piano-pulizie',
    {
      schema: {
        tags: ['registri'],
        summary: 'Nuova voce: crea il punto di controllo dal template "pulizia"',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovaVocePulizie,
        response: { 201: schemaVocePulizie, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      // F-168: pulizia e sanificazione hanno ciascuna il proprio registro.
      const template = TEMPLATE_REGISTRO.find((t) => t.codice === b.attivita);
      if (!template) throw new ErroreApi(500, 'TEMPLATE_MANCANTE', 'Template mancante');
      const voce = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const modello = await modelloPerTemplate(tx, ctx, template);
        const campi = await campiModello(tx, modello.id);
        const frequenza: Frequenza | null = b.frequenza ?? null;
        const punto = await creaPunto(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          modelloId: modello.id,
          nome: b.superficie,
          localeId: b.localeId ?? null,
          limiti: {},
          frequenza,
          apreNcAuto: false,
          azioniCorrettive: [],
          puntoCriticoCodice: null,
          attivo: true,
          configurato: configurazioneCompleta(campi, {}, frequenza),
          valoriEsempio: b.valoriEsempio ?? false,
        });
        await pianificaPunto(tx, punto);
        const pubblico = puntoPubblico(punto);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'punto_controllo',
          entitaId: punto.id,
          sedeId,
          dopo: Object.fromEntries(CONFRONTATI.map((k) => [k, pubblico[k]])),
        });
        const nuova = await creaVocePulizie(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          localeId: b.localeId ?? null,
          attivita: b.attivita,
          superficie: b.superficie,
          prodotto: b.prodotto ?? null,
          metodo: b.metodo ?? null,
          puntoControlloId: punto.id,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'voce_piano_pulizie',
          entitaId: nuova.id,
          sedeId,
          dopo: {
            attivita: nuova.attivita,
            superficie: nuova.superficie,
            localeId: nuova.localeId,
            prodotto: nuova.prodotto,
            metodo: nuova.metodo,
            puntoControlloId: punto.id,
          },
        });
        const [riga] = (await vociPianoPulizie(tx, sedeId)).filter((r) => r.voce.id === nuova.id);
        return {
          id: nuova.id,
          attivita: nuova.attivita as VocePulizie['attivita'],
          superficie: nuova.superficie,
          localeId: nuova.localeId,
          locale: riga?.locale ?? null,
          prodotto: nuova.prodotto,
          metodo: nuova.metodo,
          puntoId: punto.id,
          attivo: punto.attivo,
          configurato: punto.configurato,
        };
      });
      return reply.code(201).send(voce);
    },
  );
  app.patch(
    '/sedi/:sedeId/piano-pulizie/:voceId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Modifica superficie, locale, prodotto o metodo di una voce del piano pulizie',
        security: [{ sessione: [] }],
        params: schemaParametriVocePulizie,
        body: schemaModificaVocePulizie,
        response: { 200: schemaVocePulizie, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, voceId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiVocePulizie(tx, voceId, sedeId);
        if (!attuale) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const campi = {
          ...(b.superficie === undefined ? {} : { superficie: b.superficie }),
          ...(b.localeId === undefined ? {} : { localeId: b.localeId }),
          ...(b.prodotto === undefined ? {} : { prodotto: b.prodotto }),
          ...(b.metodo === undefined ? {} : { metodo: b.metodo }),
        };
        const voce = await modificaVocePulizie(tx, voceId, sedeId, campi);
        if (!voce) throw nonTrovato();
        const confrontati = ['superficie', 'localeId', 'prodotto', 'metodo'] as const;
        const cambiati = confrontati.filter((k) => attuale[k] !== voce[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'voce_piano_pulizie',
            entitaId: voceId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, attuale[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, voce[k]])),
          });
        }
        // Il punto collegato porta il nome della superficie e lo stesso locale.
        const punto = await leggiPunto(tx, voce.puntoControlloId);
        if (punto && (punto.nome !== voce.superficie || punto.localeId !== voce.localeId)) {
          await modificaPunto(tx, punto.id, sedeId, {
            nome: voce.superficie,
            localeId: voce.localeId,
          });
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'punto_controllo',
            entitaId: punto.id,
            sedeId,
            prima: { nome: punto.nome, localeId: punto.localeId },
            dopo: { nome: voce.superficie, localeId: voce.localeId },
          });
        }
        const [riga] = (await vociPianoPulizie(tx, sedeId)).filter((r) => r.voce.id === voceId);
        if (!riga) throw nonTrovato();
        return {
          id: voce.id,
          attivita: voce.attivita as VocePulizie['attivita'],
          superficie: voce.superficie,
          localeId: voce.localeId,
          locale: riga.locale,
          prodotto: voce.prodotto,
          metodo: voce.metodo,
          puntoId: voce.puntoControlloId,
          attivo: riga.punto.attivo,
          configurato: riga.punto.configurato,
        };
      });
    },
  );
}
