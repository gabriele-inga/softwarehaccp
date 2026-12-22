/**
 * F-262: azioni rapide della pagina iniziale. Su desktop le prime stanno nel banner come
 * pulsanti, su telefono tutte in una griglia di riquadri con icona. Ogni azione compare solo a chi
 * può usarla, con le stesse condizioni del menu (`menu.ts`); i permessi li verifica il server.
 */
import type { ColoreRiquadro } from '@haccp/ui';
import {
  Calendar,
  ClipboardCheck,
  Package,
  QrCode,
  Sparkles,
  Tag,
  TriangleAlert,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { paginaConsentita, puoScrivere, type ContestoMenu } from '../../menu.js';

export type IdAzione =
  | 'scansiona'
  | 'controlli'
  | 'nc'
  | 'ricevi'
  | 'pulizie'
  | 'etichette'
  | 'documento'
  | 'calendario';

export interface AzioneRapida {
  id: IdAzione;
  to:
    | '/t/$tenantId/scansiona'
    | '/t/$tenantId/oggi'
    | '/t/$tenantId/nc/nuova'
    | '/t/$tenantId/ricevi-merce'
    | '/t/$tenantId/pulizie'
    | '/t/$tenantId/etichette-interne'
    | '/t/$tenantId/documenti/nuovo'
    | '/t/$tenantId/calendario';
  Icona: LucideIcon;
  colore: ColoreRiquadro;
  /** Su desktop compare tra i pulsanti del banner (le altre si raggiungono dalla barra laterale). */
  nelBanner: boolean;
  consentita: (contesto: ContestoMenu | undefined) => boolean;
}

/** Nell'ordine della griglia del telefono; nel banner restano in quest'ordine quelle `nelBanner`. */
export const AZIONI_RAPIDE: readonly AzioneRapida[] = [
  {
    id: 'scansiona',
    to: '/t/$tenantId/scansiona',
    Icona: QrCode,
    colore: 'azzurro',
    nelBanner: false,
    consentita: (c) => paginaConsentita('/t/$tenantId/scansiona', c),
  },
  {
    id: 'controlli',
    to: '/t/$tenantId/oggi',
    Icona: ClipboardCheck,
    colore: 'azzurro',
    nelBanner: true,
    consentita: (c) => paginaConsentita('/t/$tenantId/oggi', c),
  },
  {
    id: 'nc',
    to: '/t/$tenantId/nc/nuova',
    Icona: TriangleAlert,
    colore: 'rosso',
    nelBanner: true,
    consentita: (c) => puoScrivere('nc', c),
  },
  {
    id: 'ricevi',
    // F-404 (collaudo B-04): il modulo del ricevimento, non l'elenco dei lotti in giacenza.
    to: '/t/$tenantId/ricevi-merce',
    Icona: Package,
    colore: 'acciaio',
    nelBanner: true,
    // Azione, non sola consultazione: serve anche poter registrare.
    consentita: (c) => paginaConsentita('/t/$tenantId/lotti', c) && puoScrivere('registri', c),
  },
  {
    id: 'pulizie',
    to: '/t/$tenantId/pulizie',
    Icona: Sparkles,
    colore: 'acciaio',
    nelBanner: false,
    consentita: (c) => paginaConsentita('/t/$tenantId/pulizie', c),
  },
  {
    id: 'etichette',
    to: '/t/$tenantId/etichette-interne',
    Icona: Tag,
    colore: 'ambra',
    nelBanner: true,
    consentita: (c) =>
      paginaConsentita('/t/$tenantId/etichette-interne', c) && puoScrivere('registri', c),
  },
  {
    id: 'documento',
    to: '/t/$tenantId/documenti/nuovo',
    Icona: Upload,
    colore: 'ambra',
    nelBanner: true,
    consentita: (c) => puoScrivere('documenti', c),
  },
  {
    id: 'calendario',
    to: '/t/$tenantId/calendario',
    Icona: Calendar,
    colore: 'acciaio',
    nelBanner: false,
    consentita: (c) => paginaConsentita('/t/$tenantId/calendario', c),
  },
];

/** Azioni che il contesto consente, senza quelle in `escluse` (es. la pagina in cui si è già). */
export function azioniConsentite(
  contesto: ContestoMenu | undefined,
  escluse: readonly IdAzione[] = [],
): AzioneRapida[] {
  return AZIONI_RAPIDE.filter((a) => !escluse.includes(a.id) && a.consentita(contesto));
}
