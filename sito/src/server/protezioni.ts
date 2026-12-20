import { isIP } from 'node:net';

/** Contatore in memoria a finestra mobile. */
export class Limite {
  readonly #usi = new Map<string, number[]>();
  readonly #massimo: number;
  readonly #finestraMs: number;

  constructor(massimo: number, finestraMs: number) {
    this.#massimo = massimo;
    this.#finestraMs = finestraMs;
  }

  /** Quante chiavi sono in memoria. */
  get chiavi(): number {
    return this.#usi.size;
  }

  /** Secondi da aspettare; 0 se si può procedere. */
  attesa(chiave: string, ora: number): number {
    this.#pulisci(ora);
    const usi = this.#usi.get(chiave) ?? [];
    if (usi.length < this.#massimo) return 0;
    return Math.max(1, Math.ceil((usi[0]! + this.#finestraMs - ora) / 1000));
  }

  /** La chiave è un dato personale: si cancella allo scadere, anche se non arrivano altri invii. */
  segna(chiave: string, ora: number): void {
    this.#usi.set(chiave, [...(this.#usi.get(chiave) ?? []), ora]);
    setTimeout(() => this.#pulisci(ora + this.#finestraMs), this.#finestraMs).unref();
  }

  /** Annulla un uso segnato: un invio fallito non consuma i tentativi. */
  annulla(chiave: string, ora: number): void {
    const usi = this.#usi.get(chiave);
    const posto = usi?.indexOf(ora) ?? -1;
    if (!usi || posto < 0) return;
    usi.splice(posto, 1);
    if (usi.length === 0) this.#usi.delete(chiave);
  }

  #pulisci(ora: number): void {
    for (const [chiave, usi] of this.#usi) {
      const validi = usi.filter((t) => t + this.#finestraMs > ora);
      if (validi.length > 0) this.#usi.set(chiave, validi);
      else this.#usi.delete(chiave);
    }
  }
}

/**
 * L'invio deve partire dal sito. Con un elenco di origini vale solo quello;
 * altrimenti l'host di `Origin` deve coincidere con quello richiesto.
 */
export function origineValida(intestazioni: Headers, urlRichiesta: string, consentite: string[]): boolean {
  const origine = intestazioni.get('origin');
  if (!origine) return intestazioni.get('sec-fetch-site') === 'same-origin';
  if (consentite.length > 0) return consentite.includes(origine.toLowerCase());
  try {
    const host = intestazioni.get('host') ?? new URL(urlRichiesta).host;
    return new URL(origine).host === host.toLowerCase();
  } catch {
    return false;
  }
}

function indirizzoPrivato(ip: string): boolean {
  return /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip) || /^(?:::1$|f[cd]|fe[89ab])/i.test(ip);
}

function normalizza(ip: string): string {
  const senzaPrefisso = ip.trim().replace(/^::ffff:(?=\d+\.)/i, '');
  return isIP(senzaPrefisso) ? senzaPrefisso.toLowerCase() : '';
}

/** Primi quattro gruppi di un IPv6: chi ha una rete /64 conta come uno solo. */
function blocco(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const [inizio = '', fine] = ip.split('::');
  const a = inizio ? inizio.split(':') : [];
  const b = fine ? fine.split(':') : [];
  const gruppi = fine === undefined ? a : [...a, ...Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return `${gruppi.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/**
 * Chiave di rete per il limite, oppure `null` se non si può sapere chi scrive.
 * `proxyFidati`: quanti proxy nostri aggiungono una voce a X-Forwarded-For. Si conta da destra,
 * perché le voci a sinistra le può inventare chi scrive. Se non è indicato e la connessione arriva
 * da una rete interna, dietro c'è un proxy: un limite comune bloccherebbe tutti.
 */
export function chiaveDiRete(connessione: string, inoltrati: string | null, proxyFidati: number | null): string | null {
  const diretto = normalizza(connessione);
  if (proxyFidati === null) return diretto && !indirizzoPrivato(diretto) ? blocco(diretto) : null;
  if (proxyFidati === 0) return diretto ? blocco(diretto) : null;
  const voci = (inoltrati ?? '').split(',').map(normalizza);
  const cliente = voci[voci.length - proxyFidati];
  return cliente ? blocco(cliente) : null;
}
