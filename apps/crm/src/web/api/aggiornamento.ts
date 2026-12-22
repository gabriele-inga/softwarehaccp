/**
 * Ciò che salva l'altro titolare compare da solo (F-358). Ogni pochi secondi la pagina chiede che
 * cosa è cambiato e rilegge solo quello, se lo sta mostrando. Niente di tutto questo conta come
 * attività (C-1): il segnale non rinnova la sessione e le riletture lo dichiarano. È il solo file,
 * con il controllo della sessione, che fa partire richieste senza un gesto; perciò non usa mai le
 * letture normali di TanStack Query, che la rinnoverebbero.
 */
import type { Query, QueryClient, QueryKey } from '@tanstack/react-query';
import { chiamate } from './chiamate.js';
import { eErroreApi, eNonAutenticato } from './errori.js';
import { parteDi, riguarda, type InSospeso, type ParteVista } from './novita.js';
import { chiaviQuery, queryAnnuncio, queryInSospeso } from './query.js';
import type { Novita, Sessione } from './schemi.js';

/** Dalla fine di un giro all'inizio del prossimo: mai due segnali insieme. */
export const ATTESA_MS = 7_000;
const ATTESA_MASSIMA_MS = 60_000;
/** Oltre queste richieste in un giro si avvisa invece di rileggere. */
export const RILETTURE_MASSIME = 10;
/** Un annuncio ogni tanto: più frequente coprirebbe ciò che il lettore di schermo sta leggendo. */
const ANNUNCIO_OGNI_MS = 30_000;

export interface OpzioniAggiornamento {
  client: QueryClient;
  /** Un 401: si torna all'accesso, come per ogni altra richiesta. */
  suSessioneFinita: () => void;
  /** Cambia ciò che si vede senza spostare il punto che si sta guardando. */
  senzaSalti: (cambia: () => void) => void;
  /** Vero se in questo momento ciò che si vede non va spostato. */
  occupato: () => boolean;
}

/** Quante richieste costa rileggere questi dati: uno per pezzo già mostrato. */
const costo = (dati: unknown): number =>
  typeof dati === 'object' && dati !== null && 'pages' in dati && Array.isArray(dati.pages)
    ? dati.pages.length
    : 1;

/** Letta bene e non da rifare. Altrimenti decide chi usa il CRM: la pagina ha già «Riprova». */
const buona = ({ state }: Query): boolean => state.status === 'success' && !state.isInvalidated;
const ferma = ({ state }: Query): boolean => state.fetchStatus === 'idle';

type Esito = 'fatto' | 'riprova' | 'da-aggiornare';

