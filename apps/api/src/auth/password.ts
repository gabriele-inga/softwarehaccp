import { hash, verify } from '@node-rs/argon2';

/**
 * Hash argon2id con i parametri predefiniti di @node-rs/argon2 (m=19 MiB, t=2, p=1), pari al
 * minimo raccomandato da OWASP. L'hash PHC contiene i parametri: si possono alzare in futuro
 * senza invalidare le password esistenti.
 */
export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

/** Confronto a tempo costante; un hash malformato conta come password errata. */
export async function verificaPassword(dati: { hash: string; password: string }): Promise<boolean> {
  try {
    return await verify(dati.hash, dati.password);
  } catch {
    return false;
  }
}
