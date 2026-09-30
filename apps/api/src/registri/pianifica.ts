/** F-029: riallinea subito i controlli attesi di un punto appena creato o modificato. */
import { allineaAttesi, type RigaPunto, type Tx } from '@haccp/db';
import { finestreDelPunto } from '@haccp/shared';

export function pianificaPunto(tx: Tx, punto: RigaPunto, adesso = new Date()) {
  return allineaAttesi(tx, punto, finestreDelPunto(punto, adesso), adesso);
}
