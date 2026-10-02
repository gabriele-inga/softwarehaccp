import { describe, expect, it } from 'vitest';
import { bozzaDaMatrice, bozzaVuotaMatrice, matriceDaBozza } from './matrice.js';

describe('editor della matrice (F-062)', () => {
  it('righe "valore etichetta" e "da etichetta colore", andata e ritorno', () => {
    const b = {
      ...bozzaVuotaMatrice(),
      nome: 'Prova',
      assi: [
        { etichetta: 'Probabilità', livelli: '1 Bassa\n2 Media\n3 Alta' },
        { etichetta: 'Gravità', livelli: '1 Lieve\n3 Grave' },
      ],
      soglie: '0 Basso verde\n6 Alto rosso',
    };
    const r = matriceDaBozza(b);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.matrice.assi.map((a) => a.chiave)).toEqual(['probabilita', 'gravita']);
    expect(r.matrice.soglie[1]).toEqual({ da: 6, etichetta: 'Alto', colore: 'rosso' });
    expect(matriceDaBozza(bozzaDaMatrice(r.matrice))).toEqual(r);
  });

  it('righe non valide e matrice incompleta', () => {
    const r = matriceDaBozza({
      ...bozzaVuotaMatrice(),
      nome: 'x',
      assi: [{ etichetta: 'A', livelli: 'uno' }],
      soglie: '1 Alto blu',
    });
    expect(r).toEqual({
      ok: false,
      errori: ['Livello non valido: «uno»', 'Soglia non valida: «1 Alto blu»'],
    });
    expect(matriceDaBozza(bozzaVuotaMatrice()).ok).toBe(false);
  });
});
