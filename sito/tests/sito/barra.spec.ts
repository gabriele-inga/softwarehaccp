/** La barra in vetro resta leggibile su tutto ciò che le passa sotto: contrasto misurato sui pixel. */
import type { Browser, Page } from '@playwright/test';
import { expect, scorri, test } from './aiuti';

// La CSP del sito bloccherebbe lo stile che rende trasparente il testo durante la misura.
test.use({ bypassCSP: true });

type Riquadro = { testo: string; rgb: number[]; x: number; y: number; w: number; h: number };

/** Testi e icone della barra, con il loro colore. */
const prepara = (page: Page) =>
  page.evaluate(() => {
    const r: { testo: string; rgb: number[]; x: number; y: number; w: number; h: number }[] = [];
    const colore = (e: Element) => getComputedStyle(e).color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
    for (const e of document.querySelectorAll('header nav a, header nav button')) {
      if (!e.checkVisibility({ visibilityProperty: true }) || e.querySelector('img')) continue;
      const c = document.createRange();
      c.selectNodeContents(e.querySelector('svg') ? e : ([...e.querySelectorAll('span')].at(-1) ?? e));
      const q = (e.querySelector('svg') ?? c).getBoundingClientRect();
      r.push({ testo: e.textContent?.trim() || e.ariaLabel || '', rgb: colore(e), x: q.x, y: q.y, w: q.width, h: q.height });
    }
    return r;
  });

/** Contrasto minimo di ogni riquadro sulla fotografia, calcolato in una pagina vuota. */
async function contrasti(foglio: Page, foto: Buffer, riquadri: Riquadro[], larga: number) {
  return foglio.evaluate(
    async ([dati, lista, larga]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${dati}`;
      await img.decode();
      if (img.width !== larga) throw new Error(`fotografia larga ${img.width}px invece di ${larga}`);
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const lum = (r: number, v: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(v) + 0.0722 * lin(b);
      return lista.map((q) => {
        const t = lum(q.rgb[0], q.rgb[1], q.rgb[2]);
        const p = g.getImageData(Math.floor(q.x), Math.floor(q.y), Math.max(1, Math.ceil(q.w)), Math.max(1, Math.ceil(q.h))).data;
        let minimo = 99;
        for (let i = 0; i < p.length; i += 4) {
          const f = lum(p[i], p[i + 1], p[i + 2]);
          minimo = Math.min(minimo, (Math.max(t, f) + 0.05) / (Math.min(t, f) + 0.05));
        }
        return { testo: q.testo, minimo };
      });
    },
    [foto.toString('base64'), riquadri, larga] as const,
  );
}

/** Toglie i testi della barra, per fotografare solo il fondo, e aspetta che lo schermo sia ridisegnato. */
const nascondi = (page: Page, si: boolean) =>
  page.evaluate(async (v) => {
    document.documentElement.classList.toggle('misura', v);
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
  }, si);

/** I comandi della barra possono cambiare stile poco dopo lo scroll: si misura quando colori e fondi sono fermi. */
const ferma = (page: Page) =>
  page.evaluate(async () => {
    const barra = document.querySelector('header nav')!;
    const stile = () =>
      [barra, ...barra.querySelectorAll('a, button')].map((e) => {
        const s = getComputedStyle(e);
        return `${s.color} ${s.backgroundColor} ${s.backgroundImage} ${s.visibility}`;
      }).join('|');
    let prima = '';
    for (let uguali = 0, giri = 0; uguali < 2 && giri < 40; giri++) {
      await new Promise((r) => setTimeout(r, 100));
      const ora = stile();
      uguali = ora === prima ? uguali + 1 : 0;
      prima = ora;
    }
  });

/** Invito alla demo (l'ultimo nel contenuto) e piè di pagina, quando stanno proprio sotto la barra. */
const sottoLaBarra = (page: Page) =>
  page.evaluate(() => {
    const barra = document.querySelector('header nav')!.getBoundingClientRect();
    const meta = (barra.top + barra.bottom) / 2;
    const invito = [...document.querySelectorAll('main a[href="/richiedi-demo/"]')].at(-1)?.closest('section, main > *');
    return ([['invito', invito], ['piede', document.querySelector('footer')]] as const).flatMap(([nome, e]) => {
      const r = e?.getBoundingClientRect();
      return r && r.top < meta && r.bottom > meta ? [nome] : [];
    });
  });

async function misura(page: Page, browser: Browser, percorso: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(percorso);
  await scorri(page);
  await page.addStyleTag({
    content: `.misura header nav :is(a, a *, button) { color: transparent !important; transition: none !important; }
      .misura header nav svg { opacity: 0 !important; }`,
  });
  const foglio = await (await browser.newContext()).newPage();
  const larga = page.viewportSize()!.width;
  // Riletta a ogni passo: se la pagina si allunga, il fondo si raggiunge lo stesso.
  const fondo = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const passati = new Set<string>();
  const peggiori = new Map<string, { minimo: number; y: number }>();
  for (let y = 0, fatto = false; !fatto; y += 90) {
    const alto = await fondo();
    fatto = y >= alto;
    y = Math.min(y, alto);
    await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y);
    await ferma(page);
    for (const s of await sottoLaBarra(page)) passati.add(s);
    const riquadri = await prepara(page);
    await nascondi(page, true);
    // «css»: i progetti con schermo a densità doppia darebbero una fotografia più grande dei riquadri.
    const foto = await page.screenshot({ scale: 'css', clip: { x: 0, y: 0, width: larga, height: 84 } });
    await nascondi(page, false);
    for (const c of await contrasti(foglio, foto, riquadri, larga)) {
      if (c.minimo < (peggiori.get(c.testo)?.minimo ?? 99)) peggiori.set(c.testo, { minimo: c.minimo, y });
    }
  }
  await foglio.context().close();
  expect([...passati].sort(), 'passati sotto la barra').toEqual(['invito', 'piede']);
  const [testo, p] = [...peggiori].sort((a, b) => a[1].minimo - b[1].minimo)[0];
  test.info().annotations.push({
    type: 'da guardare',
    description: `barra su ${percorso} a ${larga} px, ${test.info().project.name}: minimo ${p.minimo.toFixed(2)}:1, «${testo}» a ${p.y}px`,
  });
  return [...peggiori].filter(([, v]) => v.minimo < 4.5).map(([t, v]) => `«${t}» ${v.minimo.toFixed(2)}:1 a ${v.y}px`);
}

for (const width of [390, 1440]) {
  for (const percorso of ['/', '/servizi/', '/per-chi-e/', '/prezzi/']) {
    test(`${percorso} a ${width} px: testi della barra almeno 4,5:1 su tutto ciò che passa sotto`, async ({ page, browser }) => {
      test.setTimeout(300_000);
      // Finestra bassa: con una alta la pagina finisce prima che banner e piè di pagina arrivino sotto la barra.
      await page.setViewportSize({ width, height: 300 });
      expect(await misura(page, browser, percorso)).toEqual([]);
    });
  }
}

test('con meno trasparenza la barra è piena e senza sfocatura', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'solo Chromium sa simulare questa preferenza');
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const cdp = await page.context().newCDPSession(page);
  // Senza passare da emulateMedia, che cancellerebbe questa impostazione.
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.goto('/');
  const stile = await page.locator('header nav').evaluate((e) => ({ fondo: getComputedStyle(e).backgroundColor, filtro: getComputedStyle(e).backdropFilter }));
  expect(stile).toEqual({ fondo: 'rgb(255, 255, 255)', filtro: 'none' });
});
