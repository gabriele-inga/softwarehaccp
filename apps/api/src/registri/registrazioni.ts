/**
 * Registrazione di un controllo (F-030, docs/06). Idempotente sull'id del client; valori
 * validati sulla versione corrente del modello; esito e campi fuori limite calcolati con i
 * limiti del punto (mai inventati); azione correttiva obbligatoria se fuori limite; doppio orario
 * e "inserimento tardivo" oltre la soglia della sede (Q-007). La riga è immutabile (Q-006).
 */
import {
  accodaNotifica,
  audit,
  campiVersione,
  catenaVersioni,
  controlloDaCollegare,
  correzioneDi,
  inserisciCorrezione,
  inserisciRegistrazione,
  documentiDeiFornitori,
  elencoCriteriQualifica,
  elencoFornitori,
  leggiConfigQualifica,
  elencoPunti,
  leggiFile,
  leggiFornitore,
  leggiGravita,
  leggiLocale,
  leggiModello,
  leggiPunto,
  leggiRegistrazione,
  leggiSede,
  ncDiRegistrazione,
  nomiStrumenti,
  nomiUtenti,
  oggiDellaSede,
  storicoRegistrazioni,
  segnaEseguito,
  sogliaTardiva,
  withTenant,
  type Db,
  type RigaRegistrazione,
  type Tx,
} from '@haccp/db';
import {
  azioneRicevimento,
  can,
  conDurate,
  criteriApplicabili,
  statoDocumentoRichiesto,
  statoQualificaPubblico,
  statoScadenza,
  type ConfigurazioneQualifica,
  dataLocale,
  descriviFuoriLimite,
  giornoLocale,
  schemaCampo,
  schemaCompilazione,
  schemaPacchettoCompilazioni,
  type Compilazione,
  schemaCorrezione,
  schemaErrore,
  schemaEsitoRegistrazione,
  schemaFiltriStorico,
  schemaLimiti,
  schemaEsitoSync,
  schemaNuovaRegistrazione,
  schemaSyncRegistrazioni,
  type EsitoSync,
  type NuovaRegistrazione,
  schemaOggi,
  schemaParametriPunto,
  schemaParametriSede,
  schemaStorico,
  schemaValori,
  schemaVersioni,
  TOLLERANZA_FUTURO_MINUTI,
  valutaLimiti,
  type CampoModello,
  type EsitoRegistrazione,
  type VersioneRegistrazione,
} from '@haccp/shared';
import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { apriNc } from '../nc/servizio.js';
import { lottiDaAnagrafica, lottiPerCompilazione } from './campi-lotto.js';
import { configurazioneQualifica } from '../qualifica-fornitori/configurazione.js';
import { controllaStrumentoRegistrazione, strumentiPerCompilazione } from '../strumenti/rotte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const regola = (codice: string, messaggio: string, dettagli?: unknown) =>
  new ErroreApi(422, codice, messaggio, dettagli);

function esitoPubblico(r: RigaRegistrazione, ncId: string | null = null): EsitoRegistrazione {
  return {
    id: r.id,
    esito: r.esito as EsitoRegistrazione['esito'],
    fuoriLimite: r.campiFuoriLimite,
    tardiva: r.tardiva,
    controlloAttesoId: r.controlloAttesoId,
    ncId,
  };
}

const nonTrovata = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const parametriRegistrazione = z.object({ tenantId: z.uuid(), registrazioneId: z.uuid() });

/**
 * F-031 (docs/08, Q-006): chi registra corregge le **proprie** registrazioni entro la finestra
 * della sede; chi ha `gestione` anche quelle degli altri; oltre la finestra (o senza finestra
 * configurata) serve il flag `A`, che vale anche per le registrazioni altrui.
 */
function regolaCorrezione(
  ctx: ContestoRichiesta,
  prima: RigaRegistrazione,
  finestraMinuti: number | null,
  adesso: Date,
): 'consentita' | 'fuori_finestra' | 'non_propria' | 'negata' {
  if (!can(ctx, 'registri', 'scrittura', prima.sedeId)) return 'negata';
  if (can(ctx, 'registri', 'approvazione', prima.sedeId)) return 'consentita';
  const entro =
    finestraMinuti !== null &&
    adesso.getTime() - prima.ricevutaIl.getTime() <= finestraMinuti * 60_000;
  if (!entro) return 'fuori_finestra';
  if (prima.eseguitaDa !== ctx.userId && !can(ctx, 'registri', 'gestione', prima.sedeId))
    return 'non_propria';
  return 'consentita';
}

