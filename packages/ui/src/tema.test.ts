import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tema = readFileSync(join(import.meta.dirname, 'tema.css'), 'utf8');

/** Corpo del primo blocco `{ … }` che segue `selettore` (i blocchi dei token non sono annidati). */
function blocco(selettore: string): string {
  const inizio = tema.indexOf(`${selettore} {`);
  if (inizio < 0) throw new Error(`Blocco ${selettore} mancante`);
  return tema.slice(inizio, tema.indexOf('\n}', inizio));
}

/** Token `--color-*` di un blocco, in ordine. */
function colori(testo: string): Map<string, string> {
  return new Map(
    [...testo.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map(
      (m) => [m[1] ?? '', (m[2] ?? '').toLowerCase()] as const,
    ),
  );
}

const CHIARO = colori(blocco('@theme'));
// F-247: il tema scuro ridefinisce ogni token di colore del tema chiaro.
const SCURO = colori(blocco(":root[data-tema='scuro']"));
const CARTA = colori(blocco('.tema-chiaro'));

const TEMI = [
  ['chiaro', CHIARO],
  ['scuro', SCURO],
] as const;

// Luminanza relativa e rapporto di contrasto secondo WCAG 2.x.
function luminanza(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrasto(a: string, b: string): number {
  const [chiaro, scuro] = [luminanza(a), luminanza(b)].sort((x, y) => y - x) as [number, number];
  return (chiaro + 0.05) / (scuro + 0.05);
}

function inTema(valori: Map<string, string>) {
  return (nome: string): string => {
    const v = valori.get(nome);
    if (!v) throw new Error(`Token --color-${nome} mancante`);
    return v;
  };
}

describe.each(TEMI)('token del tema %s', (_nome, valori) => {
  const colore = inTema(valori);
  it.each([
    ['stato-ok', 'stato-ok-sfondo'],
    ['stato-attenzione', 'stato-attenzione-sfondo'],
    ['stato-critico', 'stato-critico-sfondo'],
    ['primario-testo', 'primario'],
    ['primario-testo', 'primario-scuro'],
    ['primario-scuro', 'primario-tenue'],
    ['neutro-600', 'neutro-50'],
    ['neutro-700', 'neutro-100'],
    ['neutro-900', 'neutro-50'],
    // F-200: superfici, barra scura, accento e toni dei badge
    ['neutro-900', 'sfondo'],
    ['neutro-700', 'sfondo'],
    ['neutro-600', 'superficie'],
    ['neutro-500', 'superficie'],
    ['neutro-700', 'laterale'],
    ['neutro-900', 'laterale'],
    ['barra-testo', 'barra'],
    ['barra-testo-tenue', 'barra'],
    ['barra-testo', 'barra-tenue'],
    ['barra-testo-tenue', 'barra-tenue'],
    ['accento', 'superficie'],
    ['accento', 'sfondo'],
    ['accento-scuro', 'accento-tenue'],
    ['primario-scuro', 'primario-tenue'],
    ['tono-successo', 'tono-successo-sfondo'],
    ['tono-attenzione', 'tono-attenzione-sfondo'],
    ['tono-critico', 'tono-critico-sfondo'],
    ['tono-info', 'tono-info-sfondo'],
    ['tono-neutro', 'tono-neutro-sfondo'],
    ['tono-critico-forte-testo', 'tono-critico-forte'],
    ['tono-critico-forte-testo', 'tono-critico-forte-hover'],
    // F-247: testo secondario e toni sulle superfici dove compaiono
    ['neutro-600', 'superficie-tenue'],
    ['neutro-700', 'superficie'],
    ['neutro-900', 'superficie'],
    ['tono-critico', 'superficie'],
    ['stato-critico', 'superficie'],
    ['stato-attenzione', 'superficie'],
    ['accento', 'superficie-tenue'],
  ])('%s su %s ha contrasto AA (≥ 4,5:1)', (testo, sfondo) => {
    expect(contrasto(colore(testo), colore(sfondo))).toBeGreaterThanOrEqual(4.5);
  });

  it('il colore primario è leggibile sulla superficie (logo e titoli)', () => {
    expect(contrasto(colore('primario'), colore('superficie'))).toBeGreaterThanOrEqual(4.5);
  });

  // WCAG 1.4.11: bordi dei controlli e anello di focus ≥ 3:1 con ciò che li circonda.
  it.each([
    ['bordo-controllo', 'superficie'],
    ['accento', 'superficie'],
    ['accento', 'sfondo'],
    ['barra-bordo', 'barra'],
    ['bordo-controllo', 'superficie-tenue'],
    ['tono-critico-forte', 'superficie'],
  ])('%s su %s è distinguibile come elemento grafico (≥ 3:1)', (a, b) => {
    expect(contrasto(colore(a), colore(b))).toBeGreaterThanOrEqual(3);
  });

  it('i tre stati hanno colori distinti', () => {
    const stati = ['stato-ok', 'stato-attenzione', 'stato-critico'].map(colore);
    expect(new Set(stati).size).toBe(3);
  });

  it('i cinque toni dei badge hanno sfondi distinti', () => {
    const toni = ['successo', 'attenzione', 'critico', 'info', 'neutro'].map((t) =>
      colore(`tono-${t}-sfondo`),
    );
    expect(new Set(toni).size).toBe(5);
  });
});

describe('tema scuro (F-247)', () => {
  it('ridefinisce tutti e soli i token di colore del tema chiaro', () => {
    expect([...SCURO.keys()].sort()).toEqual([...CHIARO.keys()].sort());
  });

  it('cambia davvero superfici e testo', () => {
    for (const nome of ['sfondo', 'superficie', 'neutro-900', 'primario']) {
      expect(SCURO.get(nome)).not.toBe(CHIARO.get(nome));
    }
  });

  it('la classe tema-chiaro ("carta") ripete esattamente i valori del tema chiaro', () => {
    expect(CARTA).toEqual(CHIARO);
  });
});

describe('palette blu e vetro (F-260)', () => {
  // Palette scelta da Gabriele: i colori pieni usati nei token devono venire da lì.
  it.each([
    ['primario', '#275186'],
    ['accento', '#275186'],
    ['barra', '#275186'],
    ['barra-tenue', '#3a6999'],
  ])('%s è un colore della palette (%s)', (nome, atteso) => {
    expect(CHIARO.get(nome)).toBe(atteso);
  });

  it('nel tema scuro il primario è il Frosted Blue della palette', () => {
    expect(SCURO.get('primario')).toBe('#97dff7');
  });

  // Tailwind copia il valore letterale di --shadow-* nella utility: per cambiare con il tema le
  // ombre devono riferirsi a variabili, e ogni tema deve definirle tutte.
  const ombre = [...blocco('@theme').matchAll(/--shadow-[a-z-]+:([^;]+);/g)].map((m) => m[1] ?? '');
  const variabiliOmbra = [
    ...new Set(ombre.flatMap((o) => [...o.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1] ?? ''))),
  ];

  it('le ombre non contengono colori letterali', () => {
    expect(ombre.length).toBeGreaterThanOrEqual(4);
    for (const ombra of ombre) expect(ombra).not.toMatch(/#[0-9a-f]{3,8}|rgb\(/i);
    expect(variabiliOmbra.length).toBeGreaterThan(0);
  });

  it.each([
    ['chiaro', blocco(':root')],
    ['scuro', blocco(":root[data-tema='scuro']")],
    ['carta', blocco('.tema-chiaro')],
  ])('il tema %s definisce ogni variabile usata dalle ombre', (_nome, testo) => {
    for (const variabile of variabiliOmbra) expect(testo).toContain(`${variabile}:`);
  });

  it('le schede (bg-superficie + shadow-scheda) sono semitrasparenti, senza sfocatura', () => {
    const regola = blocco('.bg-superficie.shadow-scheda');
    expect(regola).toContain('var(--vetro-scheda)');
    expect(regola).not.toContain('backdrop-filter');
    expect(blocco(':root')).toMatch(/--vetro-scheda:\s*72%/);
  });

  // F-269: sotto la barra in alto e quella in basso scorre la pagina. Con il vetro delle schede
  // (72%) un pulsante primario che passa sotto porta le etichette a 4,17 nel tema scuro.
  it.each(TEMI)('tema %s: etichette delle barre leggibili qualunque cosa passi sotto', (_n, v) => {
    const quota = Number(/--vetro-pannello:\s*(\d+)%/.exec(blocco(':root'))?.[1]) / 100;
    const colore = inTema(v);
    const canali = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const sfondo = canali(colore('superficie'));
    for (const sotto of ['#ffffff', '#000000', colore('primario')]) {
      const dietro = canali(sotto);
      const visto = sfondo.map((c, i) => Math.round(c * quota + (dietro[i] ?? 0) * (1 - quota)));
      const hex = `#${visto.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
      expect(contrasto(colore('neutro-600'), hex)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chi chiede meno trasparenza ha superfici piene e nessuna sfocatura', () => {
    const inizio = tema.indexOf('@media (prefers-reduced-transparency: reduce)');
    expect(inizio).toBeGreaterThan(0);
    const ridotta = tema.slice(inizio, tema.indexOf('@media print'));
    expect(ridotta).toMatch(/--vetro-scheda:\s*100%/);
    expect(ridotta).toMatch(/--vetro-pannello:\s*100%/);
    expect(ridotta).toMatch(/--vetro-barra:\s*100%/);
    expect(ridotta).toMatch(/--vetro-sfocatura:\s*0px/);
  });

  // Il testo bianco della barra laterale e dei pulsanti regge solo sui due blu più scuri.
  it('il bianco è leggibile su Dusk Blue e Baltic Blue, non su Steel Blue', () => {
    expect(contrasto('#ffffff', '#275186')).toBeGreaterThanOrEqual(4.5);
    expect(contrasto('#ffffff', '#3a6999')).toBeGreaterThanOrEqual(4.5);
    expect(contrasto('#ffffff', '#4c80ac')).toBeLessThan(4.5);
  });

  it('il testo secondario regge anche sulla luce più intensa della sfumatura di pagina', () => {
    // Luce Frosted Blue al 60% sul fondo più chiaro della sfumatura (#f0f9fd).
    const luce = '#bbe9f9';
    expect(contrasto(CHIARO.get('neutro-600') ?? '', luce)).toBeGreaterThanOrEqual(4.5);
    expect(contrasto(CHIARO.get('neutro-900') ?? '', luce)).toBeGreaterThanOrEqual(4.5);
  });
});
