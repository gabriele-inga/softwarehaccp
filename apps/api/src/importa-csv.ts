/**
 * Import CSV delle anagrafiche (F-279): il passo comune a tutte le tabelle. Senza `conferma`
 * restituisce solo l'anteprima; con `conferma` applica tutto o niente (una riga errata blocca il
 * file). Le voci già presenti si aggiornano solo con `sovrascrivi`, altrimenti si saltano. Un
 * import non cancella mai nulla. Chi chiama verifica i permessi e scrive l'audit in `crea` e
 * `aggiorna`, dentro la stessa transazione `withTenant`.
 */
import { LIMITI_IMPORT_CSV, type EsitoImportCsv, type RigaAnalizzata } from '@haccp/shared';

/**
 * Byte massimi del corpo dell'import (parametro tecnico, come F-314): i caratteri ammessi per 4
 * byte, così scatta il limite sui caratteri, con errore leggibile, e non il 413 del server.
 */
export const LIMITE_CORPO_IMPORT = LIMITI_IMPORT_CSV.caratteri * 4 + 1024;

export async function applicaImportCsv<T, E>(
  analisi: { errori: string[]; righe: RigaAnalizzata<T>[] },
  richiesta: { conferma: boolean; sovrascrivi: boolean },
  azioni: {
    trova: (dati: T) => E | undefined;
    crea: (dati: T) => Promise<void>;
    /** `presenti`: i campi che il file contiene; gli altri restano com'erano. */
    aggiorna: (esistente: E, dati: T, presenti: readonly string[]) => Promise<void>;
  },
): Promise<EsitoImportCsv> {
  const righe = analisi.righe.map(({ riga, nome, stato, errori }) => ({
    riga,
    nome,
    stato,
    errori,
  }));
  const esito = { righe, errori: analisi.errori, create: 0, aggiornate: 0, saltate: 0 };
  const bloccato = analisi.errori.length > 0 || righe.some((r) => r.errori.length > 0);
  if (!richiesta.conferma || bloccato) return { ...esito, applicato: false };
  for (const r of analisi.righe) {
    if (r.dati === null) continue;
    const esistente = azioni.trova(r.dati);
    if (esistente === undefined) {
      await azioni.crea(r.dati);
      esito.create++;
    } else if (richiesta.sovrascrivi) {
      await azioni.aggiorna(esistente, r.dati, r.presenti);
      esito.aggiornate++;
    } else esito.saltate++;
  }
  return { ...esito, applicato: true };
}
