import { emailValida } from './campi.ts';

export type LeggiVariabile = (nome: string) => string | undefined;

export interface ConfigurazioneSmtp {
  host: string;
  porta: number;
  sicurezza: 'tls' | 'starttls' | 'nessuna';
  utente: string;
  password: string;
}

export interface ConfigurazioneEmail {
  smtp: ConfigurazioneSmtp;
  mittente: string;
  destinatari: string[];
}

export const CONTATTO_MANCANTE = '[DA DEFINIRE: email]';

const elenco = (valore: string) => valore.split(',').map((v) => v.trim()).filter(Boolean);

/** Restituisce la configurazione o i nomi (mai i valori) delle variabili mancanti o sbagliate. */
export function leggiConfigurazioneEmail(
  leggi: LeggiVariabile,
): { configurazione: ConfigurazioneEmail } | { daSistemare: string[] } {
  const v = (nome: string) => leggi(nome)?.trim() ?? '';
  const daSistemare: string[] = [];

  const host = v('SMTP_HOST');
  if (!host || host.startsWith('[')) daSistemare.push('SMTP_HOST');

  const sicurezza = v('SMTP_SICUREZZA') || 'starttls';
  if (sicurezza !== 'tls' && sicurezza !== 'starttls' && sicurezza !== 'nessuna') {
    daSistemare.push('SMTP_SICUREZZA');
  }

  const porta = Number(v('SMTP_PORTA') || (sicurezza === 'tls' ? 465 : 587));
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) daSistemare.push('SMTP_PORTA');

  const utente = v('SMTP_UTENTE');
  const password = leggi('SMTP_PASSWORD') ?? '';
  if (utente && !password) daSistemare.push('SMTP_PASSWORD');
  if (!utente && password) daSistemare.push('SMTP_UTENTE');

  const mittente = v('EMAIL_MITTENTE');
  if (!emailValida(mittente)) daSistemare.push('EMAIL_MITTENTE');

  const destinatari = elenco(v('EMAIL_DESTINATARIO'));
  if (destinatari.length === 0 || !destinatari.every(emailValida)) daSistemare.push('EMAIL_DESTINATARIO');

  if (daSistemare.length > 0) return { daSistemare };
  return {
    configurazione: {
      smtp: { host, porta, sicurezza: sicurezza as ConfigurazioneSmtp['sicurezza'], utente, password },
      mittente,
      destinatari,
    },
  };
}

export function leggiContatto(leggi: LeggiVariabile): string {
  const contatto = leggi('EMAIL_CONTATTO')?.trim() ?? '';
  return emailValida(contatto) ? contatto : CONTATTO_MANCANTE;
}

export function leggiOrigini(leggi: LeggiVariabile): string[] {
  return elenco(leggi('ORIGINI_CONSENTITE') ?? '').map((o) => o.replace(/\/+$/, '').toLowerCase());
}

/** Email di conferma all'ora, in tutto. Un valore assente o non valido vale come quello predefinito. */
export function leggiMassimoConferme(leggi: LeggiVariabile): number {
  const valore = leggi('CONFERME_ORA')?.trim() ?? '';
  return /^[1-9]\d{0,4}$/.test(valore) ? Number(valore) : 30;
}

/** Numero di proxy davanti al sito; `null` se non è stato indicato o non è valido. */
export function leggiProxyFidati(leggi: LeggiVariabile): number | null {
  const valore = leggi('PROXY_FIDATI')?.trim() ?? '';
  return /^\d$/.test(valore) ? Number(valore) : null;
}
