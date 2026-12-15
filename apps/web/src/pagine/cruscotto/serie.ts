/** F-262: conti per la card di analisi del cruscotto (schede delle metriche e grafico). */
import { indiceCompletamento, type Andamento } from '@haccp/shared';

export type VoceAndamento = Andamento['serie'][number];
export type Metrica = 'indice' | 'ncAperte' | 'ncChiuse' | 'fuoriLimite';
export const METRICHE: readonly Metrica[] = ['indice', 'ncAperte', 'ncChiuse', 'fuoriLimite'];

/**
 * Valore della metrica sull'intero intervallo mostrato. L'indice si ricalcola sui totali (controlli
 * nella finestra sul totale dei previsti, come F-073), non è la media delle percentuali; `null`
 * se non c'erano controlli previsti. Le altre metriche sono conteggi e si sommano.
 */
export function totaleMetrica(serie: readonly VoceAndamento[], metrica: Metrica): number | null {
  if (metrica === 'indice') {
    return indiceCompletamento(
      serie.reduce((n, v) => n + v.attesi, 0),
      serie.reduce((n, v) => n + v.inFinestra, 0),
    );
  }
  return serie.reduce((n, v) => n + v[metrica], 0);
}

/**
 * Cima della scala verticale: 100 per l'indice; per i conteggi un numero pari e «tondo» non
 * sotto il massimo, così la tacca di metà è intera (2, 4, 6, 8, 10, 20, 40…).
 */
export function massimoScala(metrica: Metrica, valori: readonly (number | null)[]): number {
  if (metrica === 'indice') return 100;
  const massimo = Math.max(0, ...valori.map((v) => v ?? 0));
  for (const tondo of [2, 4, 6, 8, 10, 20, 40, 60, 80, 100]) if (massimo <= tondo) return tondo;
  const potenza = 10 ** Math.floor(Math.log10(massimo));
  const cima = Math.ceil(massimo / potenza) * potenza;
  return cima % 2 === 0 ? cima : cima + potenza;
}

/** Posizioni delle etichette dell'asse orizzontale: al massimo `quante`, prima e ultima comprese. */
export function indiciEtichette(n: number, quante = 5): number[] {
  if (n <= 0) return [];
  if (n <= quante) return Array.from({ length: n }, (_, i) => i);
  return [
    ...new Set(Array.from({ length: quante }, (_, i) => Math.round((i * (n - 1)) / (quante - 1)))),
  ];
}

const arrotonda = (x: number) => Math.round(x * 100) / 100;

/**
 * Tracciati SVG del mini-andamento in un riquadro `larghezza`×`altezza`: la linea unisce i valori
 * presenti (gli intervalli senza valore non scendono a zero: si saltano) e l'area la chiude sulla
 * base. Senza valori resta una linea piatta sulla base.
 */
export function tracciatoMini(
  valori: readonly (number | null)[],
  massimo: number,
  larghezza: number,
  altezza: number,
): { linea: string; area: string } {
  const margine = 1.5;
  const base = altezza - margine;
  const punti = valori.flatMap((v, i) =>
    v === null
      ? []
      : [
          {
            x: arrotonda(valori.length > 1 ? (i * larghezza) / (valori.length - 1) : larghezza / 2),
            y: arrotonda(
              base - (Math.min(Math.max(v, 0), massimo) / Math.max(massimo, 1)) * (base - margine),
            ),
          },
        ],
  );
  const primo = punti[0];
  const ultimo = punti.at(-1);
  if (!primo || !ultimo) {
    return { linea: `M0 ${String(base)}H${String(larghezza)}`, area: '' };
  }
  if (punti.length === 1) {
    const linea = `M0 ${String(primo.y)}H${String(larghezza)}`;
    return {
      linea,
      area: `${linea}V${String(altezza)}H0Z`,
    };
  }
  const linea = punti.map((p, i) => `${i === 0 ? 'M' : 'L'}${String(p.x)} ${String(p.y)}`).join('');
  return {
    linea,
    area: `${linea}L${String(ultimo.x)} ${String(altezza)}L${String(primo.x)} ${String(altezza)}Z`,
  };
}
