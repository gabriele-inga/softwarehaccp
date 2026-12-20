/** Apertura della Home: computer e telefono in 3D, leggibili, mossi dal cursore e fermi quando serve. */
import type { Page } from '@playwright/test';
import { expect, osserva, test } from './aiuti';

const COMPUTER = 'main img[alt^="Cruscotto di veloCCP sul computer"]';
const TELEFONO = 'main img[alt^="Cruscotto di veloCCP sul telefono"]';

const posa = (page: Page) => page.locator('[data-modelli] .gruppo').evaluate((e) => getComputedStyle(e).transform);
const inVista = (page: Page) => page.locator('[data-modelli]').evaluate((e) => e.scrollIntoView({ block: 'center' }));

test('la riga con i controlli fatti e da fare non c’è più', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('section.apertura').getByText(/controlli fatti|\d+ da fare/)).toHaveCount(0);
  await expect(page.locator('section.apertura [role=img]')).toHaveCount(0);
});

// larghezza della pagina, e larghezza minima a schermo delle due schermate perché si leggano
for (const [width, height, computer, telefono] of [
  [1440, 900, 780, 200],
  [1024, 768, 560, 160],
  [768, 1024, 440, 150],
  // sugli schermi stretti c’è solo il telefono: il computer non si vede
  [360, 740, 0, 220],
]) {
  test(`a ${width} px le due schermate si vedono, nitide e abbastanza grandi, senza scorrimento orizzontale`, async ({ page }) => {
    const guai = osserva(page);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    // titolo e pulsante principale stanno nella prima schermata
    for (const e of [page.locator('h1'), page.locator('section.apertura [data-primario]')]) {
      const r = (await e.boundingBox())!;
      expect(r.y + r.height, 'visibile senza scorrere').toBeLessThanOrEqual(height);
    }
    await inVista(page);
    for (const [selettore, minimo] of [
      [COMPUTER, computer],
      [TELEFONO, telefono],
    ] as const) {
      const immagine = page.locator(selettore);
      await expect(immagine).toHaveCount(1);
      if (!minimo) {
        await expect(immagine).toBeHidden();
        // nascosta e «lazy»: il browser non la scarica nemmeno
        expect(await immagine.evaluate((i: HTMLImageElement) => i.currentSrc)).toBe('');
        continue;
      }
      await expect(immagine).toBeVisible();
      await expect.poll(() => immagine.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
      const misure = await immagine.evaluate((i: HTMLImageElement) => ({ schermo: i.getBoundingClientRect().width, file: i.naturalWidth }));
      expect(misure.schermo, 'larghezza a schermo').toBeGreaterThanOrEqual(minimo);
      // il file scelto dal browser ha almeno i punti che servono: niente schermate sgranate
      expect(misure.file, 'punti dell’immagine').toBeGreaterThanOrEqual(Math.floor(misure.schermo));
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(guai).toEqual([]);
  });
}

test('con il mouse i modelli si inclinano di poco e tornano a riposo quando il cursore esce', async ({ page }) => {
  const guai = osserva(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await inVista(page);
  const riposo = await posa(page);
  const alta = await page.evaluate(() => document.documentElement.scrollHeight);
  const zona = (await page.locator('section.apertura .prodotto').boundingBox())!;
  await page.mouse.move(zona.x + zona.width - 40, Math.max(zona.y, 0) + 40, { steps: 8 });
  await expect.poll(() => posa(page)).not.toBe(riposo);
  // pochi gradi: l'inclinazione in più non supera 5° di lato e 2,5° in altezza
  const spinta = await page.locator('[data-modelli]').evaluate((e) => [e.style.getPropertyValue('--gx'), e.style.getPropertyValue('--gy')].map(Number));
  for (const n of spinta) expect(Math.abs(n)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollHeight), 'la pagina non cambia altezza').toBe(alta);
  // il puntatore lascia l'apertura: va sulla barra, che le sta sopra
  await page.mouse.move(720, 30, { steps: 8 });
  await expect.poll(() => posa(page), { timeout: 5_000 }).toBe(riposo);
  expect(guai).toEqual([]);
});

test('con «meno movimento» i modelli restano fermi nella posa di riposo', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await inVista(page);
  const riposo = await posa(page);
  expect(riposo, 'la posa è già in 3D').toMatch(/^matrix3d/);
  const zona = (await page.locator('section.apertura .prodotto').boundingBox())!;
  await page.mouse.move(zona.x + zona.width - 40, Math.max(zona.y, 0) + 40, { steps: 8 });
  await page.waitForTimeout(600);
  expect(await posa(page)).toBe(riposo);
});

test('senza JavaScript i modelli e le schermate ci sono lo stesso', async ({ browser }) => {
  const contesto = await browser.newContext({ javaScriptEnabled: false });
  const page = await contesto.newPage();
  await page.goto('/');
  await expect(page.locator(COMPUTER)).toBeVisible();
  await expect(page.locator(TELEFONO)).toBeVisible();
  await contesto.close();
});

test('su un telefono, senza cursore, lo scorrimento inclina appena i modelli', async ({ browser }) => {
  const contesto = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true });
  const page = await contesto.newPage();
  // Firefox non conosce «isMobile»: la mancanza del cursore si dichiara qui, uguale per i tre browser.
  await page.addInitScript(() => {
    const vera = window.matchMedia.bind(window);
    window.matchMedia = (q: string) => (q === '(hover: none)' ? ({ ...vera(q), matches: true, media: q } as MediaQueryList) : vera(q));
  });
  await page.goto('/');
  const riposo = await posa(page);
  await page.locator('[data-modelli]').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await expect.poll(() => posa(page)).not.toBe(riposo);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await contesto.close();
});
