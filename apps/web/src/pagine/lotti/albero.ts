/**
 * F-286: dai nodi piatti dell'albero di tracciabilità (ognuno con il suo `padreId`) ai rami
 * annidati che la pagina disegna.
 */
export type Ramo<T> = T & { figli: Ramo<T>[] };

/**
 * Annida le voci sotto il loro padre, partendo dall'origine. Lo stesso lotto può stare sotto più
 * padri (un semilavorato usato in due lotti): compare in ognuno. Una voce il cui padre non è tra
 * le voci si attacca all'origine, così non sparisce; un ciclo si ferma al primo ritorno.
 */
export function annida<T extends { id: string; padreId: string }>(
  voci: readonly T[],
  origineId: string,
): Ramo<T>[] {
  const noti = new Set(voci.map((v) => v.id));
  const perPadre = new Map<string, T[]>();
  for (const v of voci) {
    const padre = v.padreId !== v.id && noti.has(v.padreId) ? v.padreId : origineId;
    perPadre.set(padre, [...(perPadre.get(padre) ?? []), v]);
  }
  const scendi = (padre: string, visti: ReadonlySet<string>): Ramo<T>[] =>
    (perPadre.get(padre) ?? [])
      .filter((v) => !visti.has(v.id))
      .map((v) => ({ ...v, figli: scendi(v.id, new Set([...visti, v.id])) }));
  return scendi(origineId, new Set([origineId]));
}

/** Che cosa si vede: tutte e due le colonne o una sola. */
export const VISTE_ALBERO = ['tutto', 'monte', 'valle'] as const;
export type VistaAlbero = (typeof VISTE_ALBERO)[number];
