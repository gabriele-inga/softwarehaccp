/** Home, «Nello stesso menu trovi anche»: l'elenco gira da solo, si ferma quando serve e non sposta la pagina. */
import { expect, test, type Page } from '@playwright/test';

const sezione = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: 'Nello stesso menu trovi anche' }) });
const voci = (page: Page) => sezione(page).getByRole('button');
const attiva = (page: Page) => voci(page).evaluateAll((v) => v.findIndex((b) => b.getAttribute('aria-current') === 'true'));
const altezza = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight);

async function apri(page: Page) {
  await page.goto('/');
  await page.mouse.move(2, 300);
  await sezione(page).evaluate((s) => scrollTo({ top: s.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }));
}

/** Per più di un giro la voce resta quella. */
async function ferma(page: Page) {
  const prima = await attiva(page);
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(1_000);
    expect(await attiva(page), 'è cambiata da sola').toBe(prima);
  }
}

async function cambia(page: Page) {
  const prima = await attiva(page);
  await expect.poll(() => attiva(page), { message: 'non gira', timeout: 10_000 }).not.toBe(prima);
}

test.describe('computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('gira da sola, si ferma con il mouse e la tastiera, poi riprende', async ({ page }) => {
    await apri(page);
    await cambia(page);
    await voci(page).nth(3).hover();
    await expect.poll(() => attiva(page)).toBe(3);
    await ferma(page);
    await page.mouse.move(2, 300);
    await cambia(page);
    await voci(page).nth(2).focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await ferma(page);
  });

  test('un clic la ferma del tutto', async ({ page }) => {
    await apri(page);
    await voci(page).nth(4).click();
    await page.mouse.move(2, 300);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    expect(await attiva(page)).toBe(4);
    await ferma(page);
  });

  test('con meno movimento sta ferma, ma si sceglie', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await apri(page);
    await ferma(page);
    await voci(page).nth(2).click();
    expect(await attiva(page)).toBe(2);
  });
});

for (const [width, height] of [[360, 740], [768, 1024], [1440, 900]] as const) {
  test(`cambiare voce non sposta la pagina, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await apri(page);
    const prima = await altezza(page);
    for (let i = 0; i < (await voci(page).count()); i++) {
      await voci(page).nth(i).click();
      await page.waitForTimeout(600);
      expect(await altezza(page), `voce ${i + 1}`).toBe(prima);
    }
  });
}

test.describe('senza JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('si vedono tutti i testi e tutte le immagini', async ({ page }) => {
    await page.goto('/');
    const elementi = sezione(page).getByRole('listitem');
    await expect(elementi).toHaveCount(6);
    for (const e of await elementi.all()) {
      await expect(e.locator('p')).toBeVisible();
      await expect(e.locator('img')).toBeVisible();
    }
  });
});
