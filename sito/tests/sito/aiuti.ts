import { test as base, expect, type Page } from '@playwright/test';
import { SITO, SITO_SPENTO } from './indirizzi';

const numero = (massimo: number) => Math.floor(Math.random() * massimo);

export const test = base.extend({
  // Un indirizzo di rete inventato per ogni prova: i limiti di invio valgono per indirizzo.
  extraHTTPHeaders: async ({}, use) => {
    await use({ 'X-Forwarded-For': `10.${numero(256)}.${numero(256)}.${1 + numero(254)}` });
  },
});
export { expect };

/**
 * Avvisi del browser, non difetti del sito (controprova su pagine nude, 16/12/2026):
 * - Firefox di prova considera nascosta la pagina nuova e salta l'animazione tra due pagine;
 * - WebKit annota a ogni cambio di pagina che c'è Cross-Origin-Opener-Policy senza Embedder-Policy: è voluto.
 */
const DEL_BROWSER = /Skipped ViewTransition due to document being hidden|not cross-origin isolated because the Cross-Origin-Embedder-Policy header is missing/;

/** Raccoglie errori e avvisi in console, richieste fallite e richieste ad altri siti. */
export function osserva(page: Page) {
  const guai: string[] = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    // La pagina 404 risponde 404: il browser lo scrive in console, ed è giusto così.
    if (/pagina-che-non-esiste/.test(m.location().url)) return;
    if (DEL_BROWSER.test(m.text())) return;
    // Firefox: lo causa il codice che Playwright esegue mentre la pagina carica. Se venisse da un file del sito, resta un errore.
    if (/^Layout was forced before the page was fully loaded/.test(m.text()) && m.location().url === 'debugger eval code') return;
    guai.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => guai.push(`errore: ${e.message}`));
  page.on('requestfailed', (r) => guai.push(`fallita: ${r.url()} ${r.failure()?.errorText ?? ''}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().includes('pagina-che-non-esiste')) guai.push(`${r.status()}: ${r.url()}`);
  });
  page.on('request', (r) => {
    const u = r.url();
    if (/^https?:/.test(u) && !u.startsWith(SITO) && !u.startsWith(SITO_SPENTO)) guai.push(`altro sito: ${u}`);
  });
  return guai;
}

/** Scorre fino in fondo, così partono le immagini caricate in ritardo e le comparse. */
export async function scorri(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) {
      scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
    scrollTo({ top: 0, behavior: 'instant' });
  });
}

/** Safari salta i collegamenti con il solo Tab: lì si usa Alt+Tab. */
export const tab = (browser: string, indietro = false) =>
  `${browser === 'webkit' ? 'Alt+' : ''}${indietro ? 'Shift+' : ''}Tab`;

/** Vero se l'elemento con il focus si vede e non ha niente sopra. Di uno più alto dello schermo conta la parte in vista. */
export const focusVisibile = (page: Page) =>
  page.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return true;
    const r = e.getBoundingClientRect();
    const y = r.height > innerHeight ? (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2 : r.y + r.height / 2;
    const sopra = document.elementFromPoint(r.x + r.width / 2, y);
    return !!sopra && (e.contains(sopra) || sopra.contains(e));
  });

export interface Brano {
  testo: string;
  zona: 'corpo' | 'piede' | 'domande' | 'dati';
  nascosto: boolean;
}

export const pulisci = (t: string) => t.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

/** Tutti i testi: visibili, nascosti, attributi, meta e dati strutturati. */
export async function brani(page: Page): Promise<Brano[]> {
  const grezzi = await page.evaluate(() => {
    const r: { testo: string; zona: 'corpo' | 'piede' | 'domande' | 'dati'; nascosto: boolean }[] = [];
    const zona = (e: Element) => (e.closest('footer') ? 'piede' : e.closest('main details') ? 'domande' : 'corpo');
    const blocchi = new Map<Element, string>();
    const giro = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (giro.nextNode()) {
      const n = giro.currentNode;
      let e = n.parentElement!;
      if (!n.textContent?.trim() || e.closest('script,style,template')) continue;
      while (e.parentElement && /^(inline|contents)$/.test(getComputedStyle(e).display)) e = e.parentElement;
      blocchi.set(e, (blocchi.get(e) ?? '') + n.textContent);
    }
    for (const [e, testo] of blocchi) r.push({ testo, zona: zona(e), nascosto: !e.checkVisibility() });
    for (const e of document.querySelectorAll('[alt],[title],[aria-label],[placeholder]')) {
      for (const a of ['alt', 'title', 'aria-label', 'placeholder']) {
        const v = e.getAttribute(a);
        if (v) r.push({ testo: v, zona: zona(e), nascosto: false });
      }
    }
    r.push({ testo: document.title, zona: 'corpo', nascosto: false });
    for (const m of document.querySelectorAll('meta[content]')) r.push({ testo: m.getAttribute('content')!, zona: 'corpo', nascosto: false });
    const valori = (v: unknown): string[] =>
      typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(valori) : [];
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      for (const testo of valori(JSON.parse(s.textContent ?? 'null'))) r.push({ testo, zona: 'dati', nascosto: false });
    }
    return r;
  });
  return grezzi.map((b) => ({ ...b, testo: pulisci(b.testo) }));
}
