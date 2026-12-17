/**
 * F-277: i passi di ogni giro guidato. Ogni passo può aprire una pagina e indicare gli elementi da
 * evidenziare, riconosciuti dall'attributo `data-giro`; titolo e testo stanno in `i18n/it/giro.ts`
 * con lo stesso identificativo. I passi su pagine che il ruolo non vede si tolgono qui, con le
 * stesse regole del menu; un elemento che manca a schermo non ferma il giro (`GiroGuidato.tsx`).
 */
import type { it } from '../i18n/it.js';
import { paginaConsentita, puoLeggere, type ContestoMenu, type PaginaMenu } from '../menu.js';
import type { IdGiro } from './stato.js';

export type Bersaglio =
  | 'intestazione'
  | 'strumenti'
  | 'benvenuto'
  | 'azioni'
  | 'da-fare'
  | 'menu'
  | 'ricerca'
  | 'emergenza'
  | 'notifiche'
  | 'profilo';

export type IdPasso = keyof (typeof it)['giro']['passi'];
type PaginaGiro = PaginaMenu['to'] | '/t/$tenantId';

export interface PassoGiro {
  id: IdPasso;
  /** Pagina da aprire; senza, si resta dove si è. */
  pagina?: PaginaGiro;
  /** Che cosa evidenziare: più elementi vicini fanno un riquadro solo. Vuoto: scheda al centro. */
  bersagli: readonly Bersaglio[];
  /** Solo su computer o solo su telefono, dove le due forme sono diverse. */
  solo?: 'computer' | 'telefono';
  visibile?: (contesto: ContestoMenu) => boolean;
}

const pagina = (id: IdPasso, to: PaginaGiro, ...altri: Bersaglio[]): PassoGiro => ({
  id,
  pagina: to,
  bersagli: ['intestazione', ...altri],
});

const PASSI: Record<IdGiro, readonly PassoGiro[]> = {
  iniziale: [
    { id: 'benvenuto', pagina: '/t/$tenantId', bersagli: [] },
    { id: 'giornata', pagina: '/t/$tenantId', bersagli: ['benvenuto'] },
    { id: 'azioni', pagina: '/t/$tenantId', bersagli: ['azioni'], solo: 'telefono' },
    {
      id: 'daFare',
      pagina: '/t/$tenantId',
      bersagli: ['da-fare'],
      visibile: (c) => paginaConsentita('/t/$tenantId/oggi', c),
    },
    { id: 'menuComputer', bersagli: ['menu'], solo: 'computer' },
    { id: 'menuTelefono', bersagli: ['menu'], solo: 'telefono' },
    pagina('registri', '/t/$tenantId/registri'),
    pagina('nc', '/t/$tenantId/nc'),
    { id: 'ricerca', bersagli: ['ricerca'] },
    { id: 'emergenza', bersagli: ['emergenza'], visibile: (c) => puoLeggere('registri', c) },
    { id: 'notifiche', bersagli: ['notifiche'] },
    { id: 'profilo', bersagli: ['profilo'] },
  ],
  oggi: [
    pagina('controlli', '/t/$tenantId/oggi'),
    pagina('pulizie', '/t/$tenantId/pulizie'),
    pagina('scansiona', '/t/$tenantId/scansiona'),
    pagina('registriCerca', '/t/$tenantId/registri', 'strumenti'),
    pagina('ncNuova', '/t/$tenantId/nc', 'strumenti'),
    pagina('emergenze', '/t/$tenantId/emergenze'),
    pagina('calendario', '/t/$tenantId/calendario'),
  ],
  produzione: [
    pagina('lotti', '/t/$tenantId/lotti', 'strumenti'),
    pagina('ddt', '/t/$tenantId/ddt'),
    pagina('preparazioni', '/t/$tenantId/preparazioni'),
    pagina('lottiProduzione', '/t/$tenantId/lotti-produzione'),
    pagina('spedizioni', '/t/$tenantId/spedizioni'),
    pagina('tracciabilita', '/t/$tenantId/tracciabilita'),
    pagina('richiami', '/t/$tenantId/richiami'),
  ],
  prodotti: [
    pagina('ricette', '/t/$tenantId/impostazioni/ricette'),
    pagina('materiePrime', '/t/$tenantId/impostazioni/materie-prime'),
    pagina('allergeni', '/t/$tenantId/allergeni'),
    pagina('etichetteInterne', '/t/$tenantId/etichette-interne'),
    pagina('giacenze', '/t/$tenantId/giacenze'),
    pagina('foodCost', '/t/$tenantId/food-cost'),
  ],
  piano: [
    pagina('pianoHaccp', '/t/$tenantId/piano'),
    pagina('manuale', '/t/$tenantId/documenti/manuale'),
    pagina('procedure', '/t/$tenantId/procedure'),
    pagina('documenti', '/t/$tenantId/documenti'),
    pagina('moduli', '/t/$tenantId/moduli'),
    pagina('formazione', '/t/$tenantId/formazione'),
    pagina('disponibilita', '/t/$tenantId/personale/disponibilita'),
  ],
  verifiche: [
    pagina('audit', '/t/$tenantId/verifiche'),
    pagina('analisi', '/t/$tenantId/analisi'),
    pagina('attrezzature', '/t/$tenantId/impostazioni/attrezzature'),
    pagina('strumenti', '/t/$tenantId/impostazioni/strumenti'),
    pagina('preparazioneControllo', '/t/$tenantId/preparazione-controllo'),
    pagina('ispezione', '/t/$tenantId/ispezione'),
    pagina('statistiche', '/t/$tenantId/statistiche'),
    pagina('registroAttivita', '/t/$tenantId/audit'),
  ],
  impostazioni: [
    pagina('datiAzienda', '/t/$tenantId/impostazioni/azienda'),
    pagina('sedi', '/t/$tenantId/impostazioni/sedi'),
    pagina('persone', '/t/$tenantId/impostazioni/persone'),
    pagina('punti', '/t/$tenantId/impostazioni/punti-controllo'),
    pagina('modelli', '/t/$tenantId/impostazioni/modelli'),
    pagina('pianoPulizie', '/t/$tenantId/impostazioni/piano-pulizie'),
    pagina('fornitori', '/t/$tenantId/impostazioni/fornitori'),
    pagina('regoleNotifica', '/t/$tenantId/impostazioni/notifiche'),
  ],
};

const FINE: PassoGiro = { id: 'fine', bersagli: [] };

/** I passi di un giro per chi guarda: solo le pagine che può aprire, più la scheda finale. */
export function passiDi(giro: IdGiro, contesto: ContestoMenu, computer: boolean): PassoGiro[] {
  const passi = PASSI[giro].filter(
    (p) =>
      (!p.solo || p.solo === (computer ? 'computer' : 'telefono')) &&
      (!p.pagina || p.pagina === '/t/$tenantId' || paginaConsentita(p.pagina, contesto)) &&
      (!p.visibile || p.visibile(contesto)),
  );
  return passi.length > 0 ? [...passi, FINE] : [];
}

/** I giri per area che hanno almeno una pagina da mostrare a chi guarda. */
export function giriPerArea(contesto: ContestoMenu | undefined): Exclude<IdGiro, 'iniziale'>[] {
  if (!contesto) return [];
  return (['oggi', 'produzione', 'prodotti', 'piano', 'verifiche', 'impostazioni'] as const).filter(
    (g) => passiDi(g, contesto, true).length > 0,
  );
}
