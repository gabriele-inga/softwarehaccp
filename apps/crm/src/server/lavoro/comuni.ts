/**
 * F-350: parti comuni al lavoro commerciale (docs/12-crm.md §4): forma dei testi in ingresso,
 * transazione delle modifiche, campi cambiati per il registro.
 */
import type postgres from 'postgres';
import { z } from 'zod';
import { limitaAttesa } from '../attesa.js';
import type { Dipendenze } from '../contesto.js';
import { ErroreCrm } from '../errori.js';

export type Tx = postgres.TransactionSql;

/**
 * Caratteri di controllo, caratteri invisibili che cambiano la direzione del testo e mezzi
 * caratteri (`Cs`), che il database cambierebbe in silenzio (L-46).
 */
const NON_AMMESSI_IN_RIGA = /[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
/** In una nota si va a capo; gli altri caratteri di controllo no. */
const NON_AMMESSI_IN_NOTA = /[^\P{Cc}\n\t]|\p{Cs}/u;
/**
 * Almeno un carattere che si vede (L-45): non spazi, segni invisibili o il braille vuoto. Dentro un
 * testo gli invisibili restano ammessi, perché servono alle emoji composte.
 */
const SI_VEDE = /[^\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/u;

/** Testo su una riga sola, senza spazi ai bordi. */
export const riga = (massimo: number) =>
  z
    .string()
    .max(massimo * 2)
    .refine((t) => !NON_AMMESSI_IN_RIGA.test(t))
    .transform((t) => t.trim())
    .pipe(z.string().min(1).max(massimo).regex(SI_VEDE));

export const testoNota = z
  .string()
  .max(10_000)
  .transform((t) => t.replaceAll('\r\n', '\n').trim())
  .pipe(
    z
      .string()
      .min(1)
      .max(5000)
      .regex(SI_VEDE)
      .refine((t) => !NON_AMMESSI_IN_NOTA.test(t)),
  );

/** Scelta dalla pagina quando si apre il modulo: contro il doppio invio. */
export const chiaveInvio = z.uuid();

/** Almeno un campo: quelli che mancano restano com'erano. */
export const almenoUno = (o: Record<string, unknown>): boolean =>
  Object.values(o).some((v) => v !== undefined);

/** La versione letta dalla pagina: obbligatoria per cambiare o togliere una riga di tutti e due. */
export const versione = z.int().min(1).max(2_147_483_647);
export const schemaElimina = z.strictObject({ versione });
/** Come `almenoUno`: la sola versione non è una modifica. */
export const almenoUnoOltreVersione = (o: Record<string, unknown>): boolean =>
  almenoUno({ ...o, versione: undefined });

/**
 * Da chiamare con la riga già bloccata. Nella risposta nessun dato: la pagina rilegge dalla rotta
 * normale, che lascia la sua riga nel registro.
 */
export function controllaVersione(attuale: { versione: number }, vista: number): void {
  if (attuale.versione !== vista) {
    throw new ErroreCrm(
      409,
      'CAMBIATO_NEL_FRATTEMPO',
      'Intanto è stato cambiato: guarda la versione nuova prima di salvare',
    );
  }
}

export const nonTrovato = () => new ErroreCrm(404, 'NON_TROVATO', 'Risorsa non trovata');
export const chiaveUsata = () =>
  new ErroreCrm(409, 'CHIAVE_GIA_USATA', 'Questo invio è già stato usato per un altro contenuto');

/** Transazione di una modifica: attese brevi sui blocchi, riga di registro compresa. */
export function modifica<T>(d: Pick<Dipendenze, 'sql'>, fai: (tx: Tx) => Promise<T>) {
  return d.sql.begin(async (tx) => {
    await limitaAttesa(tx);
    return fai(tx);
  });
}

/** Nomi dei campi presenti in `nuovi` e diversi da `prima`. */
export function campiCambiati<T extends object>(prima: T, nuovi: Partial<T>): (keyof T & string)[] {
  return (Object.keys(nuovi) as (keyof T & string)[]).filter(
    (k) => nuovi[k] !== undefined && nuovi[k] !== prima[k],
  );
}

export const soloCampi = <T extends object>(o: T, campi: readonly (keyof T)[]): Partial<T> =>
  Object.fromEntries(campi.map((k) => [k, o[k]])) as Partial<T>;

/**
 * Riserva il lavoro commerciale di un'azienda: la riga della scheda fa da turno per dati
 * commerciali, etichette e referenti. Se non c'è ancora nasce con i valori di partenza.
 */
export async function riservaAzienda(tx: Tx, aziendaId: string): Promise<void> {
  await tx`insert into crm.azienda_scheda (azienda_id) values (${aziendaId}) on conflict do nothing`;
  await tx`select 1 from crm.azienda_scheda where azienda_id = ${aziendaId} for update`;
}

/** Un incarico nuovo va solo a chi può entrare nel CRM. */
export async function controllaAssegnatario(tx: Tx, operatoreId: string): Promise<void> {
  const r = await tx`
    select 1 from crm.operatore where id = ${operatoreId} and disattivato_il is null
      and password_hash is not null and totp_attivato_il is not null`;
  if (r.length !== 1) {
    throw new ErroreCrm(409, 'ASSEGNATARIO_NON_ATTIVO', 'Questo operatore non è attivo');
  }
}
