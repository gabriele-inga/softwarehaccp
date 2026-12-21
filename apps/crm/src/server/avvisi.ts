/**
 * F-343: email di avviso a tutti i titolari (docs/12-crm.md §6.8, S-22, S-69). Solo testo: chi,
 * quando (ora di Roma), che cosa, e da dove se l'indirizzo non è locale. Nessun collegamento,
 * segreto, indirizzo del CRM o dato dei clienti.
 * L'invio parte dopo la risposta, con tre tentativi; l'esito va nel registro. Se l'email non
 * parte l'azione riesce comunque. Il CRM spedisce da sé: non usa la coda del programma.
 */
import { crm } from '@haccp/db';
import { BlockList, isIP } from 'node:net';
import nodemailer from 'nodemailer';
import { setTimeout as attendi } from 'node:timers/promises';
import type postgres from 'postgres';
import { TETTO_AVVISI_BLOCCO, type Limitatore } from './limiti.js';
import type { Orologio } from './orologio.js';

export interface Messaggio {
  a: string[];
  oggetto: string;
  testo: string;
}
/** Spedisce un messaggio, o lancia. */
export type Postino = (m: Messaggio) => Promise<void>;

/** Postino SMTP (`SMTP_URL`). */
export function postinoSmtp(smtpUrl: string, mittente: string): Postino {
  const trasporto = nodemailer.createTransport(smtpUrl);
  return async (m) => {
    await trasporto.sendMail({ from: mittente, to: m.a, subject: m.oggetto, text: m.testo });
  };
}

export const TIPI_AVVISO = {
  accesso: 'Nuovo accesso al CRM',
  blocco: 'Accesso al CRM bloccato per troppi tentativi',
  recupero: 'Usato un codice di recupero del CRM',
  password: 'Password del CRM cambiata',
  secondo_fattore: 'Secondo fattore del CRM cambiato',
  codici: 'Codici di recupero del CRM rigenerati',
  attivazione: 'Account del CRM attivato',
  registro: 'Il registro del CRM non torna',
  comando: 'Comando di gestione del CRM eseguito sul server',
} as const;
export type TipoAvviso = keyof typeof TIPI_AVVISO;

export interface DatiAvviso {
  /** Nome dell'operatore (mai l'email). */
  nome?: string | undefined;
  /**
   * Indirizzo della connessione visto dal servizio (`req.ip`, con `trustProxy: false`): mai preso
   * da un'intestazione. Finisce nel messaggio solo se non è locale.
   */
  indirizzo?: string | undefined;
  /** Per i comandi: quale comando. Per il registro: che cosa non torna. */
  cosa?: string | undefined;
  /** Sessione nata con l'accesso: serve alla pagina per dire che l'avviso non è partito. */
  sessioneId?: string | undefined;
}

const ora = (d: Date): string =>
  d.toLocaleString('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short' });

const LOCALI = new BlockList();
LOCALI.addSubnet('127.0.0.0', 8, 'ipv4');
LOCALI.addAddress('::1', 'ipv6');

/**
 * Indirizzo da scrivere nell'avviso, o `null` se non dice niente: locale (con il tunnel SSH lo è
 * sempre) o non valido. Un IPv4 dentro un IPv6 (`::ffff:…`) si tratta e si scrive come IPv4.
 */
export function daDove(indirizzo: string | undefined): string | null {
  if (!indirizzo) return null;
  const ip = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(indirizzo)?.[1] ?? indirizzo;
  const versione = isIP(ip);
  if (versione === 0) return null;
  return LOCALI.check(ip, versione === 4 ? 'ipv4' : 'ipv6') ? null : ip;
}

export function componi(tipo: TipoAvviso, dati: DatiAvviso, quando: Date, a: string[]): Messaggio {
  const righe = [`${TIPI_AVVISO[tipo]}.`, '', `Quando: ${ora(quando)} (ora di Roma)`];
  if (dati.nome) righe.push(`Chi: ${dati.nome}`);
  const provenienza = daDove(dati.indirizzo);
  if (provenienza) righe.push(`Da dove: ${provenienza}`);
  if (dati.cosa) righe.push(`Che cosa: ${dati.cosa}`);
  righe.push('', 'Se non sei stato tu, avvisa subito l’altro titolare.');
  return { a, oggetto: TIPI_AVVISO[tipo], testo: righe.join('\n') };
}

export interface OpzioniAvvisi {
  sql: postgres.Sql;
  /** Chi scrive l'esito nel registro: `sistema` dal servizio, `comando` dai comandi. */
  attore: 'sistema' | 'comando';
  postino: Postino | null;
  destinatari: string[];
  orologio: Orologio;
  limitatore: Limitatore;
  /** Attese tra i tentativi, in millisecondi (nelle prove: zero). */
  attese?: number[];
  suErrore?: (e: unknown) => void;
}

export class Avvisi {
  private readonly inCorso = new Set<Promise<void>>();

  constructor(private readonly o: OpzioniAvvisi) {}

  /** Mette in partenza l'avviso e torna subito. */
  invia(tipo: TipoAvviso, dati: DatiAvviso = {}): void {
    // Avvisi di blocco: tetto orario complessivo, qualunque sia l'account (C-10).
    if (
      tipo === 'blocco' &&
      this.o.limitatore.consuma('avvisi:blocco', TETTO_AVVISI_BLOCCO) !== null
    ) {
      return;
    }
    const lavoro = this.spedisci(tipo, dati).catch((e: unknown) => this.o.suErrore?.(e));
    this.inCorso.add(lavoro);
    void lavoro.finally(() => this.inCorso.delete(lavoro));
  }

  /** Aspetta gli invii in corso (prove, chiusura del servizio, fine di un comando). */
  async finiti(): Promise<void> {
    while (this.inCorso.size > 0) await Promise.all([...this.inCorso]);
  }

  private async spedisci(tipo: TipoAvviso, dati: DatiAvviso): Promise<void> {
    const messaggio = componi(tipo, dati, this.o.orologio(), this.o.destinatari);
    const attese = this.o.attese ?? [1_000, 5_000];
    let inviato = false;
    let tentativi = 0;
    if (this.o.postino && this.o.destinatari.length > 0) {
      for (; tentativi < attese.length + 1 && !inviato; tentativi++) {
        if (tentativi > 0) await attendi(attese[tentativi - 1] ?? 0);
        try {
          await this.o.postino(messaggio);
          inviato = true;
        } catch (e) {
          this.o.suErrore?.(e);
        }
      }
    }
    await crm.scriviRegistroCrm(this.o.sql, {
      attore: this.o.attore,
      azione: inviato ? 'avviso.inviato' : 'avviso.fallito',
      esito: inviato ? 'ok' : 'errore',
      dettagli: {
        tipo,
        destinatari: this.o.destinatari.length,
        tentativi,
        ...(dati.sessioneId ? { sessione: dati.sessioneId } : {}),
      },
    });
  }
}
