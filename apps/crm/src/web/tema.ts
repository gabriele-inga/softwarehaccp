import { useSyncExternalStore } from 'react';

/**
 * Tema chiaro, scuro o come il sistema. Il CRM non scrive niente nel browser (né `localStorage`
 * né cookie suoi): la scelta vale finché la pagina resta aperta, e a ogni apertura si riparte dal
 * tema del sistema (`pubblico/tema-iniziale.js`). I colori stanno in `@haccp/ui/tema.css`.
 */
export const PREFERENZE_TEMA = ['chiaro', 'scuro', 'sistema'] as const;
export type PreferenzaTema = (typeof PREFERENZE_TEMA)[number];
export type Tema = 'chiaro' | 'scuro';

/** Colore della barra del browser per tema (= `--color-barra` di `tema.css`). */
export const COLORE_BARRA_BROWSER: Record<Tema, string> = {
  chiaro: '#275186',
  scuro: '#0d1a2e',
};

const QUERY_SCURO = '(prefers-color-scheme: dark)';

let preferenza: PreferenzaTema = 'sistema';
const ascoltatori = new Set<() => void>();

export function sistemaScuro(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY_SCURO).matches;
}

export function temaEffettivo(scelta: PreferenzaTema, scuroDiSistema = sistemaScuro()): Tema {
  if (scelta === 'sistema') return scuroDiSistema ? 'scuro' : 'chiaro';
  return scelta;
}

/** Mette il tema su <html> e aggiorna il colore della barra del browser. */
export function applicaTema(scelta: PreferenzaTema = preferenza): Tema {
  const tema = temaEffettivo(scelta);
  document.documentElement.setAttribute('data-tema', tema);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', COLORE_BARRA_BROWSER[tema]);
  return tema;
}

export function scegliTema(scelta: PreferenzaTema): void {
  preferenza = scelta;
  applicaTema();
  for (const a of ascoltatori) a();
}

/** Segue i cambi del tema di sistema (per «Come il sistema»). Restituisce come smettere. */
export function seguiTema(): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const media = window.matchMedia(QUERY_SCURO);
  const daSistema = () => {
    applicaTema();
  };
  media.addEventListener('change', daSistema);
  return () => {
    media.removeEventListener('change', daSistema);
  };
}

function iscrivi(ascoltatore: () => void): () => void {
  ascoltatori.add(ascoltatore);
  return () => {
    ascoltatori.delete(ascoltatore);
  };
}

/** Preferenza corrente, aggiornata quando cambia. */
export function usePreferenzaTema(): PreferenzaTema {
  return useSyncExternalStore(
    iscrivi,
    () => preferenza,
    () => 'sistema' as const,
  );
}
