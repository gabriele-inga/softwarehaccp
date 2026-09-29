import { ClipboardList, FileText, House, Menu, TriangleAlert, type LucideIcon } from 'lucide-react';

export interface VoceNavigazione {
  percorso: '/' | '/registri' | '/non-conformita' | '/documenti' | '/altro';
  etichetta: 'inizio' | 'registri' | 'nonConformita' | 'documenti' | 'altro';
  Icona: LucideIcon;
}

// Barra inferiore su mobile: al massimo 5 voci (docs/07).
// Le sezioni passeranno sotto /t/:t/ quando esisterà la scelta dell'azienda (F-017, F-023).
export const VOCI_NAVIGAZIONE: readonly VoceNavigazione[] = [
  { percorso: '/', etichetta: 'inizio', Icona: House },
  { percorso: '/registri', etichetta: 'registri', Icona: ClipboardList },
  { percorso: '/non-conformita', etichetta: 'nonConformita', Icona: TriangleAlert },
  { percorso: '/documenti', etichetta: 'documenti', Icona: FileText },
  { percorso: '/altro', etichetta: 'altro', Icona: Menu },
];
