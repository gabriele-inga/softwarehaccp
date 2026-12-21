/**
 * F-343: riga di comando dei `crm:*` (docs/12-crm.md §6.10). Un solo punto d'ingresso
 * (`eseguiComando`) usato dagli script di `apps/crm/scripts/` e dalle prove.
 * - Si collega come `crm_ops` (`CRM_OPS_DATABASE_URL`) e controlla di esserlo davvero.
 * - Chiede di digitare una conferma prima di ogni comando che cambia qualcosa.
 * - Non accetta e non stampa password: un argomento che sembra un segreto è rifiutato (S-62).
 * - Il collegamento va solo sull'uscita del comando, una volta; mai nei log.
 */
import { crm } from '@haccp/db';
import { Avvisi, postinoSmtp, type Postino, type TipoAvviso } from '../avvisi.js';
import { Limitatore } from '../limiti.js';
import {
  azzeraPassword,
  azzeraSecondoFattore,
  chiudiSessioniDaComando,
  creaOperatore,
  disattivaOperatore,
  ErroreComando,
  registraComandoFallito,
  MASSIMO_OPERATORI_PREDEFINITO,
  sblocca,
  ultimiAccessi,
  utenteDelProcesso,
  verificaRegistro,
  type ContestoComando,
  type EsitoCollegamento,
  type EsitoVerificaRegistro,
} from './operazioni.js';

export const PAROLA_DI_CONFERMA = 'CONFERMA';

/** Variabili del file d'ambiente dei comandi. Niente segreti del servizio: non servono. */
export const VARIABILI_COMANDI = [
  'CRM_OPS_DATABASE_URL',
  'CRM_URL_PUBBLICO',
  'CRM_AVVISI_EMAIL',
  'CRM_MAX_OPERATORI',
  'CRM_ANCORE_DIR',
] as const;

export interface IoComando {
  /** Scrive una riga sull'uscita del comando (lo schermo di chi lo lancia). */
  scrivi(riga: string): void;
  /** Legge una riga digitata (la conferma). */
  leggiRiga(domanda: string): Promise<string>;
}

export interface OpzioniComando {
  env?: Record<string, string | undefined>;
  io: IoComando;
  /** Solo per le prove. */
  postino?: Postino | null;
  adesso?: () => Date;
}

interface DefinizioneComando {
  /** Argomenti con valore ammessi (`--nome valore`). */
  valori: readonly string[];
  /** Argomenti senza valore ammessi (`--tutte`). */
  interruttori?: readonly string[];
  obbligatori?: readonly string[];
  /** Cambia qualcosa: chiede la conferma. */
  conferma: boolean;
  descrizione: string;
}

export const COMANDI = {
  'operatore-crea': {
    valori: ['nome', 'email'],
    obbligatori: ['nome', 'email'],
    conferma: true,
    descrizione: 'Crea un operatore e stampa il collegamento di attivazione',
  },
  'operatore-disattiva': {
    valori: ['email'],
    obbligatori: ['email'],
    conferma: true,
    descrizione: 'Disattiva un operatore e chiude le sue sessioni',
  },
  'password-azzera': {
    valori: ['email'],
    obbligatori: ['email'],
    conferma: true,
    descrizione: 'Toglie la password e stampa il collegamento per sceglierne una nuova',
  },
  'secondo-fattore-azzera': {
    valori: ['email'],
    obbligatori: ['email'],
    conferma: true,
    descrizione: 'Toglie il secondo fattore e stampa il collegamento per collegarne uno nuovo',
  },
  'sessioni-chiudi': {
    valori: ['email'],
    interruttori: ['tutte'],
    conferma: true,
    descrizione: 'Chiude le sessioni aperte di un operatore (--email) o di tutti (--tutte)',
  },
  sblocca: {
    valori: [],
    conferma: true,
    descrizione: 'Toglie i blocchi per troppi errori di accesso',
  },
  accessi: {
    valori: ['limite'],
    conferma: false,
    descrizione: 'Ultimi accessi riusciti e falliti, dal registro',
  },
  'registro-verifica': {
    valori: [],
    conferma: false,
    descrizione: 'Ricalcola la catena del registro e la confronta con l’ultima ancora',
  },
} as const satisfies Record<string, DefinizioneComando>;
export type NomeComando = keyof typeof COMANDI;

const SEMBRA_UN_SEGRETO = /pass|pwd|segret|secret|token|codice|chiave|key|totp|otp/i;

