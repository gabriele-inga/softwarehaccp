/** F-269: regole di `controlli.css` (menu a tendina, caselle, scelte, campo file e data). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(join(import.meta.dirname, 'controlli.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const TEMA = readFileSync(join(import.meta.dirname, 'tema.css'), 'utf8');

/** Corpo del blocco che si apre con `intestazione`, con le graffe bilanciate. */
function blocco(testo: string, intestazione: string): string {
  const inizio = testo.indexOf(`${intestazione} {`);
  if (inizio < 0) throw new Error(`Blocco ${intestazione} mancante`);
  const apertura = testo.indexOf('{', inizio);
  let livello = 0;
  for (let i = apertura; i < testo.length; i++) {
    if (testo[i] === '{') livello++;
    else if (testo[i] === '}' && --livello === 0) return testo.slice(apertura + 1, i);
  }
  throw new Error(`Blocco ${intestazione} non chiuso`);
}

/** Regole senza blocchi annidati: selettore (spazi compressi) e dichiarazioni. */
function regole(testo: string): { selettore: string; corpo: string }[] {
  return [...testo.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => ({
    selettore: (m[1] ?? '').replace(/\s+/g, ' ').trim(),
    corpo: m[2] ?? '',
  }));
}

/** Parti di un elenco di selettori, divise solo alle virgole fuori dalle parentesi. */
function parti(selettore: string): string[] {
  const risultato: string[] = [];
  let livello = 0;
  let inizio = 0;
  for (let i = 0; i < selettore.length; i++) {
    const c = selettore[i];
    if (c === '(') livello++;
    else if (c === ')') livello--;
    else if (c === ',' && livello === 0) {
      risultato.push(selettore.slice(inizio, i).trim());
      inizio = i + 1;
    }
  }
  return [...risultato, selettore.slice(inizio).trim()];
}

