/**
 * Dati demo dei moduli della corsia B (Percorso 6, vedi CLAUDE.md "Lavoro in parallelo").
 * Ogni modulo ha il suo file `demo/dati/<modulo>.ts` con `export async function semina…(ctx)`
 * e si aggiunge qui sotto, in ordine di dipendenza. Questo file lo modifica solo la corsia B.
 */
import type { ContestoDemo } from './base.js';
import { seminaContaminazione } from './contaminazione.js';
import { seminaCrm } from './crm.js';
import { seminaEtichette } from './etichette.js';
import { seminaEtichetteInterne } from './etichette-interne.js';
import { seminaGiacenze } from './giacenze.js';
import { seminaIgiene } from './igiene.js';
import { seminaSchedeMaterie } from './materie-prime.js';
import { seminaMenuAllergeni } from './menu-allergeni.js';
import { seminaProdottiPulizia } from './prodotti-pulizia.js';
import { seminaRicette } from './ricette.js';
import { seminaRegionale } from './regionale.js';
import { seminaRifiuti } from './rifiuti.js';
import { seminaSchedaProdotto } from './scheda-prodotto.js';

export async function seminaCorsiaB(ctx: ContestoDemo): Promise<void> {
  await seminaRicette(ctx);
  await seminaSchedeMaterie(ctx);
  await seminaEtichette(ctx);
  await seminaMenuAllergeni(ctx);
  await seminaContaminazione(ctx);
  await seminaSchedaProdotto(ctx);
  await seminaEtichetteInterne(ctx);
  await seminaGiacenze(ctx);
  // F-224: contenitori dei rifiuti e registro degli svuotamenti.
  await seminaRifiuti(ctx);
  await seminaRegionale(ctx);
  // F-220: disponibilità alla manipolazione del personale.
  await seminaIgiene(ctx);
  // F-225: prodotti di pulizia con dosaggi, collegati al piano pulizie.
  await seminaProdottiPulizia(ctx);
  // CRM interno (docs/12-crm.md): aziende di esempio con una storia nota, per ultime perché non
  // toccano la «Trattoria da Esempio». Solo sul database avviato dalla demo, perché sospendono i
  // trigger dell'audit: con `pnpm db:seed:demo` (database configurato da fuori) si saltano.
  if (ctx.databaseDellaDemo) await seminaCrm(ctx);
}