/** Legge `--nome valore`. Rifiuta argomenti non previsti e tutto ciò che sembra un segreto. */
export function leggiArgomenti(
  definizione: DefinizioneComando,
  argv: readonly string[],
): Record<string, string> {
  const letti: Record<string, string> = {};
  const interruttori: readonly string[] = definizione.interruttori ?? [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--') continue;
    if (!arg.startsWith('--')) throw new ErroreComando('Argomento non previsto');
    const nome = arg.slice(2);
    if (SEMBRA_UN_SEGRETO.test(nome)) {
      throw new ErroreComando(
        'I comandi non accettano password, codici o altri segreti sulla riga di comando',
      );
    }
    if (interruttori.includes(nome)) {
      letti[nome] = 'si';
    } else if (definizione.valori.includes(nome)) {
      const valore = argv[++i];
      if (valore === undefined || valore.startsWith('--')) {
        throw new ErroreComando(`Manca il valore di --${nome}`);
      }
      letti[nome] = valore;
    } else {
      throw new ErroreComando(`Argomento non previsto: --${nome.replace(/[^a-z-]/gi, '')}`);
    }
  }
  for (const nome of definizione.obbligatori ?? []) {
    if (!letti[nome]) throw new ErroreComando(`Manca --${nome}`);
  }
  return letti;
}

function stampaCollegamento(io: IoComando, e: EsitoCollegamento): void {
  io.scrivi(`Operatore: ${e.nome}`);
  io.scrivi('Collegamento (vale 24 ore e una volta sola; non resta scritto da nessuna parte):');
  io.scrivi(e.collegamento);
}

/** Una frase per ogni caso: solo «torna» è un confronto riuscito. */
function descriviConfronto(confronto: EsitoVerificaRegistro['confronto']): string {
  switch (confronto?.stato) {
    case 'torna':
      return `Confronto con l’ancora: corrisponde alla riga ${String(confronto.ancora.progressivo)}, salvata il ${ora(new Date(confronto.ancora.il))}.`;
    case 'non_torna':
      return `NON CORRISPONDE ALL’ANCORA: la riga ${String(confronto.ancora.progressivo)}, salvata il ${ora(new Date(confronto.ancora.il))}, manca o è diversa.`;
    case 'assente':
      return 'Confronto con l’ancora NON FATTO: nessuna ancora salvata finora, la prima la scrive il servizio.';
    case 'scomparsa':
      return 'Confronto con l’ancora NON FATTO: il file delle ancore è scomparso.';
    case 'illeggibile':
      return 'Confronto con l’ancora NON FATTO: il file delle ancore non si legge o è rovinato.';
    case undefined:
      return 'Confronto con l’ancora NON FATTO: manca CRM_ANCORE_DIR.';
  }
}

/**
 * 0: catena e ancora tornano, o installazione nuova senza ancore. 3: una delle due non torna.
 * 4: confronto non fatto. Uno script non deve leggere «non controllato» come «a posto».
 */
function codiceVerifica(e: EsitoVerificaRegistro): 0 | 3 | 4 {
  const stato = e.confronto?.stato;
  if (!e.integra || stato === 'non_torna') return 3;
  return stato === 'torna' || stato === 'assente' ? 0 : 4;
}

