/**
 * F-106: durata di conservazione della tracciabilità decisa dall'Amministratore Marco Bianchi;
 * le altre categorie restano vuote (senza limite). Nessun dato viene cancellato.
 */
import type { ContestoDemo } from './base.js';

export async function seminaConservazione(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie } = ctx;
  const marco = cookie.get('marco@esempio.it') ?? '';
  await api.chiama(
    'PUT',
    `${t}/conservazione`,
    // ESEMPIO – da definire dall'azienda con il consulente HACCP: 5 anni (Guidance UE 2010,
    // caso generale; non è un obbligo, vedi docs/ricerche/F-106-conservazione-dati.md).
    { regole: [{ categoria: 'tracciabilita', mesi: 60 }] },
    marco,
  );
}
