/**
 * Coda offline delle registrazioni (F-037): quando l'invio fallisce per mancanza di rete la
 * registrazione si salva sul dispositivo (IndexedDB) con l'ora del salvataggio e si invia in
 * blocco alla riconnessione (`POST …/registrazioni/sync`, idempotente sull'id). Gli elementi
 * rifiutati dall'api restano in coda con l'errore, da rivedere nella pagina della
 * sincronizzazione (F-095). Ogni voce resta attribuita a chi l'ha registrata: si invia solo con
 * la sessione del suo autore, anche se nel frattempo sul dispositivo ha lavorato un altro utente.
 */
import { schemaEsitoSync, type NuovaRegistrazione } from '@haccp/shared';
import { api } from '../api/client.js';
import { ErroreApi } from '../api/errori.js';

export interface VoceCoda {
  id: string;
  tenantId: string;
  sedeId: string;
  corpo: NuovaRegistrazione;
  salvataIl: string;
  errore: { codice: string; messaggio: string } | null;
  /** F-095: autore (id utente); `null` per le voci salvate prima di F-095. */
  utenteId?: string | null;
  /** F-095: nome del punto, per riconoscere la voce. */
  nome?: string;
}

interface Archivio {
  tutte(): Promise<VoceCoda[]>;
  metti(v: VoceCoda): Promise<void>;
  togli(id: string): Promise<void>;
}

const NOME_DB = 'haccp-offline';
const STORE = 'registrazioni';

function richiesta<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((ok, ko) => {
    r.onsuccess = () => {
      ok(r.result);
    };
    r.onerror = () => {
      ko(r.error ?? new Error('IndexedDB'));
    };
  });
}

function archivioIndexedDb(): Archivio {
  let db: Promise<IDBDatabase> | null = null;
  const apri = () => {
    db ??= new Promise((ok, ko) => {
      const r = indexedDB.open(NOME_DB, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(STORE, { keyPath: 'id' });
      };
      r.onsuccess = () => {
        ok(r.result);
      };
      r.onerror = () => {
        ko(r.error ?? new Error('IndexedDB'));
      };
    });
    return db;
  };
  const store = async (modo: IDBTransactionMode) =>
    (await apri()).transaction(STORE, modo).objectStore(STORE);
  return {
    tutte: async () => richiesta((await store('readonly')).getAll() as IDBRequest<VoceCoda[]>),
    metti: async (v) => {
      await richiesta((await store('readwrite')).put(v));
    },
    togli: async (id) => {
      await richiesta((await store('readwrite')).delete(id));
    },
  };
}

/** In memoria: per i test e per i browser senza IndexedDB (la coda dura quanto la pagina). */
export function archivioInMemoria(): Archivio {
  const voci = new Map<string, VoceCoda>();
  return {
    tutte: () => Promise.resolve([...voci.values()]),
    metti: (v) => {
      voci.set(v.id, v);
      return Promise.resolve();
    },
    togli: (id) => {
      voci.delete(id);
      return Promise.resolve();
    },
  };
}

let archivio: Archivio =
  typeof indexedDB === 'undefined' ? archivioInMemoria() : archivioIndexedDb();
let istantanea: readonly VoceCoda[] = [];
const ascoltatori = new Set<() => void>();

async function aggiorna() {
  istantanea = (await archivio.tutte()).sort((a, b) => a.salvataIl.localeCompare(b.salvataIl));
  for (const f of ascoltatori) f();
}

/** Per i test: sostituisce l'archivio e azzera lo stato. */
export async function usaArchivio(a: Archivio) {
  archivio = a;
  await aggiorna();
}

export const coda = {
  iscrivi(f: () => void) {
    ascoltatori.add(f);
    return () => {
      ascoltatori.delete(f);
    };
  },
  voci: () => istantanea,
  carica: aggiorna,
  async aggiungi(
    tenantId: string,
    sedeId: string,
    corpo: NuovaRegistrazione,
    { utenteId = null, nome = '' }: { utenteId?: string | null; nome?: string } = {},
  ) {
    const salvataIl = new Date().toISOString();
    await archivio.metti({
      id: corpo.id,
      tenantId,
      sedeId,
      corpo: { ...corpo, offline: true, salvataIl },
      salvataIl,
      errore: null,
      utenteId,
      nome,
    });
    await aggiorna();
  },
  /** F-095: nuovo tentativo per una voce rifiutata (es. dopo che il consulente ha corretto il punto). */
  async riprova(id: string) {
    const v = (await archivio.tutte()).find((x) => x.id === id);
    if (v) await archivio.metti({ ...v, errore: null });
    await aggiorna();
  },
  /** F-095: scarta una voce (non sarà mai inviata). */
  async elimina(id: string) {
    await archivio.togli(id);
    await aggiorna();
  },
};

/** La voce si invia con la sessione di `utenteId` (le voci senza autore con qualsiasi sessione). */
export const diUtente = (v: VoceCoda, utenteId: string) => !v.utenteId || v.utenteId === utenteId;

let inCorso: Promise<{ inviate: number; errori: number }> | null = null;

/**
 * Invia le voci dell'utente `utenteId` per azienda e sede, a blocchi. Le salvate e le già
 * presenti escono dalla coda, quelle rifiutate restano con l'errore; senza rete ci si ferma e si
 * riprova più tardi.
 */
export function sincronizza(utenteId: string): Promise<{ inviate: number; errori: number }> {
  inCorso ??= (async () => {
    let inviate = 0;
    let errori = 0;
    try {
      const voci = (await archivio.tutte()).filter(
        (v) => v.errore === null && diUtente(v, utenteId),
      );
      const gruppi = new Map<string, VoceCoda[]>();
      for (const v of voci) {
        const k = `${v.tenantId}/${v.sedeId}`;
        gruppi.set(k, [...(gruppi.get(k) ?? []), v]);
      }
      for (const elenco of gruppi.values()) {
        const primo = elenco[0];
        if (!primo) continue;
        for (let i = 0; i < elenco.length; i += 50) {
          const blocco = elenco.slice(i, i + 50);
          const esito = await api.post(
            `/t/${encodeURIComponent(primo.tenantId)}/sedi/${encodeURIComponent(primo.sedeId)}/registrazioni/sync`,
            { registrazioni: blocco.map((v) => v.corpo) },
            schemaEsitoSync,
          );
          for (const r of esito.risultati) {
            const v = blocco.find((x) => x.id === r.id);
            if (!v) continue;
            if (r.stato === 'errore' && r.errore) {
              await archivio.metti({ ...v, errore: r.errore });
              errori++;
            } else {
              await archivio.togli(v.id);
              inviate++;
            }
          }
        }
      }
    } catch (e) {
      // Ancora senza rete: si riproverà; gli altri errori (es. sessione scaduta) idem.
      if (!(e instanceof ErroreApi)) throw e;
    } finally {
      await aggiorna();
      inCorso = null;
    }
    return { inviate, errori };
  })();
  return inCorso;
}

/** Errore di rete (nessuna risposta dal server): la registrazione va in coda. */
export const senzaRete = (e: unknown) => e instanceof ErroreApi && e.stato === 0;