const SOLO_MENU = ":not([multiple], [size]:not([size='1']))";
const BASE_SELECT = blocco(CSS, '@supports (appearance: base-select)');
const SENZA_BASE_SELECT = blocco(CSS, '@supports not (appearance: base-select)');
const SEGNI = [...CSS.matchAll(/--segno-[a-z]+:\s*url\("([^"]+)"\)/g)].map((m) => m[1] ?? '');

describe('controlli.css (F-269)', () => {
  it('è importato da tema.css, prima dei token', () => {
    const importa = TEMA.indexOf("@import './controlli.css';");
    expect(importa).toBeGreaterThan(0);
    expect(importa).toBeLessThan(TEMA.indexOf('@theme {'));
  });

  it('i colori vengono solo dai token, e ogni token usato esiste', () => {
    // Le eccezioni: i colori di sistema dei «colori forzati», dove i token non valgono.
    const senzaForzati = CSS.replace(blocco(CSS, '@media (forced-colors: active)'), '');
    expect(senzaForzati).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab)\(/i);
    expect(senzaForzati).not.toMatch(/:\s*(?:white|black|red|blue|gray|grey)\b/i);
    const usati = new Set([...CSS.matchAll(/var\(--color-([a-z0-9-]+)\)/g)].map((m) => m[1]));
    expect(usati.size).toBeGreaterThan(8);
    const definiti = blocco(TEMA, '@theme');
    for (const token of usati) expect(definiti).toContain(`--color-${token ?? ''}:`);
  });

  it('i segni sono SVG senza colori propri, usati come maschera', () => {
    expect(SEGNI).toHaveLength(5);
    for (const segno of SEGNI) {
      expect(segno.startsWith('data:image/svg+xml,')).toBe(true);
      // `#` codificato (%23) vorrebbe dire un colore esadecimale; solo currentColor o none.
      expect(segno).not.toContain('%23');
      const colori = [...segno.matchAll(/(?:fill|stroke)='([^']+)'/g)].map((m) => m[1]);
      for (const colore of colori) expect(['currentColor', 'none']).toContain(colore);
    }
    for (const nome of ['spunta', 'trattino', 'freccia', 'calendario', 'orologio']) {
      expect(CSS).toMatch(new RegExp(`mask(?:-image)?:\\s*var\\(--segno-${nome}\\)`));
    }
  });

  it('l’elenco personalizzabile è solo dove il browser lo supporta, sul menu e sul pannello', () => {
    const attivazione = regole(BASE_SELECT).find((r) => /appearance:\s*base-select/.test(r.corpo));
    expect(attivazione?.selettore).toBe(
      `select:where(${SOLO_MENU}), select:where(${SOLO_MENU})::picker(select)`,
    );
    for (const parte of ['::picker-icon', 'option::checkmark', ':open', '@starting-style']) {
      expect(BASE_SELECT).toContain(parte);
    }
    expect(CSS.match(/appearance:\s*base-select;/g)).toHaveLength(1);
  });

  it('senza elenco personalizzabile il campo chiuso ha comunque freccia e spazio per lei', () => {
    expect(SENZA_BASE_SELECT).toMatch(/appearance:\s*none/);
    expect(SENZA_BASE_SELECT).toContain('currentColor');
    // La regola fuori dai layer tiene lo spazio della freccia anche con il `px-*` delle pagine.
    const fuoriLayer = CSS.slice(CSS.lastIndexOf('@supports not (appearance: base-select)'));
    expect(fuoriLayer).toMatch(/padding-inline-end:\s*2rem/);
  });

  it('menu a scelta multipla ed elenchi aperti (size > 1) restano di sistema', () => {
    for (const { selettore, corpo } of regole(CSS)) {
      if (!/appearance:\s*(?:base-select|none)/.test(corpo) || !selettore.startsWith('select')) {
        continue;
      }
      for (const parte of parti(selettore)) expect(parte).toContain(SOLO_MENU);
    }
    // Ogni regola dell'elenco personalizzabile riguarda solo i menu a tendina.
    for (const { selettore } of regole(BASE_SELECT)) {
      for (const parte of parti(selettore)) {
        if (!parte.startsWith('select')) continue;
        expect(
          parte.includes(SOLO_MENU) ||
            /^select(?::where\(:(?:open|disabled)\)|\.elenco-con-sigla)/.test(parte),
        ).toBe(true);
      }
    }
  });

  it('il pannello è vetro dei pannelli: pieno con «meno trasparenza» e in stampa (tema.css)', () => {
    const pannello = regole(BASE_SELECT).find(
      (r) => r.selettore === `select:where(${SOLO_MENU})::picker(select)`,
    );
    expect(pannello?.corpo).toContain('var(--vetro-pannello)');
    expect(pannello?.corpo).toContain('var(--vetro-sfocatura-forte)');
    expect(pannello?.corpo).toMatch(/max-block-size:/);
    expect(pannello?.corpo).toMatch(/max-inline-size:[^;]*100vw/);
    const ridotta = blocco(TEMA, '@media (prefers-reduced-transparency: reduce)');
    expect(ridotta).toMatch(/--vetro-pannello:\s*100%/);
    expect(ridotta).toMatch(/--vetro-sfocatura-forte:\s*0px/);
    expect(blocco(TEMA, '@media print')).toMatch(/--vetro-pannello:\s*100%/);
  });

  it('le voci sono alte 48 px sul telefono e 40 su desktop', () => {
    const voce = regole(BASE_SELECT).find(
      (r) => r.selettore === `select:where(${SOLO_MENU}) option`,
    );
    expect(voce?.corpo).toMatch(/min-block-size:\s*var\(--spacing-tocco\)/);
    expect(BASE_SELECT).toMatch(
      /@media \(min-width: 48rem\)[^}]*option \{\s*min-block-size: 2\.5rem/,
    );
  });

  it('caselle e scelte disegnate dai token, 20 px; «indeterminata» solo per le caselle', () => {
    const casella = regole(CSS).find(
      (r) => r.selettore === "input:where([type='checkbox'], [type='radio'])",
    );
    expect(casella?.corpo).toMatch(/appearance:\s*none/);
    expect(casella?.corpo).toMatch(/inline-size:\s*1\.25rem/);
    expect(casella?.corpo).toMatch(/border:[^;]*var\(--color-bordo-controllo\)/);
    // Una scelta (radio) senza gruppo scelto è `:indeterminate`: non deve sembrare accesa.
    for (const m of CSS.matchAll(/(.{0,30}):indeterminate/g)) {
      expect(m[1]).toMatch(/\[type='checkbox'\]\)?$/);
    }
  });

  it('l’interruttore acceso ha il fondo primario: la regola viene dopo il fondo da spento', () => {
    // Stessa specificità (tutto in `:where`): decide l'ordine nel foglio.
    const indice = (selettore: string, colore: string) =>
      regole(CSS).findIndex(
        (r) =>
          r.selettore === selettore && r.corpo.includes(`background-color: var(--color-${colore})`),
      );
    const base = "input:where([type='checkbox'].interruttore)";
    const spento = indice(base, 'neutro-200');
    expect(spento).toBeGreaterThanOrEqual(0);
    expect(indice(`${base}:where(:checked)`, 'primario')).toBeGreaterThan(spento);
    expect(indice(`${base}:where(:disabled:checked)`, 'neutro-300')).toBeGreaterThan(
      indice(`${base}:where(:checked)`, 'primario'),
    );
  });

  it('con meno movimento niente spostamenti né transizioni dei segni', () => {
    const ridotto = blocco(CSS, '@media (prefers-reduced-motion: reduce)');
    expect(ridotto).toMatch(/translate:\s*none/);
    expect(ridotto.match(/transition:\s*none/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it('con i colori forzati del sistema tornano i controlli di sistema', () => {
    const forzati = regole(blocco(CSS, '@media (forced-colors: active)'));
    const dichiarazione = (selettore: string) =>
      forzati.find((r) => r.selettore === selettore)?.corpo ?? '';
    expect(dichiarazione('select')).toMatch(/appearance:\s*auto/);
    expect(dichiarazione('select::picker(select)')).toMatch(/appearance:\s*auto/);
    expect(dichiarazione("input:where([type='checkbox'], [type='radio'])")).toMatch(
      /appearance:\s*auto/,
    );
    expect(dichiarazione("input:where([type='checkbox'], [type='radio'])::before")).toMatch(
      /content:\s*none/,
    );
  });
});
