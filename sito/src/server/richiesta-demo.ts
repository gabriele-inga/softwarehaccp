import { CAMPO_TRAPPOLA, TEMPO_MINIMO_MS, controllaCampi, testo } from './campi.ts';
import {
  leggiConfigurazioneEmail, leggiContatto, leggiMassimoConferme, leggiOrigini, leggiProxyFidati,
  type ConfigurazioneEmail, type LeggiVariabile,
} from './configurazione.ts';
import { emailDiConferma, emailPerNoi, type MessaggioEmail, type ServizioEmail } from './email.ts';
import { Limite, chiaveDiRete, origineValida } from './protezioni.ts';
import { errore, riuscita, type Codice } from './risposte.ts';

const ORA_MS = 60 * 60 * 1000;
/** Chiave unica del tetto alle conferme: si conta quante ne partono, non a chi. */
const TUTTE = 'tutte';
const DIMENSIONE_MASSIMA = 20 * 1024;

export interface Dipendenze {
  leggi: LeggiVariabile;
  creaServizio: (configurazione: ConfigurazioneEmail) => ServizioEmail;
  /** Riceve solo codici di esito, mai dati personali. */
  registra?: (evento: string) => void;
  adesso?: () => number;
  attesaRichiestaMs?: number;
  attesaConfermaMs?: number;
}

class TroppoGrande extends Error {}

async function leggiCorpo(richiesta: Request): Promise<string> {
  if (Number(richiesta.headers.get('content-length')) > DIMENSIONE_MASSIMA) throw new TroppoGrande();
  if (!richiesta.body) return '';
  const pezzi: Uint8Array[] = [];
  let totale = 0;
  const lettore = richiesta.body.getReader();
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    totale += value.byteLength;
    if (totale > DIMENSIONE_MASSIMA) {
      await lettore.cancel();
      throw new TroppoGrande();
    }
    pezzi.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(pezzi));
}

async function inviaEntro(servizio: ServizioEmail, messaggio: MessaggioEmail, ms: number): Promise<{ rifiutati: number }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const scaduto = new Promise<never>((_, rifiuta) => {
    timer = setTimeout(() => rifiuta(Object.assign(new Error('tempo scaduto'), { code: 'TEMPO_SCADUTO' })), ms);
  });
  try {
    return await Promise.race([servizio.invia(messaggio), scaduto]);
  } finally {
    clearTimeout(timer);
  }
}

/** Solo il codice: il testo degli errori SMTP può contenere indirizzi email. */
function codiceErrore(e: unknown): string {
  const { code, responseCode } = (e ?? {}) as { code?: unknown; responseCode?: unknown };
  const parti = [code, responseCode].filter((p) => /^[A-Z0-9_]{1,40}$/.test(String(p ?? '')));
  return parti.join('/') || 'SCONOSCIUTO';
}

