/**
 * Dati di riferimento sul dispositivo (F-095): le letture necessarie per compilare (utente,
 * contesto, sedi, "Oggi", dati di compilazione dei punti) si salvano a ogni risposta e, senza
 * rete, si usa l'ultima copia salvata. Ogni copia porta la versione del formato: dopo un
 * aggiornamento dell'app che lo cambia le copie vecchie si ignorano. Si svuota all'uscita.
 */
import type { z } from 'zod';
import { ErroreApi } from '../api/errori.js';

/** Da aumentare quando cambia la forma dei dati salvati. */
export const VERSIONE_RIFERIMENTI = 1;

export interface CopiaRiferimento {
  chiave: string;
  versione: number;
  salvataIl: string;
  dati: unknown;
}

interface ArchivioRiferimenti {
  leggi(chiave: string): Promise<CopiaRiferimento | undefined>;
  scrivi(c: CopiaRiferimento): Promise<void>;
  svuota(): Promise<void>;
}

const NOME_DB = 'haccp-riferimenti';
const STORE = 'copie';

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

function archivioIndexedDb(): ArchivioRiferimenti {
  let db: Promise<IDBDatabase> | null = null;
  const apri = () => {
    db ??= new Promise((ok, ko) => {
      const r = indexedDB.open(NOME_DB, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(STORE, { keyPath: 'chiave' });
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
    leggi: async (chiave) =>
      richiesta((await store('readonly')).get(chiave) as IDBRequest<CopiaRiferimento | undefined>),
    scrivi: async (c) => {
      await richiesta((await store('readwrite')).put(c));
    },
    svuota: async () => {
      await richiesta((await store('readwrite')).clear());
    },
  };
}

/** In memoria: per i test e per i browser senza IndexedDB. */
export function riferimentiInMemoria(): ArchivioRiferimenti {
  const copie = new Map<string, CopiaRiferimento>();
  return {
    leggi: (chiave) => Promise.resolve(copie.get(chiave)),
    scrivi: (c) => {
      copie.set(c.chiave, c);
      return Promise.resolve();
    },
    svuota: () => {
      copie.clear();
      return Promise.resolve();
    },
  };
}

let archivio: ArchivioRiferimenti =
  typeof indexedDB === 'undefined' ? riferimentiInMemoria() : archivioIndexedDb();

/** Per i test: sostituisce l'archivio. */
export function usaRiferimenti(a: ArchivioRiferimenti) {
  archivio = a;
}

export const riferimenti = {
  /** Copia valida (versione corrente e forma attesa) oppure `undefined`. */
  async leggi<T>(
    chiave: string,
    schema: z.ZodType<T>,
  ): Promise<{ dati: T; salvataIl: string } | undefined> {
    let c: CopiaRiferimento | undefined;
    try {
      c = await archivio.leggi(chiave);
    } catch {
      return undefined;
    }
    if (c?.versione !== VERSIONE_RIFERIMENTI) return undefined;
    const letto = schema.safeParse(c.dati);
    return letto.success ? { dati: letto.data, salvataIl: c.salvataIl } : undefined;
  },
  async scrivi(chiave: string, dati: unknown): Promise<void> {
    try {
      await archivio.scrivi({
        chiave,
        versione: VERSIONE_RIFERIMENTI,
        salvataIl: new Date().toISOString(),
        dati,
      });
    } catch {
      // Spazio esaurito o archivio non disponibile: si lavora solo online.
    }
  },
  async svuota(): Promise<void> {
    try {
      await archivio.svuota();
    } catch {
      // niente da svuotare
    }
  },
};

/**
 * Lettura con copia di riserva: online si legge e si salva la copia; senza rete (nessuna
 * risposta dal server) si restituisce l'ultima copia salvata, se c'è.
 */
export async function conCopia<T>(
  chiave: string,
  schema: z.ZodType<T>,
  leggi: () => Promise<T>,
): Promise<T> {
  try {
    const dati = await leggi();
    await riferimenti.scrivi(chiave, dati);
    return dati;
  } catch (e) {
    if (!(e instanceof ErroreApi && e.stato === 0)) throw e;
    const copia = await riferimenti.leggi(chiave, schema);
    if (!copia) throw e;
    return copia.dati;
  }
}
