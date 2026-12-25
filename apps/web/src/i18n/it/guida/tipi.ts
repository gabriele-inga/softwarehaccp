/**
 * F-276: forma dei contenuti della guida. I testi stanno in `it/guida/<area>.ts`, fuori da `it.ts`:
 * si scaricano solo aprendo la guida (area `guida` in `aree/indice.ts`).
 *
 * `[[namespace:chiave]]` dentro un testo è il nome di una pagina, di un pulsante, di un campo o di
 * uno stato, preso dai testi dell'interfaccia: se il nome cambia lì, cambia anche nella guida. Un
 * test controlla che ogni chiave esista. I testi con un segnaposto lo prendono dopo la barra:
 * `[[oggi:registra|nome=Frigo latticini]]`. Niente nomi di pulsanti o pagine riscritti a mano.
 */
import type { PaginaMenu } from '../../../menu.js';

export interface ProceduraGuida {
  /** Che cosa si ottiene, all'infinito: «Registrare un controllo». */
  titolo: string;
  /** Un'azione per passo, nell'ordine in cui si fa nella pagina. */
  passi: readonly string[];
}

export interface ArticoloGuida {
  /** Unico in tutta la guida, in minuscolo con i trattini: sta nell'indirizzo. */
  id: string;
  titolo: string;
  /** Pagine del menu di cui parla: danno i collegamenti «Apri» e dicono se il ruolo le vede. */
  pagine: readonly PaginaMenu['to'][];
  /** A che cosa serve, in una o due frasi. */
  intro: string;
  procedure: readonly ProceduraGuida[];
  /** Cose utili, limiti, differenze tra ruoli. */
  daSapere: readonly string[];
  /** Altre parole con cui qualcuno potrebbe cercarlo, separate da spazi. */
  parole: string;
}

export interface AreaGuida {
  id:
    | 'primi-passi'
    | 'oggi'
    | 'produzione'
    | 'prodotti'
    | 'piano'
    | 'verifiche'
    | 'impostazioni'
    | 'account'
    | 'glossario';
  titolo: string;
  intro: string;
  articoli: readonly ArticoloGuida[];
}
