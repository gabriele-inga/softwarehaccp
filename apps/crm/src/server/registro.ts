/**
 * F-343: scrittura nel registro del CRM dal servizio (docs/12-crm.md §3.4, S-56, S-57, S-60).
 * Va chiamata nella stessa transazione dell'azione: se la riga non si scrive, l'azione fallisce.
 * Nei dettagli mai password, codici, token, collegamenti, né il testo digitato come email.
 */
import { crm } from '@haccp/db';
import type { FastifyRequest } from 'fastify';
import type postgres from 'postgres';
import type { Sql } from './contesto.js';

export interface VoceServizio {
  azione: string;
  esito?: crm.EsitoRegistroCrm;
  /** Vuoto ⇒ riga di sistema (per esempio un accesso fallito con un'email che non esiste). */
  operatoreId?: string | null;
  aziendaId?: string | null;
  dettagli?: Record<string, postgres.JSONValue>;
}

/**
 * Riga legata a una richiesta: indirizzo, browser e identificativo della richiesta. Se la lettura
 * l'ha rifatta la pagina da sola lo aggiunge qui, così nessuna rotta può dimenticarlo (F-358).
 */
export function registra(sql: Sql, req: FastifyRequest, voce: VoceServizio): Promise<number> {
  const ua = req.headers['user-agent'];
  return crm.scriviRegistroCrm(sql, {
    attore: voce.operatoreId ? 'operatore' : 'sistema',
    azione: voce.azione,
    esito: voce.esito ?? 'ok',
    operatoreId: voce.operatoreId ?? null,
    aziendaId: voce.aziendaId ?? null,
    dettagli: { ...voce.dettagli, ...(req.automatica ? { automatica: true } : {}) },
    ip: req.ip.slice(0, 64),
    userAgent: typeof ua === 'string' ? ua : null,
    requestId: req.id.slice(0, 64),
  });
}

/**
 * Letture ripetute (S-56): la stessa lettura — stessa sessione, stessa rotta, stessi parametri —
 * entro 5 minuti non aggiunge un'altra riga. Vale solo per le letture. Quelle automatiche si
 * contano a parte: la loro riga non deve coprire un'apertura voluta dall'operatore (F-358).
 */
export class LettureRecenti {
  private readonly viste = new Map<string, number>();
  private static readonly FINESTRA_MS = 5 * 60_000;

  /**
   * Scrive la riga con `scrivi`, se questa lettura non è già registrata da poco. Conta come
   * registrata solo dopo che `scrivi` è riuscita: se fallisce, l'errore passa a chi chiama e la
   * prossima lettura uguale riprova (L-17). I dati si restituiscono solo dopo questa chiamata.
   */
  async registra(
    lettura: {
      sessioneId: string;
      rotta: string;
      parametri?: unknown;
      adesso: Date;
      /** `req.automatica`: va passata da ogni rotta di `LETTURE_AUTOMATICHE`. */
      automatica?: boolean;
    },
    scrivi: () => Promise<unknown>,
  ): Promise<void> {
    const ora = lettura.adesso.getTime();
    const chi = lettura.automatica ? 'pagina' : 'operatore';
    const chiave = `${lettura.sessioneId}\n${chi}\n${lettura.rotta}\n${JSON.stringify(lettura.parametri ?? null)}`;
    const ultima = this.viste.get(chiave);
    if (ultima !== undefined && ora - ultima < LettureRecenti.FINESTRA_MS) return;
    await scrivi();
    if (this.viste.size > 5_000) {
      for (const [k, t] of this.viste) {
        if (ora - t >= LettureRecenti.FINESTRA_MS) this.viste.delete(k);
      }
    }
    this.viste.set(chiave, ora);
  }
}
