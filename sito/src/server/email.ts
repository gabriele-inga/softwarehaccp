import { ATTIVITA, type RichiestaDemo } from './campi.ts';
import type { ConfigurazioneEmail } from './configurazione.ts';

export interface MessaggioEmail {
  mittente: string;
  destinatari: string[];
  rispondiA?: string;
  oggetto: string;
  testo: string;
}

/**
 * Tutto ciò che serve a un servizio di invio. `invia` si risolve solo se il messaggio è stato
 * accettato per almeno un destinatario, e dice quanti altri sono stati rifiutati.
 */
export interface ServizioEmail {
  invia(messaggio: MessaggioEmail): Promise<{ rifiutati: number }>;
}

export function emailPerNoi(r: RichiestaDemo, c: ConfigurazioneEmail): MessaggioEmail {
  return {
    mittente: c.mittente,
    destinatari: c.destinatari,
    rispondiA: r.email,
    oggetto: `Richiesta demo veloCCP: ${r.nome}`,
    testo: [
      'Nuova richiesta di demo dal sito.',
      '',
      `Nome: ${r.nome}`,
      `Email: ${r.email}`,
      `Telefono: ${r.telefono || 'non indicato'}`,
      `Tipo di attività: ${ATTIVITA[r.attivita]}`,
      `${r.attivita === 'consulente' ? "Aziende seguite" : "Numero di sedi"}: ${r.sedi}`,
      "Informativa privacy: presa visione confermata",
      '',
      'Messaggio:',
      r.messaggio || 'nessuno',
      '',
      'Rispondi a questa email per scrivere a chi ha fatto la richiesta.',
    ].join('\n'),
  };
}

/** Testo fisso: nessun dato scritto nel modulo, così non si può usare per spedire testi a terzi. */
export function emailDiConferma(r: RichiestaDemo, c: ConfigurazioneEmail, contatto: string): MessaggioEmail {
  return {
    mittente: c.mittente,
    destinatari: [r.email],
    rispondiA: contatto.includes('@') ? contatto : undefined,
    oggetto: 'Abbiamo ricevuto la tua richiesta di demo',
    testo: [
      'Ciao,',
      '',
      'abbiamo ricevuto la tua richiesta di demo di veloCCP. Ti scriviamo a questo indirizzo per metterci d\'accordo.',
      '',
      `Se vuoi aggiungere qualcosa, scrivi a ${contatto}.`,
      'Se non hai fatto tu la richiesta, puoi ignorare questa email.',
      '',
      'veloCCP',
    ].join('\n'),
  };
}
