/** Campi del modulo demo: regole e messaggi. Accordo in lavoro/modulo.md. */

export const ATTIVITA = {
  ristorante: 'Ristorante o pizzeria',
  bar: 'Bar o gelateria',
  panificio: 'Panificio o pasticceria',
  negozio: 'Negozio alimentare o gastronomia',
  produzione: 'Laboratorio o azienda di produzione',
  mensa: 'Mensa o catering',
  consulente: 'Consulente HACCP',
  altro: 'Altro',
} as const;

export type Attivita = keyof typeof ATTIVITA;

export interface RichiestaDemo {
  nome: string;
  email: string;
  telefono: string;
  attivita: Attivita;
  sedi: number;
  messaggio: string;
}

export type Campo = keyof RichiestaDemo | 'privacy';
export type Errori = Partial<Record<Campo, string>>;

export const CAMPO_TRAPPOLA = 'nota_interna';
export const TEMPO_MINIMO_MS = 3000;

const CONTROLLO = /[\p{Cc}\p{Zl}\p{Zp}]/u;
// Esclude spazi, virgole, punti e virgola e parentesi angolari: un solo destinatario per indirizzo.
const EMAIL =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}\p{N}-]{2,63}$/iu;

export function emailValida(valore: string): boolean {
  return valore.length <= 254 && EMAIL.test(valore);
}

/** Testo ripulito dagli spazi esterni; qualsiasi tipo inatteso vale come vuoto. */
export function testo(valore: unknown): string {
  if (typeof valore === 'string') return valore.trim();
  if (typeof valore === 'number' && Number.isFinite(valore)) return String(valore);
  return '';
}

export function controllaCampi(
  dati: Record<string, unknown>,
): { richiesta: RichiestaDemo } | { errori: Errori } {
  const errori: Errori = {};

  const nome = testo(dati.nome);
  if (!nome) errori.nome = 'Scrivi il tuo nome.';
  else if (nome.length < 2) errori.nome = 'Scrivi il nome con almeno 2 caratteri.';
  else if (nome.length > 100) errori.nome = 'Accorcia il nome: al massimo 100 caratteri.';
  else if (CONTROLLO.test(nome)) errori.nome = 'Scrivi il nome su una sola riga.';

  const email = testo(dati.email);
  if (!email) errori.email = 'Scrivi la tua email: ci serve per risponderti.';
  else if (!emailValida(email)) {
    errori.email = "Scrivi un indirizzo email completo, per esempio nome@azienda.it.";
  }

  const telefono = testo(dati.telefono);
  if (telefono) {
    const cifre = telefono.replace(/\D/g, '').length;
    if (telefono.length > 30 || !/^[+\d\s().\/-]+$/.test(telefono) || CONTROLLO.test(telefono) || cifre < 6 || cifre > 15) {
      errori.telefono = 'Controlla il numero: da 6 a 15 cifre. Puoi anche lasciarlo vuoto.';
    }
  }

  const attivita = testo(dati.attivita);
  if (!Object.hasOwn(ATTIVITA, attivita)) errori.attivita = "Scegli il tipo di attività dall'elenco.";

  const sedi = testo(dati.sedi);
  if (!/^\d{1,3}$/.test(sedi) || Number(sedi) < 1) {
    errori.sedi = 'Scrivi quante sedi hai, o quante aziende segui: un numero intero da 1 a 999.';
  }

  // Il browser manda gli a capo come CRLF ma ne conta uno solo nel limite del campo.
  const messaggio = testo(dati.messaggio).replace(/\r\n?/g, '\n');
  if (messaggio.length > 2000) {
    errori.messaggio = `Accorcia il messaggio: al massimo 2000 caratteri, ora sono ${messaggio.length}.`;
  }

  if (dati.privacy !== true && testo(dati.privacy) !== 'si') {
    errori.privacy = "Per inviare la richiesta conferma di aver letto l'informativa sulla privacy.";
  }

  if (Object.keys(errori).length > 0) return { errori };
  return {
    richiesta: { nome, email, telefono, attivita: attivita as Attivita, sedi: Number(sedi), messaggio },
  };
}
