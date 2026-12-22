/**
 * Errori delle chiamate all'API e loro traduzione uniforme per l'interfaccia (docs/06):
 * 401 ⇒ ritorno all'accesso, gli altri ⇒ un messaggio in italiano (chiavi in `i18n/it.ts`).
 */
import type { it } from '../i18n/it.js';

/** Errore di una chiamata: `stato` 0 = rete assente o server irraggiungibile. */
export class ErroreApi extends Error {
  constructor(
    readonly stato: number,
    readonly codice: string,
    messaggio: string,
    readonly dettagli?: unknown,
  ) {
    super(messaggio);
    this.name = 'ErroreApi';
  }
}

export type ChiaveErrore = keyof (typeof it)['errori'];

export interface EsitoErrore {
  /** `accesso`: sessione assente o scaduta, si torna alla pagina di accesso. */
  azione: 'accesso' | 'messaggio';
  chiave: ChiaveErrore;
  /** Errori per campo delle risposte 400 `VALIDAZIONE`, da mostrare accanto ai campi. */
  campi?: Record<string, string[]>;
  /**
   * F-400 (collaudo B-17): motivo scritto dal server per un 400/422 senza messaggio dedicato, da
   * mostrare al posto del testo generico (nessun campo potrebbe essere evidenziato).
   */
  dettaglio?: string;
}

/**
 * Messaggi del server leggibili dall'utente: si scartano quelli tecnici in inglese (versioni
 * vecchie dell'api o librerie) e quelli generici che non aggiungono niente.
 */
function messaggioUtile(m: string): string | null {
  const testo = m.trim();
  if (!testo || testo.length > 300) return null;
  if (/^(too (small|big)|invalid|unrecognized|expected|required|bad request)\b/i.test(testo))
    return null;
  if (/^(dati non validi|richiesta non valida)\.?$/i.test(testo)) return null;
  return testo;
}

/** Motivi dei campi (senza ripetizioni), nell'ordine in cui arrivano. */
function motiviCampi(campi: Record<string, string[]> | undefined): string | null {
  if (!campi) return null;
  const motivi = [
    ...new Set(
      Object.values(campi).flatMap((m) => m.map(messaggioUtile).filter((x) => x !== null)),
    ),
  ];
  return motivi.length > 0 ? motivi.join('; ') : null;
}

function erroriPerCampo(dettagli: unknown): Record<string, string[]> | undefined {
  if (typeof dettagli !== 'object' || dettagli === null || Array.isArray(dettagli)) return;
  const campi = Object.fromEntries(
    Object.entries(dettagli).filter(
      (voce): voce is [string, string[]] =>
        Array.isArray(voce[1]) && voce[1].every((m) => typeof m === 'string'),
    ),
  );
  return Object.keys(campi).length > 0 ? campi : undefined;
}

