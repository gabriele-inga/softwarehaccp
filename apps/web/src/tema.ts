import { useSyncExternalStore } from 'react';

/**
 * F-247: preferenza del tema (chiaro, scuro o come il sistema), salvata su questo dispositivo.
 * Il primo valore lo applica `public/tema-iniziale.js` prima del primo disegno, con la stessa
 * chiave e gli stessi colori (verificato in tema.test.ts); qui si cambia dal profilo e si segue
 * il sistema e le altre schede. I colori stanno nei token di `packages/ui/src/tema.css`.
 */
export const CHIAVE_TEMA = 'haccp.tema';
export const PREFERENZE_TEMA = ['chiaro', 'scuro', 'sistema'] as const;
export type PreferenzaTema = (typeof PREFERENZE_TEMA)[number];
export type Tema = 'chiaro' | 'scuro';

/** Colore della barra del browser/PWA (`<meta name="theme-color">`) per tema. */
export const COLORE_BARRA_BROWSER: Record<Tema, string> = {
  chiaro: '#0f766e', // = --color-accento (tema chiaro) e theme_color del manifest
  scuro: '#0a0a0a', // = --color-barra (tema scuro)
};

const QUERY_SCURO = '(prefers-color-scheme: dark)';

function eUnaPreferenza(valore: unknown): valore is PreferenzaTema {
  return PREFERENZE_TEMA.includes(valore as PreferenzaTema);
}

export function leggiPreferenzaTema(): PreferenzaTema {
  try {
    const valore = localStorage.getItem(CHIAVE_TEMA);
    return eUnaPreferenza(valore) ? valore : 'sistema';
  } catch {
    return 'sistema';
  }
}

export function sistemaScuro(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY_SCURO).matches;
}

export function temaEffettivo(preferenza: PreferenzaTema, scuroDiSistema = sistemaScuro()): Tema {
  if (preferenza === 'sistema') return scuroDiSistema ? 'scuro' : 'chiaro';
  return preferenza;
}

/** Mette il tema su <html> e aggiorna il colore della barra del browser. */
export function applicaTema(preferenza: PreferenzaTema = leggiPreferenzaTema()): Tema {
  const tema = temaEffettivo(preferenza);
  document.documentElement.setAttribute('data-tema', tema);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', COLORE_BARRA_BROWSER[tema]);
  return tema;
}

const ascoltatori = new Set<() => void>();
const avvisa = () => {
  for (const a of ascoltatori) a();
};

export function salvaPreferenzaTema(preferenza: PreferenzaTema): void {
  try {
    if (preferenza === 'sistema') localStorage.removeItem(CHIAVE_TEMA);
    else localStorage.setItem(CHIAVE_TEMA, preferenza);
  } catch {
    // Senza archiviazione il tema vale solo per questa pagina.
  }
  applicaTema(preferenza);
  avvisa();
}

/**
 * Segue i cambi del tema di sistema (per "Come il sistema") e le scelte fatte in un'altra scheda.
 * Restituisce la funzione per smettere.
 */
export function seguiTema(): () => void {
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(QUERY_SCURO) : null;
  const daSistema = () => {
    applicaTema();
    avvisa();
  };
  const daAltraScheda = (e: StorageEvent) => {
    if (e.key === CHIAVE_TEMA || e.key === null) daSistema();
  };
  media?.addEventListener('change', daSistema);
  window.addEventListener('storage', daAltraScheda);
  return () => {
    media?.removeEventListener('change', daSistema);
    window.removeEventListener('storage', daAltraScheda);
  };
}

function iscrivi(ascoltatore: () => void): () => void {
  ascoltatori.add(ascoltatore);
  return () => {
    ascoltatori.delete(ascoltatore);
  };
}

/** Preferenza corrente, aggiornata quando cambia (profilo, altra scheda). */
export function usePreferenzaTema(): PreferenzaTema {
  return useSyncExternalStore(iscrivi, leggiPreferenzaTema, () => 'sistema' as const);
}

function iscriviSistema(ascoltatore: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const media = window.matchMedia(QUERY_SCURO);
  media.addEventListener('change', ascoltatore);
  return () => {
    media.removeEventListener('change', ascoltatore);
  };
}

/** Se il sistema è ora in modalità scura (per spiegare "Come il sistema"). */
export function useSistemaScuro(): boolean {
  return useSyncExternalStore(iscriviSistema, sistemaScuro, () => false);
}