async function campiCompilati(tx: Tx, r: RigaRegistrazione): Promise<CampoModello[]> {
  return z
    .array(schemaCampo)
    .parse((await campiVersione(tx, r.modelloId, r.modelloVersione)) ?? []);
}

function versionePubblica(
  r: RigaRegistrazione,
  sostituita: boolean,
  nomi: Map<string, string>,
  strumenti = new Map<string, string>(),
): VersioneRegistrazione {
  return {
    id: r.id,
    versione: r.versione,
    sostituisceId: r.sostituisceId,
    sostituita,
    puntoId: r.puntoControlloId,
    sedeId: r.sedeId,
    eseguitaIl: r.eseguitaIl.toISOString(),
    ricevutaIl: r.ricevutaIl.toISOString(),
    eseguitaDa: { id: r.eseguitaDa, nome: nomi.get(r.eseguitaDa) ?? '' },
    valori: r.valori as Record<string, unknown>,
    esito: r.esito as VersioneRegistrazione['esito'],
    fuoriLimite: r.campiFuoriLimite,
    azioneCorrettiva: r.azioneCorrettiva,
    note: r.note,
    tardiva: r.tardiva,
    motivoRitardo: r.motivoRitardo,
    offline: r.offline,
    motivoCorrezione: r.motivoCorrezione,
    hash: r.hash,
    strumento: r.strumentoId
      ? { id: r.strumentoId, nome: strumenti.get(r.strumentoId) ?? '' }
      : null,
  };
}

/** F-221: il punto richiede lo strumento usato (422 se manca). */
function richiediStrumento(obbligatorio: boolean, strumentoId: string | null) {
  if (obbligatorio && !strumentoId) {
    throw new ErroreApi(
      422,
      'STRUMENTO_OBBLIGATORIO',
      'Indica lo strumento di misura usato per questo controllo',
    );
  }
}

/** Cursore opaco dello storico: ultima voce restituita (orario del controllo e id). */
export const codificaCursore = (r: { eseguitaIl: Date; id: string }) =>
  Buffer.from(JSON.stringify([r.eseguitaIl.toISOString(), r.id])).toString('base64url');
export function decodificaCursore(c: string): { eseguitaIl: Date; id: string } {
  try {
    const [t, id] = z
      .tuple([z.iso.datetime(), z.uuid()])
      .parse(JSON.parse(Buffer.from(c, 'base64url').toString()));
    return { eseguitaIl: new Date(t), id };
  } catch {
    throw new ErroreApi(400, 'VALIDAZIONE', 'Cursore non valido');
  }
}

/**
 * F-038: i campi fornitore devono indicare un fornitore dell'anagrafica, attivo (o lo stesso
 * della versione corretta); il nome si prende dall'anagrafica e resta come fotografia.
 * F-232: con la qualifica attiva e un fornitore sospeso o non qualificato si fotografa anche lo
 * stato; se l'azienda ha scelto il blocco serve la motivazione dell'accettazione.
 */
async function fornitoriDaAnagrafica(
  tx: Tx,
  campi: readonly CampoModello[],
  valori: Record<string, unknown>,
  precedenti: Record<string, unknown>,
): Promise<void> {
  let config: ConfigurazioneQualifica | undefined;
  for (const c of campi.filter((x) => x.tipo === 'fornitore')) {
    const v = valori[c.chiave] as
      { id: string; nome: string; motivoQualifica?: string } | null | undefined;
    if (!v) continue;
    const prima = precedenti[c.chiave] as { id?: unknown; nome?: unknown } | null | undefined;
    if (prima?.id === v.id && typeof prima.nome === 'string') {
      valori[c.chiave] = { ...prima, id: v.id, nome: prima.nome };
      continue;
    }
    const f = await leggiFornitore(tx, v.id);
    if (!f?.attivo) {
      throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente o disattivato');
    }
    config ??= configurazioneQualifica(await leggiConfigQualifica(tx));
    const stato = statoQualificaPubblico(config, f.statoQualifica);
    const azione = azioneRicevimento(config, stato);
    if (azione === 'blocco' && !v.motivoQualifica) {
      throw new ErroreApi(
        422,
        'FORNITORE_DA_MOTIVARE',
        'Fornitore sospeso o non qualificato: scrivi perché accetti la merce',
      );
    }
    valori[c.chiave] = {
      id: f.id,
      nome: f.ragioneSociale,
      ...(azione && stato ? { statoQualifica: stato } : {}),
      ...(azione && v.motivoQualifica ? { motivoQualifica: v.motivoQualifica } : {}),
    };
  }
}

