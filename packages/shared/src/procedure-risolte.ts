/**
 * Risoluzione del contenuto salvato di una procedura (F-231) con i nomi dei collegamenti, in un
 * solo posto per api, worker (pacchetto dell'ispezione, F-252) e vista dell'ispettore (F-253):
 * issue #186. File a parte per non creare un ciclo tra `procedure.ts` e `piano-haccp.ts`.
 */
import { SEZIONI_PIANO_PARTENZA } from './piano-haccp.js';
import {
  TIPOLOGIE_ATTIVITA,
  type ContenutoProcedura,
  type ContenutoProceduraGrezzo,
  type TipologiaAttivita,
} from './procedure.js';

/** Nomi dei collegamenti, letti dal database da chi risolve (`collegamentiProcedura` di @haccp/db). */
export interface CollegamentiProcedura {
  /** Titoli delle sezioni dei piani in vigore; le chiavi mancanti prendono il titolo standard. */
  titoliPiano: ReadonlyMap<string, string>;
  modelli: ReadonlyMap<string, { nome: string }>;
  punti: ReadonlyMap<string, { nome: string; sedeId: string }>;
}

/**
 * Collegamenti risolti con i nomi: quelli non più visibili si omettono; i punti di controllo di
 * una procedura di sede solo se della sua sede (`sedeId` nullo = aziendale, tutti).
 */
export function risolviContenutoProcedura(
  c: ContenutoProceduraGrezzo,
  sedeId: string | null,
  k: CollegamentiProcedura,
): ContenutoProcedura {
  const standard = new Map(SEZIONI_PIANO_PARTENZA.map((x) => [x.chiave, x.titolo]));
  return {
    titolo: c.titolo,
    tipologie: c.tipologie.filter((x): x is TipologiaAttivita =>
      (TIPOLOGIE_ATTIVITA as readonly string[]).includes(x),
    ),
    sezioni: c.sezioni,
    sezioniPiano: c.sezioniPiano.map((chiave) => ({
      chiave,
      titolo: k.titoliPiano.get(chiave) ?? standard.get(chiave) ?? chiave,
    })),
    modelliRegistro: c.modelliRegistro.flatMap((id) => {
      const m = k.modelli.get(id);
      return m ? [{ id, nome: m.nome }] : [];
    }),
    puntiControllo: c.puntiControllo.flatMap((id) => {
      const p = k.punti.get(id);
      return p && (sedeId === null || p.sedeId === sedeId)
        ? [{ id, nome: p.nome, sedeId: p.sedeId }]
        : [];
    }),
  };
}
