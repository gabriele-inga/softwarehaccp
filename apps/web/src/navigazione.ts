import type { Funzionalita } from '@haccp/shared';
import { ClipboardList, FileText, House, Menu, TriangleAlert, type LucideIcon } from 'lucide-react';

export interface VoceNavigazione {
  to:
    | '/t/$tenantId'
    | '/t/$tenantId/registri'
    | '/t/$tenantId/nc'
    | '/t/$tenantId/documenti'
    | '/t/$tenantId/altro';
  etichetta: 'inizio' | 'registri' | 'nonConformita' | 'documenti' | 'altro';
  Icona: LucideIcon;
  /** La voce compare solo se il permesso su questa funzionalità non è `nessuno` (docs/08). */
  funzionalita?: Funzionalita;
  /** F-200: nella sidebar la voce sta in fondo, separata dalle sezioni operative. */
  inFondo?: boolean;
}

// Sezioni dell'azienda (sotto /t/$tenantId). Barra inferiore su mobile: al massimo 5 voci (docs/07).
export const VOCI_NAVIGAZIONE: readonly VoceNavigazione[] = [
  { to: '/t/$tenantId', etichetta: 'inizio', Icona: House },
  {
    to: '/t/$tenantId/registri',
    etichetta: 'registri',
    Icona: ClipboardList,
    funzionalita: 'registri',
  },
  { to: '/t/$tenantId/nc', etichetta: 'nonConformita', Icona: TriangleAlert, funzionalita: 'nc' },
  {
    to: '/t/$tenantId/documenti',
    etichetta: 'documenti',
    Icona: FileText,
    funzionalita: 'documenti',
  },
  // ── corsia A ──

  // ── fine corsia A ──
  // ── corsia B ──

  // ── fine corsia B ──
  { to: '/t/$tenantId/altro', etichetta: 'altro', Icona: Menu, inFondo: true },
];

/** Voci consentite dai permessi (senza contesto caricato: solo quelle sempre visibili). */
export function vociConsentite(
  permessi: Partial<Record<Funzionalita, { livello: string }>> | undefined,
): VoceNavigazione[] {
  return VOCI_NAVIGAZIONE.filter(
    (v) => !v.funzionalita || (permessi?.[v.funzionalita]?.livello ?? 'nessuno') !== 'nessuno',
  );
}

const CHIAVE_ULTIMA_AZIENDA = 'haccp.ultimaAzienda';

/** Ultima azienda aperta su questo dispositivo (comodità: nessun dato sensibile). */
export function ultimaAzienda(): string | null {
  try {
    return localStorage.getItem(CHIAVE_ULTIMA_AZIENDA);
  } catch {
    return null;
  }
}

/** Azienda da aprire: l'ultima usata su questo dispositivo se è ancora accessibile, o la prima. */
export function aziendaPreferita(
  membership: readonly { tenantId: string }[] | undefined,
): string | undefined {
  const ultima = ultimaAzienda();
  return (membership?.find((m) => m.tenantId === ultima) ?? membership?.[0])?.tenantId;
}

export function ricordaAzienda(tenantId: string): void {
  try {
    localStorage.setItem(CHIAVE_ULTIMA_AZIENDA, tenantId);
  } catch {
    // archiviazione non disponibile: si riparte dalla prima azienda
  }
}