/** F-232: stato di qualifica e documenti da verificare dei fornitori, per la compilazione. */
async function fornitoriPerCompilazione(tx: Tx): Promise<Compilazione['fornitori']> {
  const config = configurazioneQualifica(await leggiConfigQualifica(tx));
  const fornitori = await elencoFornitori(tx, { soloAttivi: true });
  if (!config.attiva) return fornitori.map((f) => ({ id: f.id, nome: f.ragioneSociale }));
  const criteri = (await elencoCriteriQualifica(tx)).map((r) => r.criterio);
  const oggi = dataLocale(new Date());
  const documenti = await documentiDeiFornitori(tx);
  return fornitori.map((f) => {
    const stato = statoQualificaPubblico(config, f.statoQualifica);
    const daVerificare = criteriApplicabili(criteri, f.tipo)
      .filter((c) => c.tipoRisposta === 'documento' && c.categoriaDocumentoId)
      .filter((c) => {
        const s = statoDocumentoRichiesto(
          documenti
            .filter((d) => d.fornitoreId === f.id && d.categoriaId === c.categoriaDocumentoId)
            .map((d) => statoScadenza(d.scadenza, d.preavvisoGiorni, oggi)),
        );
        return s === 'mancante' || s === 'scaduto';
      }).length;
    return {
      id: f.id,
      nome: f.ragioneSociale,
      statoQualifica: stato,
      azioneQualifica: azioneRicevimento(config, stato),
      documentiDaVerificare: daVerificare,
    };
  });
}

type CacheCompilazione = Map<string, Promise<unknown>>;

/** Dati del form di compilazione di un punto (W-02); `cache` evita letture ripetute. */
async function compilazioneDi(
  tx: Tx,
  punto: NonNullable<Awaited<ReturnType<typeof leggiPunto>>>,
  cache: CacheCompilazione,
): Promise<Compilazione> {
  const una = <T>(k: string, f: () => Promise<T>): Promise<T> => {
    let v = cache.get(k) as Promise<T> | undefined;
    if (!v) {
      v = f();
      cache.set(k, v);
    }
    return v;
  };
  const modello = await una(`m:${punto.modelloId}`, () => leggiModello(tx, punto.modelloId));
  const localeId = punto.localeId;
  const loc = localeId ? await una(`l:${localeId}`, () => leggiLocale(tx, localeId)) : null;
  const campi = z.array(schemaCampo).parse(modello?.campi ?? []);
  const fornitori = campi.some((c) => c.tipo === 'fornitore')
    ? await una('fornitori', () => fornitoriPerCompilazione(tx))
    : [];
  return {
    puntoId: punto.id,
    sedeId: punto.sedeId,
    nome: punto.nome,
    locale: loc?.nome ?? null,
    attivo: punto.attivo,
    configurato: punto.configurato,
    valoriEsempio: punto.valoriEsempio,
    apreNcAuto: punto.apreNcAuto,
    campi,
    limiti: schemaLimiti.parse(punto.limiti),
    azioniCorrettive: punto.azioniCorrettive,
    fornitori,
    template: modello?.template ?? null,
    sogliaTardivaMinuti: await una(`s:${punto.sedeId}`, () => sogliaTardiva(tx, punto.sedeId)),
    // F-221: strumenti di misura della sede, se il modello ha valori misurati.
    strumenti:
      campi.some((c) => c.tipo === 'numero') || punto.strumentoObbligatorio
        ? await una(`str:${punto.sedeId}`, () => strumentiPerCompilazione(tx, punto.sedeId))
        : [],
    strumentoObbligatorio: punto.strumentoObbligatorio,
    // F-223: lotti e preparazioni della sede da collegare, se il modello ha campi lotto.
    ...(campi.some((c) => c.tipo === 'lotto')
      ? { lotti: await una(`lot:${punto.sedeId}`, () => lottiPerCompilazione(tx, punto.sedeId)) }
      : {}),
  };
}

