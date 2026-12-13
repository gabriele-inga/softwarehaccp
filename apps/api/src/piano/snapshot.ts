/**
 * F-330: snapshot del contenuto di una versione del piano con le schede dei prodotti finiti
 * (F-322, stessa composizione del capitolo «Descrizione dei prodotti» del manuale, F-324).
 * È ciò che si firma, si congela all'approvazione e si confronta: tutti gli usi devono passare
 * da qui, altrimenti l'impronta della firma non coincide con quella dell'approvazione.
 */
import { fontiProdottiManuale, snapshotVersione, type Tx } from '@haccp/db';
import { prodottiDelManuale, type SnapshotPiano } from '@haccp/shared';

export async function snapshotPiano(tx: Tx, versioneId: string): Promise<SnapshotPiano | null> {
  const s = await snapshotVersione(tx, versioneId);
  if (!s) return null;
  return { ...s, prodotti: prodottiDelManuale(await fontiProdottiManuale(tx)) };
}
