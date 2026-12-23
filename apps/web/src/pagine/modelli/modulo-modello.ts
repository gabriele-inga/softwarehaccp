/**
 * F-027: logica pura dell'editor dei modelli di registro: bozza modificabile dei campi, chiave
 * tecnica generata dall'etichetta (stabile per i campi già esistenti) e conversione nei campi
 * validati da `schemaCampi`. Nessun valore HACCP: i limiti si impostano sui punti di controllo.
 */
import { interoTra, schemaCampi, type CampoModello, type TipoCampo } from '@haccp/shared';

export interface BozzaCampo {
  /** Chiave già salvata (campi esistenti): non cambia anche se cambia l'etichetta. */
  chiave: string | null;
  etichetta: string;
  tipo: TipoCampo;
  obbligatorio: boolean;
  unita: string;
  decimali: string;
  /** Una opzione per riga (scelta singola o multipla). */
  opzioni: string;
  /** F-045: per le durate, chiavi dei campi ora di inizio e fine (si conservano dai template). */
  da?: string;
  a?: string;
}

export const bozzaVuota = (): BozzaCampo => ({
  chiave: null,
  etichetta: '',
  tipo: 'si_no',
  obbligatorio: true,
  unita: '',
  decimali: '',
  opzioni: '',
});

export function bozzaDaCampo(c: CampoModello): BozzaCampo {
  return {
    chiave: c.chiave,
    etichetta: c.etichetta,
    tipo: c.tipo,
    obbligatorio: c.obbligatorio,
    unita: c.tipo === 'numero' ? (c.unita ?? '') : '',
    decimali: c.tipo === 'numero' && c.decimali !== undefined ? String(c.decimali) : '',
    opzioni:
      c.tipo === 'scelta_singola' || c.tipo === 'scelta_multipla' ? c.opzioni.join('\n') : '',
    ...(c.tipo === 'durata' ? { da: c.da, a: c.a } : {}),
  };
}

/** Chiave tecnica dall'etichetta: minuscole senza accenti, `_`, inizia con una lettera, unica. */
export function chiaveDaEtichetta(etichetta: string, usate: ReadonlySet<string>): string {
  const base =
    etichetta
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^[^a-z]+/, '')
      .replace(/_+$/, '')
      .slice(0, 36) || 'campo';
  let chiave = base;
  for (let n = 2; usate.has(chiave); n++) chiave = `${base}_${String(n)}`;
  return chiave;
}

/** Campi del modello dalla bozza, già validati con lo schema dell'api; o gli errori. */
export function campiDaBozza(
  bozze: readonly BozzaCampo[],
): { ok: true; campi: CampoModello[] } | { ok: false; errori: string[] } {
  const usate = new Set(bozze.flatMap((b) => (b.chiave ? [b.chiave] : [])));
  const grezzi = bozze.map((b) => {
    const chiave = b.chiave ?? chiaveDaEtichetta(b.etichetta, usate);
    usate.add(chiave);
    const base = { chiave, etichetta: b.etichetta.trim(), obbligatorio: b.obbligatorio };
    if (b.tipo === 'numero') {
      return {
        ...base,
        tipo: b.tipo,
        ...(b.unita.trim() ? { unita: b.unita.trim() } : {}),
        // F-408: decimali da 0 a 3, letti con il lettore unico (il campo ammette solo 0–3).
        ...(interoTra(b.decimali, 0, 3) !== null ? { decimali: interoTra(b.decimali, 0, 3) } : {}),
      };
    }
    if (b.tipo === 'scelta_singola' || b.tipo === 'scelta_multipla') {
      return {
        ...base,
        tipo: b.tipo,
        opzioni: b.opzioni
          .split('\n')
          .map((o) => o.trim())
          .filter(Boolean),
      };
    }
    if (b.tipo === 'durata') return { ...base, tipo: b.tipo, da: b.da ?? '', a: b.a ?? '' };
    return { ...base, tipo: b.tipo };
  });
  const esito = schemaCampi.safeParse(grezzi);
  if (esito.success) return { ok: true, campi: esito.data };
  return {
    ok: false,
    errori: [...new Set(esito.error.issues.map((i) => i.message))],
  };
}
