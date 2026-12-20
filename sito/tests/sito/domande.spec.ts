import type { Page } from '@playwright/test';
import { expect, osserva, test } from './aiuti';

const domande = (page: Page) => page.locator('main').locator('summary, button[aria-expanded]');

const aperte = (page: Page) =>
  domande(page).evaluateAll((lista) =>
    lista.flatMap((d, i) =>
      (d.matches('summary') ? (d.parentElement as HTMLDetailsElement).open : d.getAttribute('aria-expanded') === 'true') ? [i] : [],
    ),
  );

test('sono 8–10 e ognuna si apre, una alla volta', async ({ page }) => {
  const guai = osserva(page);
  await page.goto('/domande/');
  const quante = await domande(page).count();
  expect(quante).toBeGreaterThanOrEqual(8);
  expect(quante).toBeLessThanOrEqual(10);
  for (let i = 0; i < quante; i++) {
    if (!(await aperte(page)).includes(i)) await domande(page).nth(i).click();
    await expect.poll(() => aperte(page)).toEqual([i]);
    const risposta = await domande(page).nth(i).evaluate((d) => {
      const e = d.matches('summary') ? d.nextElementSibling : document.getElementById(d.getAttribute('aria-controls') ?? '');
      return e?.checkVisibility() ? (e.textContent?.trim().length ?? 0) : 0;
    });
    expect(risposta, `risposta ${i + 1}`).toBeGreaterThan(20);
  }
  await domande(page).last().click();
  await expect.poll(() => aperte(page)).toEqual([]);
  expect(guai).toEqual([]);
});

test('si aprono con Invio e Spazio', async ({ page }) => {
  await page.goto('/domande/');
  for (const [i, tasto] of [[1, 'Enter'], [2, 'Space']] as const) {
    await domande(page).nth(i).focus();
    await page.keyboard.press(tasto);
    await expect.poll(() => aperte(page)).toEqual([i]);
  }
});
