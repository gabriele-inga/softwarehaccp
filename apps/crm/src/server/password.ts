/**
 * F-343: password degli operatori (docs/12-crm.md §6.2, S-05, S-12). argon2id con parametri
 * scritti qui, hash finto con gli stessi parametri per le email che non esistono e un tetto alle
 * verifiche contemporanee: ognuna usa 64 MiB e il servizio ne ha 512 (C-5).
 */
import { randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { passwordCompromessa } from '@haccp/shared';

/** Sopra il minimo OWASP (19 MiB, 2 passaggi). L'hash PHC porta con sé i parametri. */
/** `Algorithm.Argon2id` della libreria: un `const enum`, che qui non si può importare. */
const ARGON2ID = 2;

export const PARAMETRI_ARGON2 = {
  algorithm: ARGON2ID,
  memoryCost: 64 * 1024,
  timeCost: 3,
  parallelism: 1,
} as const;

export const LUNGHEZZA_MINIMA_PASSWORD = 15;
export const LUNGHEZZA_MASSIMA_PASSWORD = 128;

/** Verifiche e hash argon2 in corso nello stesso momento, al massimo. */
export const ARGON2_CONTEMPORANEI = 4;
/** Richieste in attesa oltre le quali si risponde subito «riprova». */
export const ARGON2_CODA_MASSIMA = 32;

export class ErroreOccupato extends Error {
  constructor() {
    super('Troppe verifiche in corso');
    this.name = 'ErroreOccupato';
  }
}

/** Semaforo con coda limitata. */
export class Tetto {
  private inCorso = 0;
  private readonly attesa: (() => void)[] = [];

  constructor(
    private readonly massimo: number,
    private readonly codaMassima: number,
  ) {}

  async esegui<T>(fn: () => Promise<T>): Promise<T> {
    if (this.inCorso >= this.massimo) {
      if (this.attesa.length >= this.codaMassima) throw new ErroreOccupato();
      await new Promise<void>((via) => this.attesa.push(via));
    } else {
      this.inCorso++;
    }
    try {
      return await fn();
    } finally {
      const prossimo = this.attesa.shift();
      // Il posto passa direttamente a chi aspetta: il conteggio non scende.
      if (prossimo) prossimo();
      else this.inCorso--;
    }
  }
}

export interface Password {
  hash(password: string): Promise<string>;
  /** Verifica contro un hash vero. Un hash malformato vale come password sbagliata. */
  verifica(hashSalvato: string, password: string): Promise<boolean>;
  /** Stesso lavoro di `verifica`, contro un hash finto: per le email che non esistono. */
  verificaFinta(password: string): Promise<void>;
}

export function creaPassword(): Password {
  const tetto = new Tetto(ARGON2_CONTEMPORANEI, ARGON2_CODA_MASSIMA);
  let finto: Promise<string> | null = null;
  const hashFinto = () => (finto ??= hash(randomBytes(32).toString('base64url'), PARAMETRI_ARGON2));
  const verificaSicura = async (h: string, password: string) => {
    try {
      return await verify(h, password);
    } catch {
      return false;
    }
  };
  return {
    hash: (password) => tetto.esegui(() => hash(password, PARAMETRI_ARGON2)),
    verifica: (h, password) => tetto.esegui(() => verificaSicura(h, password)),
    verificaFinta: async (password) => {
      const h = await hashFinto();
      await tetto.esegui(() => verificaSicura(h, password));
    },
  };
}

const senzaAccenti = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * La password nuova è accettabile? Da 15 a 128 caratteri, non nell'elenco locale di quelle
 * comuni, senza l'email o il nome dell'operatore dentro. Nessun servizio esterno.
 */
export function passwordAccettabile(
  password: string,
  chi: { email: string; nome: string },
): boolean {
  const lunghezza = [...password].length;
  if (lunghezza < LUNGHEZZA_MINIMA_PASSWORD || lunghezza > LUNGHEZZA_MASSIMA_PASSWORD) return false;
  if (passwordCompromessa(password)) return false;
  const p = senzaAccenti(password);
  const email = senzaAccenti(chi.email);
  const locale = email.split('@')[0] ?? '';
  const pezzi = [email, locale, ...senzaAccenti(chi.nome).split(/\s+/)].filter(
    (x) => x.length >= 4,
  );
  return !pezzi.some((x) => p.includes(x));
}
