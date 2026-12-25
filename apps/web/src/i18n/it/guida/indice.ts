/** F-276: tutta la guida, nell'ordine in cui si legge. Si importa solo dall'area `guida`. */
import { guidaAccount } from './account.js';
import { guidaGlossario } from './glossario.js';
import { guidaImpostazioni } from './impostazioni.js';
import { guidaOggi } from './oggi.js';
import { guidaPiano } from './piano.js';
import { guidaPrimiPassi } from './primi-passi.js';
import { guidaProdotti } from './prodotti.js';
import { guidaProduzione } from './produzione.js';
import type { AreaGuida } from './tipi.js';
import { guidaVerifiche } from './verifiche.js';

export const GUIDA: readonly AreaGuida[] = [
  guidaPrimiPassi,
  guidaOggi,
  guidaProduzione,
  guidaProdotti,
  guidaPiano,
  guidaVerifiche,
  guidaImpostazioni,
  guidaAccount,
  guidaGlossario,
];
