/**
 * F-062: testo dell'editor della matrice ⇄ configurazione. Livelli "valore etichetta" e soglie
 * "da etichetta colore", una per riga; nessun valore predefinito.
 */
import { COLORI_SOGLIA, schemaMatriceRischio, type MatriceRischio } from '@haccp/shared';

export interface BozzaAsse {
  etichetta: string;
  livelli: string;
}
export interface BozzaMatrice {
  nome: string;
  operazione: 'prodotto' | 'somma';
  assi: BozzaAsse[];
  soglie: string;
}

const slug = (s: string, i: number) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, '')
    .replace(/_+$/, '')
    .slice(0, 24) || `asse_${String(i + 1)}`;

export const bozzaVuotaMatrice = (): BozzaMatrice => ({
  nome: '',
  operazione: 'prodotto',
  assi: [
    { etichetta: '', livelli: '' },
    { etichetta: '', livelli: '' },
  ],
  soglie: '',
});

export function bozzaDaMatrice(m: MatriceRischio): BozzaMatrice {
  return {
    nome: m.nome,
    operazione: m.operazione,
    assi: m.assi.map((a) => ({
      etichetta: a.etichetta,
      livelli: a.livelli.map((l) => `${String(l.valore)} ${l.etichetta}`).join('\n'),
    })),
    soglie: m.soglie.map((s) => `${String(s.da)} ${s.etichetta} ${s.colore}`).join('\n'),
  };
}

const righe = (t: string) =>
  t
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);

/** Configurazione validata dallo schema dell'api, o gli errori da mostrare. */
export function matriceDaBozza(
  b: BozzaMatrice,
): { ok: true; matrice: MatriceRischio } | { ok: false; errori: string[] } {
  const errori: string[] = [];
  const assi = b.assi
    .filter((a) => a.etichetta.trim() !== '' || a.livelli.trim() !== '')
    .map((a, i) => ({
      chiave: slug(a.etichetta, i),
      etichetta: a.etichetta.trim(),
      livelli: righe(a.livelli).map((r) => {
        const m = /^(\d+)\s+(.+)$/.exec(r);
        if (!m) errori.push(`Livello non valido: «${r}»`);
        return { valore: Number(m?.[1] ?? -1), etichetta: (m?.[2] ?? '').trim() };
      }),
    }));
  const colori = COLORI_SOGLIA.join('|');
  const soglie = righe(b.soglie).map((r) => {
    const m = new RegExp(`^(\\d+)\\s+(.+?)\\s+(${colori})$`).exec(r);
    if (!m) errori.push(`Soglia non valida: «${r}»`);
    return {
      da: Number(m?.[1] ?? -1),
      etichetta: (m?.[2] ?? '').trim(),
      colore: (m?.[3] ?? 'verde') as (typeof COLORI_SOGLIA)[number],
    };
  });
  if (errori.length > 0) return { ok: false, errori };
  const esito = schemaMatriceRischio.safeParse({
    nome: b.nome.trim(),
    assi,
    operazione: b.operazione,
    soglie,
  });
  if (esito.success) return { ok: true, matrice: esito.data };
  return { ok: false, errori: [...new Set(esito.error.issues.map((i) => i.message))] };
}
