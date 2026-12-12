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
  leggiProdottoPulizia,
  leggiPunto,
  leggiSede,
  leggiVocePulizie,
  modificaPunto,
  modificaVocePulizie,
  storicoPulizie,
  vociPianoPulizie,
  withTenant,
  type Db,
  type RigaProdottoPulizia,
  type Tx,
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
  type ProdottoPulizia,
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
    prodotto: r.prodotto,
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

/** F-225: prodotto dell'anagrafica nella forma pubblica. */
export const prodottoPuliziaPubblico = (p: RigaProdottoPulizia): ProdottoPulizia => ({
  id: p.id,
  nome: p.nome,
  tipo: p.tipo as ProdottoPulizia['tipo'],
  dosaggio: p.dosaggio,
  tempoContattoMinuti: p.tempoContattoMinuti,
  risciacquo: p.risciacquo,
  schedaFileId: p.schedaFileId,
  note: p.note,
  attivo: p.attivo,
});

/** Riga di `vociPianoPulizie` nella forma pubblica. */
function vocePubblica(r: Awaited<ReturnType<typeof vociPianoPulizie>>[number]): VocePulizie {
  return {
    id: r.voce.id,
    attivita: r.voce.attivita as VocePulizie['attivita'],
    superficie: r.voce.superficie,
    localeId: r.voce.localeId,
    locale: r.locale,
    prodotto: r.voce.prodotto,
    prodottoId: r.voce.prodottoId,
    prodottoAnagrafica: r.prodotto ? prodottoPuliziaPubblico(r.prodotto) : null,
    metodo: r.voce.metodo,
    verifica: r.voce.verifica,
    puntoId: r.voce.puntoControlloId,
    attivo: r.punto.attivo,
    configurato: r.punto.configurato,
  };
}

async function leggiVocePubblica(tx: Tx, sedeId: string, voceId: string): Promise<VocePulizie> {
  const riga = (await vociPianoPulizie(tx, sedeId)).find((r) => r.voce.id === voceId);
  if (!riga) throw nonTrovato();
  return vocePubblica(riga);
}

/** F-225: si collega solo un prodotto attivo dell'azienda (un altro tenant non è visibile). */
async function controllaProdotto(
  tx: Tx,
  prodottoId: string | null | undefined,
  attuale?: string | null,
) {
  if (!prodottoId || prodottoId === attuale) return;
  const p = await leggiProdottoPulizia(tx, prodottoId);
  if (!p?.attivo) {
    throw new ErroreApi(
      422,
      'PRODOTTO_NON_VALIDO',
      'Prodotto di pulizia non trovato o disattivato',
    );
  }
}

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
      return { voci: righe.map(vocePubblica) };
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
        await controllaProdotto(tx, b.prodottoId);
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
          prodottoId: b.prodottoId ?? null,
          metodo: b.metodo ?? null,
          verifica: b.verifica ?? null,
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
            prodottoId: nuova.prodottoId,
            metodo: nuova.metodo,
            verifica: nuova.verifica,
            puntoControlloId: punto.id,
          },
        });
        return leggiVocePubblica(tx, sedeId, nuova.id);
      });
      return reply.code(201).send(voce);
    },
  );
  app.patch(
    '/sedi/:sedeId/piano-pulizie/:voceId',
    {
      schema: {
        tags: ['registri'],
        summary:
          'Modifica superficie, locale, prodotto, metodo o verifica di una voce del piano pulizie',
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
        await controllaProdotto(tx, b.prodottoId, attuale.prodottoId);
        const campi = {
          ...(b.superficie === undefined ? {} : { superficie: b.superficie }),
          ...(b.localeId === undefined ? {} : { localeId: b.localeId }),
          ...(b.prodotto === undefined ? {} : { prodotto: b.prodotto }),
          ...(b.prodottoId === undefined ? {} : { prodottoId: b.prodottoId }),
          ...(b.metodo === undefined ? {} : { metodo: b.metodo }),
          ...(b.verifica === undefined ? {} : { verifica: b.verifica }),
        };
        const voce = await modificaVocePulizie(tx, voceId, sedeId, campi);
        if (!voce) throw nonTrovato();
        const confrontati = [
          'superficie',
          'localeId',
          'prodotto',
          'prodottoId',
          'metodo',
          'verifica',
        ] as const;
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
        return leggiVocePubblica(tx, sedeId, voceId);
      });
    },
  );
}