/** Gestore del modulo: usa solo Request e Response, senza dipendere da Astro o dall'hosting. */
export function creaGestoreDemo(d: Dipendenze) {
  const adesso = d.adesso ?? Date.now;
  const registra = d.registra ?? ((evento) => console.info(`[demo] ${evento}`));
  const perRete = new Limite(5, ORA_MS);
  const perEmail = new Limite(3, ORA_MS);
  let conferme: Limite | undefined;

  return async function gestisci(richiesta: Request, connessione: string): Promise<Response> {
    const tipo = (richiesta.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    const comeJson =
      tipo === 'application/json' || (richiesta.headers.get('accept') ?? '').includes('application/json');
    const contatto = leggiContatto(d.leggi);
    const rifiuta = (codice: Codice, opzioni?: Parameters<typeof errore>[3], dettaglio = '') => {
      registra(dettaglio ? `${codice} ${dettaglio}` : codice);
      return errore(comeJson, codice, contatto, opzioni);
    };

    try {
      if (richiesta.method !== 'POST') return rifiuta('metodo_non_ammesso', { intestazioni: { Allow: 'POST' } });
      if (!origineValida(richiesta.headers, richiesta.url, leggiOrigini(d.leggi))) return rifiuta('origine_non_valida');
      if (tipo !== 'application/json' && tipo !== 'application/x-www-form-urlencoded') {
        return rifiuta('formato_non_ammesso');
      }

      let dati: Record<string, unknown>;
      try {
        const corpo = await leggiCorpo(richiesta);
        const letto: unknown = tipo === 'application/json' ? JSON.parse(corpo) : Object.fromEntries(new URLSearchParams(corpo));
        if (typeof letto !== 'object' || letto === null || Array.isArray(letto)) return rifiuta('richiesta_non_valida');
        dati = letto as Record<string, unknown>;
      } catch (e) {
        return rifiuta(e instanceof TroppoGrande ? 'richiesta_troppo_grande' : 'richiesta_non_valida');
      }

      const trappola = dati[CAMPO_TRAPPOLA];
      if (trappola !== undefined && trappola !== null && trappola !== '') return rifiuta('non_accettata');

      const esito = controllaCampi(dati);
      if ('errori' in esito) {
        return rifiuta('dati_non_validi', { errori: esito.errori }, Object.keys(esito.errori).join(','));
      }

      // Dopo i campi: chi invia subito un modulo incompleto deve vedere che cosa correggere.
      const tempo = testo(dati.tempo);
      if (tempo && !(Number(tempo) >= TEMPO_MINIMO_MS)) return rifiuta('troppo_veloce');

      const letta = leggiConfigurazioneEmail(d.leggi);
      if ('daSistemare' in letta) return rifiuta('servizio_non_configurato', {}, letta.daSistemare.join(','));
      const { configurazione } = letta;

      const ora = adesso();
      const rete = chiaveDiRete(connessione, richiesta.headers.get('x-forwarded-for'), leggiProxyFidati(d.leggi));
      const email = esito.richiesta.email.toLowerCase();
      if (rete === null) registra('limite_di_rete_non_attivo PROXY_FIDATI');
      const attesa = Math.max(rete === null ? 0 : perRete.attesa(rete, ora), perEmail.attesa(email, ora));
      if (attesa > 0) return rifiuta('troppi_invii', { intestazioni: { 'Retry-After': String(attesa) } });

      // Si segna prima dell'invio, così richieste contemporanee non superano il limite.
      if (rete !== null) perRete.segna(rete, ora);
      perEmail.segna(email, ora);

      let servizio: ServizioEmail;
      try {
        servizio = d.creaServizio(configurazione);
        const { rifiutati } = await inviaEntro(servizio, emailPerNoi(esito.richiesta, configurazione), d.attesaRichiestaMs ?? 15_000);
        if (rifiutati > 0) registra('destinatario_rifiutato');
      } catch (e) {
        if (rete !== null) perRete.annulla(rete, ora);
        perEmail.annulla(email, ora);
        return rifiuta('invio_fallito', {}, codiceErrore(e));
      }

      // Da qui la richiesta è arrivata a noi: la conferma mancata non la annulla.
      // Il tetto totale evita che da molte reti si usi la conferma per disturbare estranei.
      conferme ??= new Limite(leggiMassimoConferme(d.leggi), ORA_MS);
      const oraConferma = adesso();
      let conferma = conferme.attesa(TUTTE, oraConferma) === 0;
      if (conferma) {
        conferme.segna(TUTTE, oraConferma);
        try {
          await inviaEntro(servizio, emailDiConferma(esito.richiesta, configurazione, contatto), d.attesaConfermaMs ?? 10_000);
        } catch (e) {
          conferma = false;
          registra(`conferma_fallita ${codiceErrore(e)}`);
        }
      } else {
        registra('conferma_oltre_il_tetto');
      }
      registra('ricevuta');
      return riuscita(comeJson, conferma);
    } catch {
      return rifiuta('errore_interno');
    }
  };
}