/** Traduce qualsiasi errore (anche non dell'API) nell'azione e nel messaggio da mostrare. */
export function mappaErrore(errore: unknown): EsitoErrore {
  if (!(errore instanceof ErroreApi)) return { azione: 'messaggio', chiave: 'generico' };
  const { stato, codice } = errore;
  const messaggio = (chiave: ChiaveErrore): EsitoErrore => ({ azione: 'messaggio', chiave });

  if (stato === 0) return messaggio('rete');
  if (stato === 401) {
    // Al login il 401 è la risposta alle credenziali, non una sessione scaduta.
    if (codice === 'CREDENZIALI_NON_VALIDE') return messaggio('credenziali');
    // F-236: la sfida della seconda fase non è la sessione: si resta sulla pagina di accesso.
    if (codice === 'SFIDA_NON_VALIDA') return messaggio('sfidaNonValida');
    // F-022: sul tablet, PIN errato o dispositivo non abbinato non sono una sessione scaduta.
    if (codice === 'PIN_NON_VALIDO') return messaggio('pinNonValido');
    if (codice === 'DISPOSITIVO_NON_ABBINATO') return messaggio('dispositivoNonAbbinato');
    return { azione: 'accesso', chiave: 'nonAutenticato' };
  }
  if (stato === 403) {
    if (codice === 'TENANT_SOSPESO') return messaggio('tenantSospeso');
    if (codice === 'CSRF') return messaggio('generico');
    if (codice === 'FUORI_FINESTRA_CORREZIONE') return messaggio('fuoriFinestra');
    if (codice === 'NON_PROPRIA') return messaggio('nonPropria');
    if (codice === 'RIAUTENTICAZIONE_FALLITA') return messaggio('passwordFirma');
    if (codice === 'PASSWORD_ATTUALE_ERRATA') return messaggio('passwordAttuale');
    if (codice === 'DISPOSITIVO_CONDIVISO') return messaggio('dispositivoCondiviso');
    if (codice === 'AUTO_MODIFICA') return messaggio('autoModifica');
    if (codice === 'EMAIL_DIVERSA') return messaggio('emailDiversa');
    return messaggio('permessoNegato');
  }
  if (stato === 404) return messaggio('nonTrovato');
  if (stato === 429 && codice === 'PIN_BLOCCATO') return messaggio('pinBloccato');
  if (stato === 400 && codice === 'COLLEGAMENTO_NON_VALIDO')
    return messaggio('collegamentoNonValido');
  if (stato === 400 && codice === 'CODICE_NON_VALIDO') return messaggio('codiceNonValido');
  if (stato === 400 && codice === 'CODICE_SCADUTO') return messaggio('codiceScaduto');
  // Collaudo M-11: regole con un messaggio che dice cosa correggere invece di quello generico.
  if (stato === 400 && codice === 'TIPO_NON_AMMESSO') return messaggio('tipoFileNonAmmesso');
  if (stato === 400 && codice === 'FILE_TROPPO_GRANDE') return messaggio('fileTroppoGrande');
  // Tablet condiviso: codice di abbinamento errato, già usato o scaduto (422, non il 400 del
  // codice via email).
  if (stato === 422 && codice === 'CODICE_NON_VALIDO') return messaggio('codiceAbbinamento');
  if (stato === 422 && codice === 'SCADENZA_NON_VALIDA') return messaggio('fineAccessoVicina');
  if (stato === 422 && codice === 'LIMITE_PIANO') return messaggio('limitePiano');
  if (stato === 422 && codice === 'LIMITI_NON_VALIDI') return messaggio('limitiNonValidi');
  if (stato === 422 && codice === 'CATEGORIA_NON_VALIDA') return messaggio('categoriaNonValida');
  if (stato === 422 && codice === 'ULTIMO_ADMIN') return messaggio('ultimoAdmin');
  if (stato === 422 && (codice === 'INVITO_SCADUTO' || codice === 'INVITO_USATO'))
    return messaggio('invitoNonValido');
  if (stato === 422 && codice === 'VERIFICA_NON_EFFICACE') return messaggio('verificaNonEfficace');
  if (stato === 422 && codice === 'FIRMA_OBBLIGATORIA') return messaggio('firmaObbligatoria');
  if (stato === 422 && codice === 'TRANSIZIONE_NON_VALIDA')
    return messaggio('transizioneNonValida');
  if (stato === 422 && codice === 'PUNTO_NON_CONFIGURATO') return messaggio('puntoNonConfigurato');
  if (stato === 422 && codice === 'ORARIO_NEL_FUTURO') return messaggio('orarioNelFuturo');
  if (stato === 422 && codice === 'AZIONE_CORRETTIVA_OBBLIGATORIA')
    return messaggio('azioneObbligatoria');
  if (stato === 422 && codice === 'MOTIVO_RITARDO_OBBLIGATORIO') return messaggio('motivoRitardo');
  if (stato === 422 && codice === 'FILE_INFETTO') return messaggio('fileInfetto');
  if (stato === 400 || stato === 422) {
    const campi = erroriPerCampo(errore.dettagli);
    // F-400: il motivo vero (dei campi o della regola), non solo «controlla i campi» o
    // «operazione non consentita».
    const dettaglio =
      motiviCampi(campi) ??
      (codice === 'VALIDAZIONE' || codice === 'SCONOSCIUTO'
        ? null
        : messaggioUtile(errore.message));
    return {
      ...messaggio(stato === 422 ? 'regola' : 'validazione'),
      ...(campi ? { campi } : {}),
      ...(dettaglio ? { dettaglio } : {}),
    };
  }
  if (stato === 409) {
    if (codice === 'GIA_CORRETTA') return messaggio('giaCorretta');
    if (codice === 'GIA_MEMBRO') return messaggio('giaMembro');
    return messaggio(codice === 'EMAIL_GIA_REGISTRATA' ? 'emailGiaRegistrata' : 'conflitto');
  }
  if (stato === 429) return messaggio('troppeRichieste');
  if (stato >= 500) return messaggio('server');
  return messaggio('generico');
}

/** Errori transitori per cui ha senso riprovare (rete assente, errori del server). */
export function ritentabile(errore: unknown): boolean {
  return errore instanceof ErroreApi && (errore.stato === 0 || errore.stato >= 500);
}
