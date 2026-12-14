/**
 * F-223: campi `lotto` dei modelli di registro (scongelamento, mantenimento, trasporto…):
 * collegano la registrazione a un lotto ricevuto (F-139) o a una preparazione (F-142) della
 * stessa sede. Il client invia id e origine; codice e nome si prendono dall'anagrafica e restano
 * come fotografia, come per il fornitore (F-038).
 */
import { elencoLotti, elencoPreparazioni, leggiPreparazione, type Tx } from '@haccp/db';
import type { CampoModello, LottoCompilazione, ValoreLotto } from '@haccp/shared';
import { ErroreApi } from '../errori.js';

/** Parametro tecnico (non HACCP): preparazioni più recenti proposte nel form. */
export const PREPARAZIONI_PROPOSTE = 100;

/** Lotti in giacenza e preparazioni recenti della sede, da proporre nei campi `lotto`. */
export async function lottiPerCompilazione(tx: Tx, sedeId: string): Promise<LottoCompilazione[]> {
  const lotti = await elencoLotti(tx, sedeId, { giacenza: true });
  const preparazioni = await elencoPreparazioni(tx, sedeId);
  return [
    ...lotti.map((r) => ({
      id: r.lotto.id,
      origine: 'lotto' as const,
      codice: r.lotto.codice,
      nome: r.materia,
    })),
    ...preparazioni.slice(0, PREPARAZIONI_PROPOSTE).map((r) => ({
      id: r.preparazione.id,
      origine: 'preparazione' as const,
      codice: r.preparazione.lottoInterno,
      nome: r.preparazione.nome,
    })),
  ];
}

/** Lotto o preparazione della sede indicata; `null` se non esiste o è di un'altra sede. */
async function daAnagrafica(
  tx: Tx,
  v: Pick<ValoreLotto, 'id' | 'origine'>,
  sedeId: string,
): Promise<ValoreLotto | null> {
  if (v.origine === 'lotto') {
    const [r] = await elencoLotti(tx, sedeId, { id: v.id });
    return r ? { id: r.lotto.id, origine: 'lotto', codice: r.lotto.codice, nome: r.materia } : null;
  }
  const p = await leggiPreparazione(tx, v.id);
  if (p?.sedeId !== sedeId) return null;
  return { id: p.id, origine: 'preparazione', codice: p.lottoInterno, nome: p.nome };
}

/**
 * I campi `lotto` devono indicare un lotto o una preparazione della sede della registrazione
 * (anche esaurito: lo scongelamento può essere registrato dopo); in una correzione lo stesso
 * valore della versione corretta resta com'era. 422 `LOTTO_NON_VALIDO` altrimenti.
 */
export async function lottiDaAnagrafica(
  tx: Tx,
  campi: readonly CampoModello[],
  valori: Record<string, unknown>,
  sedeId: string,
  precedenti: Record<string, unknown> = {},
): Promise<void> {
  for (const c of campi.filter((x) => x.tipo === 'lotto')) {
    const v = valori[c.chiave] as ValoreLotto | null | undefined;
    if (!v) continue;
    const prima = precedenti[c.chiave] as Partial<ValoreLotto> | null | undefined;
    if (prima?.id === v.id && prima.origine === v.origine) {
      valori[c.chiave] = prima;
      continue;
    }
    const letto = await daAnagrafica(tx, v, sedeId);
    if (!letto) {
      throw new ErroreApi(
        422,
        'LOTTO_NON_VALIDO',
        'Lotto o preparazione inesistente o di un’altra sede',
      );
    }
    valori[c.chiave] = letto;
  }
}
