/**
 * F-346: lavoro periodico del servizio (docs/12-crm.md §3.4). All'avvio e poi ogni ora: calcolo
 * dei riepiloghi e pulizia di accessi e collegamenti finiti; una volta al giorno la verifica del
 * registro con la sua ancora. I timer li avvia solo `main.ts`: `creaApp` costruisce l'oggetto senza
 * farlo partire, così le prove non hanno lavoro nascosto.
 */
import type postgres from 'postgres';
import { ORA_MS, type Orologio } from '../orologio.js';
import { verificaEAncora } from '../registro/ancore.js';
import { calcolaRiepiloghi, pulisci } from './calcolo.js';

export interface OpzioniPianificatore {
  sql: postgres.Sql;
  orologio: Orologio;
  /** `null` ⇒ nessuna ancora (lo dice `main.ts` nel log). */
  cartellaAncore: string | null;
  /** Riceve ogni errore, con una frase nostra per il log. */
  suErrore: (errore: unknown, frase: string) => void;
  /** Il registro non torna: i titolari vanno avvisati. */
  suAllarme: (cosa: string) => void;
}

const FRASI_ALLARME = {
  catena_rotta: 'la catena del registro è interrotta',
  non_torna: 'il registro non corrisponde all’ultima ancora',
  illeggibile: 'il file delle ancore del registro non si legge',
  scomparsa: 'il file delle ancore del registro è scomparso',
  non_fatta: 'la verifica del registro non è riuscita',
} as const;

/** Poco meno di un giorno: i giri sono ogni ora e non devono slittare di uno alla volta. */
const TRA_DUE_VERIFICHE_MS = 23.5 * ORA_MS;

export class Pianificatore {
  private timer: NodeJS.Timeout | null = null;
  private inCorso: Promise<void> | null = null;
  private fermato = false;
  private ultimaVerifica = Number.NEGATIVE_INFINITY;
  /** Ultimo avviso per una verifica interrotta: si riprova ogni ora, si avvisa una volta al giorno. */
  private ultimoAvvisoInterrotta = Number.NEGATIVE_INFINITY;

  constructor(private readonly o: OpzioniPianificatore) {}

  /** Primo giro subito, poi uno ogni ora. */
  avvia(): void {
    if (this.timer || this.fermato) return;
    this.timer = setInterval(() => void this.esegui(), ORA_MS);
    this.timer.unref();
    void this.esegui();
  }

  /** Un giro adesso. Se ce n'è già uno in corso restituisce quello. Non lancia mai. */
  esegui(): Promise<void> {
    if (this.fermato) return Promise.resolve();
    this.inCorso ??= this.giro().finally(() => {
      this.inCorso = null;
    });
    return this.inCorso;
  }

  /** Nessun altro giro; aspetta quello in corso, che usa la connessione. */
  async ferma(): Promise<void> {
    this.fermato = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.inCorso;
  }

  /** Tre lavori indipendenti: se uno fallisce gli altri si fanno lo stesso. */
  private async giro(): Promise<void> {
    const r = await calcolaRiepiloghi(this.o.sql, 'servizio');
    if (r.esito === 'errore') this.o.suErrore(r.causa, 'calcolo dei riepiloghi non riuscito');
    try {
      await pulisci(this.o.sql);
    } catch (e) {
      this.o.suErrore(e, 'pulizia degli accessi non riuscita');
    }
    await this.verificaRegistro();
  }

  /**
   * Una volta al giorno. I titolari si avvisano per ogni allarme e anche se la verifica si
   * interrompe (S-59): in quel caso si riprova al giro dopo.
   */
  private async verificaRegistro(): Promise<void> {
    const adesso = this.o.orologio();
    if (this.o.cartellaAncore === null) return;
    if (adesso.getTime() - this.ultimaVerifica < TRA_DUE_VERIFICHE_MS) return;
    try {
      const r = await verificaEAncora(this.o.sql, this.o.cartellaAncore, adesso);
      this.ultimaVerifica = adesso.getTime();
      this.ultimoAvvisoInterrotta = Number.NEGATIVE_INFINITY;
      if (r.esito === 'allarme') {
        this.o.suAllarme(FRASI_ALLARME[r.motivo]);
        if (r.rigaNonScritta !== undefined) {
          this.o.suErrore(r.rigaNonScritta, 'allarme del registro non scritto nel registro');
        }
      }
    } catch (e) {
      this.o.suErrore(e, 'verifica del registro non riuscita');
      if (adesso.getTime() - this.ultimoAvvisoInterrotta >= TRA_DUE_VERIFICHE_MS) {
        this.ultimoAvvisoInterrotta = adesso.getTime();
        this.o.suAllarme(FRASI_ALLARME.non_fatta);
      }
    }
  }
}