const ora = (d: Date): string =>
  d.toLocaleString('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'medium' });

/** Esegue un comando. Restituisce il codice d'uscita (0 = fatto). */
export async function eseguiComando(
  nome: NomeComando,
  argv: readonly string[],
  o: OpzioniComando,
): Promise<number> {
  const { io } = o;
  const env = o.env ?? process.env;
  const definizione: DefinizioneComando = COMANDI[nome];
  let sql: ReturnType<typeof crm.creaConnessioneCrm> | null = null;
  /** Pieno solo dopo aver verificato di essere collegati come `crm_ops`. */
  let contesto: ContestoComando | null = null;
  try {
    const arg = leggiArgomenti(definizione, argv);
    const urlDb = env.CRM_OPS_DATABASE_URL?.trim();
    if (!urlDb) throw new ErroreComando('Manca CRM_OPS_DATABASE_URL');
    const origine = new URL(env.CRM_URL_PUBBLICO?.trim() || 'http://crm.localhost:3200').origin;
    const massimo = Number(env.CRM_MAX_OPERATORI?.trim() || MASSIMO_OPERATORI_PREDEFINITO);
    if (!Number.isInteger(massimo) || massimo < 1 || massimo > 20) {
      throw new ErroreComando('CRM_MAX_OPERATORI non valido');
    }

    if (definizione.conferma) {
      const risposta = await io.leggiRiga(
        `${definizione.descrizione}. Scrivi ${PAROLA_DI_CONFERMA} per procedere: `,
      );
      if (risposta.trim() !== PAROLA_DI_CONFERMA) {
        io.scrivi('Annullato: nessuna modifica.');
        return 2;
      }
    }

    sql = crm.creaConnessioneCrm(urlDb, { max: 1 });
    await crm.verificaRuoloCrm(sql, crm.RUOLI_CRM.ops);
    const c: ContestoComando = {
      sql,
      origine,
      // `SUDO_USER` si può impostare a mano: è solo un'indicazione. Nella stessa riga di registro
      // c'è anche l'utente vero del processo (L-9).
      lanciatoDa: env.SUDO_USER?.trim() || (utenteDelProcesso().processoUtente ?? 'sconosciuto'),
      ...(o.adesso ? { adesso: o.adesso } : {}),
    };
    contesto = c;
    const destinatari = (env.CRM_AVVISI_EMAIL ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter((e) => e !== '');
    const smtp = env.SMTP_URL?.trim();
    const orologio = o.adesso ?? (() => new Date());
    const avvisi = new Avvisi({
      sql,
      attore: 'comando',
      postino:
        o.postino !== undefined
          ? o.postino
          : smtp && /^smtps?:\/\//.test(smtp)
            ? postinoSmtp(smtp, env.EMAIL_MITTENTE?.trim() || 'CRM <noreply@localhost>')
            : null,
      destinatari,
      orologio,
      limitatore: new Limitatore(orologio),
      ...(o.postino !== undefined ? { attese: [0, 0] } : {}),
    });
    const avvisa = (tipo: TipoAvviso, cosa: string, chi?: string) => {
      avvisi.invia(tipo, { cosa, ...(chi ? { nome: chi } : {}) });
    };

    switch (nome) {
      case 'operatore-crea': {
        const e = await creaOperatore(c, {
          nome: arg.nome ?? '',
          email: arg.email ?? '',
          massimoOperatori: massimo,
        });
        stampaCollegamento(io, e);
        avvisa('comando', 'creato un operatore', e.nome);
        break;
      }
      case 'operatore-disattiva': {
        const e = await disattivaOperatore(c, arg.email ?? '');
        io.scrivi(
          `Operatore disattivato: ${e.nome}. Sessioni chiuse: ${String(e.sessioniChiuse)}.`,
        );
        avvisa('comando', 'disattivato un operatore', e.nome);
        break;
      }
      case 'password-azzera': {
        const e = await azzeraPassword(c, arg.email ?? '');
        stampaCollegamento(io, e);
        avvisa('comando', 'azzerata la password', e.nome);
        break;
      }
      case 'secondo-fattore-azzera': {
        const e = await azzeraSecondoFattore(c, arg.email ?? '');
        stampaCollegamento(io, e);
        avvisa('comando', 'azzerato il secondo fattore', e.nome);
        break;
      }
      case 'sessioni-chiudi': {
        if (Boolean(arg.email) === Boolean(arg.tutte)) {
          throw new ErroreComando('Indica --email oppure --tutte');
        }
        const e = await chiudiSessioniDaComando(c, arg.email ?? null);
        io.scrivi(`Sessioni chiuse: ${String(e.chiuse)}.`);
        avvisa('comando', 'chiuse le sessioni', e.nome ?? undefined);
        break;
      }
      case 'sblocca': {
        const e = await sblocca(c);
        io.scrivi(`Blocchi tolti: ${String(e.tolti)}.`);
        avvisa('comando', 'tolti i blocchi di accesso');
        break;
      }
      case 'accessi': {
        const righe = await ultimiAccessi(c, Number(arg.limite ?? '100'));
        for (const r of righe) {
          io.scrivi(
            [ora(r.il), r.azione, r.esito, r.operatore ?? '—', r.indirizzo ?? '—'].join('  '),
          );
        }
        if (righe.length === 0) io.scrivi('Nessun accesso nel registro.');
        break;
      }
      case 'registro-verifica': {
        const e = await verificaRegistro(c, env.CRM_ANCORE_DIR?.trim() || null);
        io.scrivi(
          e.integra
            ? `Catena integra: ${String(e.righe)} righe.`
            : `CATENA ROTTA alla riga ${String(e.primoAnelloRotto)} (${String(e.motivo)}).`,
        );
        io.scrivi(descriviConfronto(e.confronto));
        await avvisi.finiti();
        return codiceVerifica(e);
      }
    }
    await avvisi.finiti();
    return 0;
  } catch (e) {
    // Se nemmeno questa riga si può scrivere, il comando fallisce comunque allo stesso modo.
    if (contesto) await registraComandoFallito(contesto, nome).catch(() => undefined);
    // Mai l'errore grezzo: potrebbe contenere l'indirizzo del database.
    io.scrivi(
      e instanceof ErroreComando ? `Errore: ${e.message}` : 'Errore: comando non riuscito.',
    );
    return 1;
  } finally {
    await sql?.end({ timeout: 5 }).catch(() => undefined);
  }
}
