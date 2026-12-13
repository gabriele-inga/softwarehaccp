/**
 * F-105: la consulente (Anna Rossi) importa dal catalogo di partenza i riferimenti di base del
 * piano (Reg. 178/2002, 852/2004, 2073/2005, 1169/2011 e D.Lgs. 27/2021); le altre voci restano
 * da scegliere nella pagina "Riferimenti normativi".
 */
import type { ContestoDemo } from './base.js';

const DEMO = ['ue-178-2002', 'ue-852-2004', 'ue-2073-2005', 'ue-1169-2011', 'it-dlgs-27-2021'];

export async function seminaRiferimenti(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie } = ctx;
  await api.chiama(
    'POST',
    `${t}/riferimenti/catalogo-piattaforma/importa`,
    { codici: DEMO },
    cookie.get('rossi@esempio.it') ?? '',
  );
}
