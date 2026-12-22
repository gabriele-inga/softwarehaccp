/**
 * F-343: limiti per indirizzo o per sessione, in memoria (docs/12-crm.md §6.6, S-20). Una sola
 * istanza del servizio: bastano. Il blocco per account invece sta nel database
 * (`accesso/blocco.ts`).
 */
import type { Orologio } from './orologio.js';

export interface Limite {
  massimo: number;
  finestraSecondi: number;
}

/** Contatori a finestra fissa per chiave, con pulizia delle finestre scadute. */
export class Limitatore {
  private readonly finestre = new Map<string, { conteggio: number; scadeIl: number }>();

  constructor(private readonly orologio: Orologio) {}

  /** Conta un evento; se il limite è superato restituisce i secondi da attendere. */
  consuma(chiave: string, limite: Limite): number | null {
    const ora = this.orologio().getTime();
    let f = this.finestre.get(chiave);
    if (!f || f.scadeIl <= ora) {
      if (this.finestre.size > 10_000) this.pulisci(ora);
      f = { conteggio: 0, scadeIl: ora + limite.finestraSecondi * 1000 };
      this.finestre.set(chiave, f);
    }
    f.conteggio++;
    return f.conteggio > limite.massimo ? Math.max(1, Math.ceil((f.scadeIl - ora) / 1000)) : null;
  }

  private pulisci(ora: number): void {
    for (const [k, f] of this.finestre) if (f.scadeIl <= ora) this.finestre.delete(k);
  }
}

const QUINDICI_MINUTI = 15 * 60;
const UN_ORA = 60 * 60;

/** Rotte di attivazione, per indirizzo. */
export const LIMITE_ATTIVAZIONE: Limite = { massimo: 10, finestraSecondi: UN_ORA };
/** Avvisi di blocco in tutto, qualunque sia l'account (C-10). */
export const TETTO_AVVISI_BLOCCO: Limite = { massimo: 5, finestraSecondi: UN_ORA };

/** Per sessione: segnale delle novità e riletture automatiche, contati a parte (F-358). */
export const LIMITE_NOVITA: Limite = { massimo: 60, finestraSecondi: 60 };
export const LIMITE_LETTURE_AUTOMATICHE: Limite = { massimo: 60, finestraSecondi: 60 };

/** I due passi dell'accesso, per indirizzo: la soglia viene dalla configurazione. */
export const limiteAccesso = (massimo: number): Limite => ({
  massimo,
  finestraSecondi: QUINDICI_MINUTI,
});