/** Accende l'aggiornamento; la funzione restituita lo spegne e scarta ciò che è in viaggio. */
export function accendiAggiornamento({
  client,
  suSessioneFinita,
  senzaSalti,
  occupato,
}: OpzioniAggiornamento): () => void {
  const sessione = client.getQueryData<Sessione>(chiaviQuery.sessione);
  if (sessione === undefined) return () => undefined;
  // Solo la prima volta: riprenderlo a ogni controllo della sessione salterebbe dei cambi.
  let numero = sessione.novita;
  const spento = new AbortController();
  const memoria = client.getQueryCache();
  let timer: number | undefined;
  let inCorso = false;
  let attesa = ATTESA_MS;
  /** Per quanto chiede di aspettare l'errore più recente di questo giro; `null` se non ce ne sono. */
  let fermatiPer: number | null = null;
  let ultimoAnnuncio = -Infinity;
  let daAnnunciare = new Set<ParteVista>();
  let giro = 0;

  const programma = (tra: number) => {
    window.clearTimeout(timer);
    if (spento.signal.aborted || document.hidden) return;
    timer = window.setTimeout(() => void fai(), tra);
  };

  /** 401: fine. Con ogni altro errore il prossimo giro arriva più tardi. */
  const dopoErrore = (e: unknown) => {
    if (spento.signal.aborted) return;
    if (eNonAutenticato(e)) {
      spegni();
      suSessioneFinita();
      return;
    }
    fermatiPer = Math.max(fermatiPer ?? 0, (eErroreApi(e) ? (e.riprovaTraSecondi ?? 0) : 0) * 1000);
  };

  const rileggi = async (query: Query): Promise<Esito> => {
    const { rileggi: leggi, unisci } = query.meta ?? {};
    if (leggi === undefined) return 'fatto';
    // Una lettura voluta è in corso: ha la precedenza, ma può essere partita prima del cambio.
    if (!ferma(query)) return 'riprova';
    if (!buona(query)) return 'fatto';
    const { data: prima, dataUpdatedAt, dataUpdateCount } = query.state;
    const dopo = await leggi({ segnale: spento.signal, automatica: true }, prima);
    // Uscita, dati svuotati o un altro operatore: questa risposta non è più di nessuno.
    if (spento.signal.aborted || memoria.get(query.queryHash) !== query) return 'fatto';
    // Intanto un gesto ha letto o salvato: la sua risposta può essere più recente di questa.
    const superata = query.state.dataUpdateCount !== dataUpdateCount;
    if (superata || !ferma(query) || !buona(query) || occupato()) return 'riprova';
    const { dati, daAggiornare } = unisci?.(prima, dopo) ?? { dati: dopo, daAggiornare: false };
    senzaSalti(() => {
      // `updatedAt` di prima: questi dati non diventano più freschi per la prossima apertura.
      client.setQueryData(query.queryKey, dati, { updatedAt: dataUpdatedAt });
    });
    const parte = parteDi(query.queryKey);
    if (query.state.data !== prima && parte) daAnnunciare.add(parte);
    return daAggiornare ? 'da-aggiornare' : 'fatto';
  };

  const inSospeso = (chiavi: readonly QueryKey[]) => {
    const prima = client.getQueryData(queryInSospeso.queryKey) ?? [];
    const lettiIl = (chiave: QueryKey) => client.getQueryState(chiave)?.dataUpdatedAt;
    // Ciò che non si vede più si toglie, o tornandoci si troverebbe vecchio e senza avviso.
    for (const { chiave } of prima) {
      client.removeQueries({
        type: 'inactive',
        // Una lettura spenta ma ancora in vista per TanStack è «inactive»: non si toglie.
        predicate: (q) => q.getObserversCount() === 0,
        queryKey: chiave,
        exact: true,
      });
    }
    // Chi è stato riletto con un gesto, o non c'è più, esce dall'elenco.
    const ancora = prima.filter((s) => lettiIl(s.chiave) === s.lettiIl);
    const nuove = chiavi
      .filter((chiave) => !ancora.some((s) => s.chiave === chiave))
      .map((chiave) => ({ chiave, lettiIl: lettiIl(chiave) ?? 0 }));
    const dopo: InSospeso = [...ancora, ...nuove];
    if (dopo.length > 0 || prima.length > 0) client.setQueryData(queryInSospeso.queryKey, dopo);
  };

  const annuncia = () => {
    const adesso = performance.now();
    if (daAnnunciare.size === 0 || adesso - ultimoAnnuncio < ANNUNCIO_OGNI_MS) return;
    ultimoAnnuncio = adesso;
    giro += 1;
    client.setQueryData(queryAnnuncio.queryKey, { giro, parti: [...daAnnunciare] });
    daAnnunciare = new Set();
  };

  const applica = async (novita: Novita): Promise<void> => {
    const ceNeSono = novita.tutto || novita.parti.length > 0;
    const daRileggere = (q: Query) => riguarda(q.queryKey, novita);
    // Ciò che non si vede si toglie: la prossima apertura lo chiede davvero. Mai ciò che si vede:
    // la pagina lo richiederebbe da sé, come se fosse un gesto.
    client.removeQueries({
      type: 'inactive',
      predicate: (q) => q.getObserversCount() === 0 && daRileggere(q),
    });
    const inVista = memoria.findAll({ type: 'active', predicate: daRileggere });
    const sospese: QueryKey[] = ceNeSono
      ? memoria.findAll({ type: 'active', queryKey: chiaviQuery.registro }).map((q) => q.queryKey)
      : [];
    let rimaste = RILETTURE_MASSIME;
    let riprova = false;
    for (const query of inVista.toSorted((a, b) => costo(a.state.data) - costo(b.state.data))) {
      const quante = costo(query.state.data);
      if (quante > rimaste) {
        sospese.push(query.queryKey);
        continue;
      }
      rimaste -= quante;
      let esito: Esito;
      try {
        esito = await rileggi(query);
      } catch (e) {
        // Un 4xx non cambia riprovando: si avvisa e si va avanti.
        const definitivo =
          eErroreApi(e) && e.stato >= 400 && e.stato < 500 && ![401, 429].includes(e.stato);
        if (!definitivo) dopoErrore(e);
        esito = definitivo ? 'da-aggiornare' : 'riprova';
      }
      if (spento.signal.aborted) return;
      if (esito === 'riprova') riprova = true;
      if (esito === 'da-aggiornare') sospese.push(query.queryKey);
    }
    // Se qualcosa va rifatto il numero resta: il prossimo segnale ridà le stesse parti.
    if (!riprova) numero = novita.numero;
    inSospeso(sospese);
    annuncia();
  };

  const fai = async (): Promise<void> => {
    if (inCorso) return;
    inCorso = true;
    fermatiPer = null;
    try {
      const novita = await chiamate.novita(numero, spento.signal);
      if (!spento.signal.aborted) await applica(novita);
    } catch (e) {
      dopoErrore(e);
    }
    inCorso = false;
    attesa =
      fermatiPer === null
        ? ATTESA_MS
        : Math.max(fermatiPer, Math.min(attesa * 2, ATTESA_MASSIMA_MS));
    programma(attesa);
  };

  const cambiaVista = () => {
    // Scheda nascosta: fermi. Quando torna in vista si chiede subito, se non c'è da aspettare.
    if (document.hidden) window.clearTimeout(timer);
    else programma(attesa > ATTESA_MS ? attesa : 0);
  };
  function spegni() {
    spento.abort();
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', cambiaVista);
  }

  document.addEventListener('visibilitychange', cambiaVista);
  programma(attesa);
  return spegni;
}