export function rotteRegistrazioni(
  istanza: FastifyInstance,
  {
    db,
    smistaNotifiche = () => Promise.resolve(),
  }: { db: Db; smistaNotifiche?: (tenantId: string) => Promise<void> },
): void {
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
        return compilazioneDi(tx, punto, new Map());
      });
    },
  );

  // F-095: dati di compilazione di tutti i punti attivi della sede, da tenere sul dispositivo
  // per compilare senza rete (anche i registri a evento); `versione` cambia con il contenuto.
  app.get(
    '/sedi/:sedeId/compilazioni',
    {
      schema: {
        tags: ['registri'],
        summary: 'Dati di compilazione di tutti i punti attivi della sede (uso offline)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaPacchettoCompilazioni, 403: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const compilazioni = await withTenant(db, contestoDb(ctx), async (tx) => {
        const cache: CacheCompilazione = new Map();
        const punti = (await elencoPunti(tx, sedeId)).filter((p) => p.attivo);
        const elenco: Compilazione[] = [];
        for (const p of punti) elenco.push(await compilazioneDi(tx, p, cache));
        return elenco;
      });
      const versione = createHash('sha256')
        .update(JSON.stringify(compilazioni))
        .digest('hex')
        .slice(0, 16);
      return { versione, compilazioni };
    },
  );

  /**
   * Salva una registrazione (stessa logica per l'invio diretto e per la sincronizzazione della
   * coda offline, F-037): idempotente sull'id del client.
   */
  async function registra(ctx: ContestoRichiesta, sedeId: string, b: NuovaRegistrazione) {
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
        return {
          nuova: false,
          riga: esistente,
          ncId: (await ncDiRegistrazione(tx, esistente.id))?.id ?? null,
        };
      }

      const punto = await leggiPunto(tx, b.puntoId);
      if (punto?.sedeId !== sedeId) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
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
      // F-045: le durate le calcola il server dagli orari.
      const valori = conDurate(campi, letti.data as Record<string, unknown>);
      for (const c of campi.filter((x) => x.tipo === 'foto' || x.tipo === 'allegato')) {
        for (const fileId of (valori[c.chiave] as string[] | null | undefined) ?? []) {
          const f = await leggiFile(tx, fileId);
          if (f?.stato !== 'caricato' || f.funzionalita !== 'registri' || f.sedeId !== sedeId) {
            throw regola('FOTO_NON_VALIDA', 'Foto o allegato non caricato, o di un’altra sede');
          }
        }
      }
      await fornitoriDaAnagrafica(tx, campi, valori, {});
      await lottiDaAnagrafica(tx, campi, valori, sedeId);
      const strumentoId = b.strumentoId ?? null;
      if (strumentoId) await controllaStrumentoRegistrazione(tx, strumentoId, sedeId);
      richiediStrumento(punto.strumentoObbligatorio, strumentoId);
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
      // F-037: per le registrazioni della coda offline conta quando sono state salvate sul
      // dispositivo (l'attesa della rete non è un inserimento tardivo).
      const salvataIl = b.offline && b.salvataIl ? new Date(b.salvataIl) : null;
      const riferimento =
        salvataIl && salvataIl >= eseguitaIl && salvataIl <= adesso ? salvataIl : adesso;
      const tardiva =
        soglia !== null && riferimento.getTime() - eseguitaIl.getTime() > soglia * 60_000;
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
        strumentoId,
      });
      if (!salvata.nuova) {
        // Invio ripetuto: nessuna nuova NC, si restituisce quella già aperta.
        return { ...salvata, ncId: (await ncDiRegistrazione(tx, b.id))?.id ?? null };
      }
      {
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
            ...(strumentoId ? { strumentoId } : {}),
            hash: salvata.riga.hash,
          },
        });
      }
      // F-052 (Q-019): fuori limite su un punto che lo prevede ⇒ NC automatica nella stessa
      // transazione, collegata alla registrazione, con l'azione correttiva come azione immediata.
      let ncId: string | null = null;
      if (risultato === 'non_conforme' && punto.apreNcAuto) {
        const gravita = punto.gravitaNcId ? await leggiGravita(tx, punto.gravitaNcId) : null;
        const nc = await apriNc(tx, ctx, {
          sedeId,
          origine: 'automatica',
          titolo: `${punto.nome}: valore fuori limite`,
          descrizione: descriviFuoriLimite(
            campi,
            valori,
            schemaLimiti.parse(punto.limiti),
            fuoriLimite,
          ),
          gravitaId: gravita?.attiva ? gravita.id : null,
          azioneImmediata: azioneCorrettiva,
          puntoId: punto.id,
          registrazioneId: b.id,
          rilevataIl: eseguitaIl,
        });
        ncId = nc?.id ?? null;
      }
      // F-066 (docs/09): valore fuori limite ⇒ notifica a responsabili HACCP e amministratori
      // della sede (solo per punti configurati).
      if (risultato === 'non_conforme' && punto.configurato) {
        await accodaNotifica(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          evento: 'valore.fuori_limite',
          chiave: `reg:${b.id}`,
          titolo: `Fuori limite: ${punto.nome}`,
          corpo: descriviFuoriLimite(campi, valori, schemaLimiti.parse(punto.limiti), fuoriLimite),
          link: `/t/${ctx.tenantId}/registri/${b.id}`,
          ruoli: ['responsabile_haccp', 'admin'],
          escludi: [ctx.userId],
        });
      }
      return { ...salvata, ncId };
    });
    // F-069: l'avviso fuori limite parte subito dopo il commit (anche dalla sync offline).
    if (esito.nuova && esito.riga.esito === 'non_conforme') await smistaNotifiche(ctx.tenantId);
    return esito;
  }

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
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const esito = await registra(ctx, sedeId, req.body);
      return reply.code(esito.nuova ? 201 : 200).send(esitoPubblico(esito.riga, esito.ncId));
    },
  );

  // F-037: sincronizzazione della coda offline: ogni registrazione nella sua transazione, gli
  // errori restano per elemento (la coda li conserva), i doppioni non si ripetono.
  app.post(
    '/sedi/:sedeId/registrazioni/sync',
    {
      schema: {
        tags: ['registri'],
        summary: 'Invio in blocco della coda offline (idempotente, esito per elemento)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaSyncRegistrazioni,
        response: { 200: schemaEsitoSync, 400: schemaErrore, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const risultati: EsitoSync['risultati'] = [];
      for (const b of req.body.registrazioni) {
        try {
          const e = await registra(ctx, sedeId, { ...b, offline: true });
          risultati.push({
            id: b.id,
            stato: e.nuova ? 'salvata' : 'gia_presente',
            esito: esitoPubblico(e.riga, e.ncId),
            errore: null,
          });
        } catch (errore) {
          if (!(errore instanceof ErroreApi)) throw errore;
          risultati.push({
            id: b.id,
            stato: 'errore',
            esito: null,
            errore: { codice: errore.codice, messaggio: errore.message },
          });
        }
      }
      return { risultati };
    },
  );

  // F-031: catena delle versioni (l'originale resta consultabile) e possibilità di correggere.
  app.get(
    '/registrazioni/:registrazioneId/versioni',
    {
      schema: {
        tags: ['registri'],
        summary: 'Versioni di una registrazione, dalla prima alla più recente',
        security: [{ sessione: [] }],
        params: parametriRegistrazione,
        response: { 200: schemaVersioni, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const adesso = new Date();
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const catena = await catenaVersioni(tx, req.params.registrazioneId);
        const prima = catena[0];
        const ultima = catena.at(-1);
        if (!prima || !ultima) throw nonTrovata();
        richiedi(ctx, 'registri', 'lettura', prima.sedeId);
        const punto = await leggiPunto(tx, prima.puntoControlloId);
        const sede = await leggiSede(tx, prima.sedeId);
        const nomi = await nomiUtenti(
          tx,
          catena.map((r) => r.eseguitaDa),
        );
        const strumenti = await nomiStrumenti(
          tx,
          catena.flatMap((r) => (r.strumentoId ? [r.strumentoId] : [])),
        );
        let nc: { id: string; codice: string } | null = null;
        for (const r of catena) {
          const trovata = await ncDiRegistrazione(tx, r.id);
          if (trovata) nc = { id: trovata.id, codice: trovata.codice };
        }
        return {
          nc,
          campi: await campiCompilati(tx, prima),
          puntoNome: punto?.nome ?? '',
          versioni: catena.map((r) => versionePubblica(r, r !== ultima, nomi, strumenti)),
          correggibile:
            regolaCorrezione(ctx, prima, sede?.finestraCorrezioneMinuti ?? null, adesso) ===
            'consentita',
        };
      });
    },
  );

  app.post(
    '/registrazioni/:registrazioneId/correzioni',
    {
      schema: {
        tags: ['registri'],
        summary: 'Correzione: nuova versione con motivo (l’originale resta)',
        security: [{ sessione: [] }],
        params: parametriRegistrazione,
        body: schemaCorrezione,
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
      const b = req.body;
      const { registrazioneId } = req.params;
      const adesso = new Date();
      const esito = await withTenant(db, contestoDb(ctx), async (tx) => {
        // Invio ripetuto della stessa correzione: si restituisce quanto già salvato.
        const esistente = await leggiRegistrazione(tx, b.id);
        if (esistente) {
          if (esistente.sostituisceId !== registrazioneId) {
            throw new ErroreApi(
              409,
              'ID_GIA_USATO',
              'Identificativo già usato per un’altra registrazione',
            );
          }
          const nc = await ncDiRegistrazione(tx, esistente.id);
          return { nuova: false, riga: esistente, ncId: nc?.id ?? null };
        }
        const daCorreggere = await leggiRegistrazione(tx, registrazioneId);
        if (!daCorreggere) throw nonTrovata();
        richiedi(ctx, 'registri', 'scrittura', daCorreggere.sedeId);
        if (await correzioneDi(tx, daCorreggere.id)) {
          throw new ErroreApi(
            409,
            'GIA_CORRETTA',
            'La registrazione ha già una versione più recente',
          );
        }
        const [prima] = await catenaVersioni(tx, daCorreggere.id);
        if (!prima) throw nonTrovata();
        const sede = await leggiSede(tx, daCorreggere.sedeId);
        const regola = regolaCorrezione(ctx, prima, sede?.finestraCorrezioneMinuti ?? null, adesso);
        if (regola === 'negata') {
          throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');
        }
        if (regola === 'fuori_finestra') {
          throw new ErroreApi(
            403,
            'FUORI_FINESTRA_CORREZIONE',
            'Tempo per correggere scaduto: serve l’approvazione di un responsabile',
          );
        }
        if (regola === 'non_propria') {
          throw new ErroreApi(403, 'NON_PROPRIA', 'Puoi correggere solo le tue registrazioni');
        }

        // Stessa versione del modello dell'originale; limiti attuali del punto.
        const campi = await campiCompilati(tx, daCorreggere);
        const letti = schemaValori(campi).safeParse(b.valori);
        if (!letti.success) {
          throw new ErroreApi(
            400,
            'VALIDAZIONE',
            'Valori non validi',
            z.flattenError(letti.error).fieldErrors,
          );
        }
        // F-045: le durate le calcola il server dagli orari.
        const valori = conDurate(campi, letti.data as Record<string, unknown>);
        for (const c of campi.filter((x) => x.tipo === 'foto' || x.tipo === 'allegato')) {
          for (const fileId of (valori[c.chiave] as string[] | null | undefined) ?? []) {
            const f = await leggiFile(tx, fileId);
            if (
              f?.stato !== 'caricato' ||
              f.funzionalita !== 'registri' ||
              f.sedeId !== daCorreggere.sedeId
            ) {
              throw new ErroreApi(
                422,
                'FOTO_NON_VALIDA',
                'Foto o allegato non caricato, o di un’altra sede',
              );
            }
          }
        }
        await fornitoriDaAnagrafica(
          tx,
          campi,
          valori,
          daCorreggere.valori as Record<string, unknown>,
        );
        await lottiDaAnagrafica(
          tx,
          campi,
          valori,
          daCorreggere.sedeId,
          daCorreggere.valori as Record<string, unknown>,
        );
        const punto = await leggiPunto(tx, daCorreggere.puntoControlloId);
        // F-221: senza indicazione resta lo strumento della versione corretta.
        const strumentoId = b.strumentoId === undefined ? daCorreggere.strumentoId : b.strumentoId;
        if (strumentoId) {
          await controllaStrumentoRegistrazione(
            tx,
            strumentoId,
            daCorreggere.sedeId,
            daCorreggere.strumentoId,
          );
        }
        richiediStrumento(punto?.strumentoObbligatorio ?? false, strumentoId);
        const { esito: risultato, fuoriLimite } = valutaLimiti(
          campi,
          valori,
          schemaLimiti.parse(punto?.limiti ?? {}),
        );
        const azioneCorrettiva = b.azioneCorrettiva ?? null;
        if (risultato === 'non_conforme' && !azioneCorrettiva) {
          throw new ErroreApi(
            422,
            'AZIONE_CORRETTIVA_OBBLIGATORIA',
            'Valore fuori limite: indica l’azione correttiva',
            { fuoriLimite },
          );
        }
        const nuova = await inserisciCorrezione(tx, {
          id: b.id,
          tenantId: ctx.tenantId,
          sedeId: daCorreggere.sedeId,
          puntoControlloId: daCorreggere.puntoControlloId,
          modelloId: daCorreggere.modelloId,
          modelloVersione: daCorreggere.modelloVersione,
          controlloAttesoId: daCorreggere.controlloAttesoId,
          // L'orario del controllo non cambia; l'autore della versione è chi corregge.
          eseguitaIl: daCorreggere.eseguitaIl,
          eseguitaDa: ctx.userId,
          valori,
          esito: risultato,
          campiFuoriLimite: fuoriLimite,
          azioneCorrettiva,
          note: b.note ?? null,
          tardiva: daCorreggere.tardiva,
          motivoRitardo: daCorreggere.motivoRitardo,
          offline: false,
          versione: daCorreggere.versione + 1,
          sostituisceId: daCorreggere.id,
          motivoCorrezione: b.motivo,
          strumentoId,
        });
        if (!nuova) {
          throw new ErroreApi(
            409,
            'GIA_CORRETTA',
            'La registrazione ha già una versione più recente',
          );
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'correggi',
          entitaTipo: 'registrazione',
          entitaId: nuova.id,
          sedeId: nuova.sedeId,
          prima: {
            id: daCorreggere.id,
            versione: daCorreggere.versione,
            valori: daCorreggere.valori,
            esito: daCorreggere.esito,
            azioneCorrettiva: daCorreggere.azioneCorrettiva,
            note: daCorreggere.note,
            strumentoId: daCorreggere.strumentoId,
          },
          dopo: {
            id: nuova.id,
            versione: nuova.versione,
            valori,
            esito: risultato,
            azioneCorrettiva,
            note: nuova.note,
            motivo: b.motivo,
            strumentoId,
            hash: nuova.hash,
          },
        });
        // F-138 (Q-019): una correzione fuori limite apre la NC automatica se il punto lo
        // prevede e nessuna versione della catena ne ha già una (una sola NC per catena).
        let ncId: string | null = null;
        if (risultato === 'non_conforme' && punto?.apreNcAuto) {
          const catena = await catenaVersioni(tx, nuova.id);
          const esistenti = await Promise.all(catena.map((v) => ncDiRegistrazione(tx, v.id)));
          if (esistenti.every((n) => n === null)) {
            const gravita = punto.gravitaNcId ? await leggiGravita(tx, punto.gravitaNcId) : null;
            const nc = await apriNc(tx, ctx, {
              sedeId: nuova.sedeId,
              origine: 'automatica',
              titolo: `${punto.nome}: valore fuori limite (da correzione)`,
              descrizione: descriviFuoriLimite(
                campi,
                valori,
                schemaLimiti.parse(punto.limiti),
                fuoriLimite,
              ),
              gravitaId: gravita?.attiva ? gravita.id : null,
              azioneImmediata: azioneCorrettiva,
              puntoId: punto.id,
              registrazioneId: nuova.id,
              rilevataIl: adesso,
            });
            ncId = nc?.id ?? null;
          }
        }
        // F-069: una correzione che porta fuori limite avvisa come una nuova registrazione.
        const avvisa =
          risultato === 'non_conforme' &&
          daCorreggere.esito !== 'non_conforme' &&
          punto?.configurato === true;
        if (avvisa) {
          await accodaNotifica(tx, {
            tenantId: ctx.tenantId,
            sedeId: nuova.sedeId,
            evento: 'valore.fuori_limite',
            chiave: `reg:${nuova.id}`,
            titolo: `Fuori limite (da correzione): ${punto.nome}`,
            corpo: descriviFuoriLimite(
              campi,
              valori,
              schemaLimiti.parse(punto.limiti),
              fuoriLimite,
            ),
            link: `/t/${ctx.tenantId}/registri/${nuova.id}`,
            ruoli: ['responsabile_haccp', 'admin'],
            escludi: [ctx.userId],
          });
        }
        return { nuova: true, riga: nuova, ncId, avvisa };
      });
      if (esito.nuova && esito.avvisa) await smistaNotifiche(ctx.tenantId);
      return reply.code(esito.nuova ? 201 : 200).send(esitoPubblico(esito.riga, esito.ncId));
    },
  );

  // F-049: storico della sede (versioni correnti), filtri e paginazione a cursore.
  app.get(
    '/sedi/:sedeId/registrazioni',
    {
      schema: {
        tags: ['registri'],
        summary: 'Storico delle registrazioni della sede, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriStorico,
        response: { 200: schemaStorico, 400: schemaErrore, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const q = req.query;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const limite = q.limite ?? 30;
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovata();
        const trovate = await storicoRegistrazioni(tx, {
          sedeId,
          puntoId: q.punto,
          da: q.dal ? giornoLocale(q.dal).inizio : undefined,
          a: q.al ? giornoLocale(q.al).fine : undefined,
          esito: q.esito,
          tardive: q.tardive,
          offline: q.offline,
          dopo: q.cursore ? decodificaCursore(q.cursore) : undefined,
          limite,
        });
        const campi: Record<string, CampoModello[]> = {};
        for (const { riga } of trovate) {
          const chiave = `${riga.modelloId}:${String(riga.modelloVersione)}`;
          campi[chiave] ??= await campiCompilati(tx, riga);
        }
        const strumenti = await nomiStrumenti(
          tx,
          trovate.flatMap(({ riga }) => (riga.strumentoId ? [riga.strumentoId] : [])),
        );
        return { trovate, campi, strumenti };
      });
      const pagina = righe.trovate.slice(0, limite);
      const ultima = pagina.at(-1);
      return {
        voci: pagina.map(({ riga: r, ...x }) => ({
          id: r.id,
          puntoId: r.puntoControlloId,
          puntoNome: x.puntoNome,
          locale: x.locale,
          eseguitaIl: r.eseguitaIl.toISOString(),
          eseguitaDa: [x.autoreNome, x.autoreCognome].filter(Boolean).join(' ') || x.autoreEmail,
          esito: r.esito as 'conforme' | 'non_conforme' | 'non_applicabile',
          valori: r.valori as Record<string, unknown>,
          modello: `${r.modelloId}:${String(r.modelloVersione)}`,
          fuoriLimite: r.campiFuoriLimite,
          azioneCorrettiva: r.azioneCorrettiva,
          versione: r.versione,
          tardiva: r.tardiva,
          offline: r.offline,
          strumento: r.strumentoId ? (righe.strumenti.get(r.strumentoId) ?? null) : null,
        })),
        campi: righe.campi,
        cursore: righe.trovate.length > limite && ultima ? codificaCursore(ultima.riga) : null,
      };
    },
  );
}
