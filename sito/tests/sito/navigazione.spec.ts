import type { Page } from '@playwright/test';
import { expect, focusVisibile, osserva, tab, test } from './aiuti';
import { PAGINE, VOCI } from './indirizzi';

const apri = (page: Page) => page.getByRole('button', { name: /^apri.*menu/i });
const chiudi = (page: Page) => page.getByRole('button', { name: /^chiudi.*menu/i });

/** Una voce del menu: lo stesso collegamento può stare anche nella pagina e nel piè di pagina. */
const voceMenu = (page: Page, name: string) => page.locator('a:not(main a, footer a)').and(page.getByRole('link', { name, exact: true }));

test.describe('computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const { voce, percorso } of VOCI) {
    test(`«${voce}» apre la sua pagina ed è la sola voce attiva`, async ({ page }) => {
      await page.goto(percorso === '/' ? '/prezzi/' : '/');
      await page.locator('header').getByRole('link', { name: voce, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`:\\d+${percorso}$`));
      const titolo = page.locator('h1');
      await expect(titolo).toBeInViewport();
      // La barra non copre il titolo.
      await expect
        .poll(() =>
          titolo.evaluate((t) => {
            const r = t.getBoundingClientRect();
            const sopra = document.elementFromPoint(r.x + 4, r.y + 4);
            return !!sopra && !sopra.closest('header');
          }),
        )
        .toBe(true);
      await expect(page.locator('header [aria-current]')).toHaveText([voce]);
      await expect(page.locator('header [aria-current]')).toHaveAttribute('aria-current', 'page');
    });
  }

  test('fuori dalle cinque pagine nessuna voce è attiva', async ({ page }) => {
    for (const percorso of PAGINE.filter((p) => !VOCI.some((v) => v.percorso === p))) {
      await page.goto(percorso);
      await expect(page.locator('header [aria-current]'), percorso).toHaveCount(0);
    }
  });

  test('«Richiedi una demo» apre la pagina del modulo', async ({ page }) => {
    await page.goto('/');
    await page.locator('main').getByRole('link', { name: 'Richiedi una demo' }).first().click();
    await expect(page).toHaveURL(/\/richiedi-demo\/$/);
    await expect(page.locator('form')).toBeVisible();
  });

  for (const percorso of VOCI.map((v) => v.percorso)) {
    test(`${percorso}: con la tastiera si attraversa la pagina e il focus si vede sempre`, async ({ page, browserName }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(percorso);
      await page.keyboard.press(tab(browserName));
      await expect(page.getByRole('link', { name: 'Vai al contenuto' })).toBeFocused();
      const difetti: string[] = [];
      for (let i = 0; i < 80; i++) {
        const e = await page.evaluate(() => {
          const a = document.activeElement!;
          // Un campo nascosto dentro la sua etichetta mostra il contorno sull'etichetta.
          const s = getComputedStyle(a.matches('input[type=radio]') ? (a.closest('label') ?? a) : a);
          return {
            fine: a === document.body,
            nome: (a.textContent?.trim() || a.ariaLabel || a.closest('label')?.textContent?.trim() || a.tagName).slice(0, 40),
            contorno: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
          };
        });
        if (e.fine) break;
        if (!e.contorno) difetti.push(`senza contorno: ${e.nome}`);
        if (!(await focusVisibile(page))) difetti.push(`coperto: ${e.nome}`);
        await page.keyboard.press(tab(browserName));
      }
      expect([...new Set(difetti)]).toEqual([]);
    });

    test(`${percorso}: un solo pulsante primario in vista per schermata`, async ({ page }) => {
      await page.goto(percorso);
      const primari = () =>
        page.evaluate(() => {
          // Il blu dei pulsanti primari, com'è definito nel sito.
          const campione = document.body.appendChild(document.createElement('i'));
          campione.style.color = 'var(--primario)';
          const primario = getComputedStyle(campione).color;
          campione.remove();
          return [...document.querySelectorAll('a,button')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              const s = getComputedStyle(e);
              const blu = s.backgroundColor === primario || s.backgroundImage.includes(primario);
              return blu && s.visibility !== 'hidden' && r.width > 0 && r.top < innerHeight && r.bottom > 0;
            })
            .map((e) => e.textContent?.trim());
        });
      const alto = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < alto; y += 600) {
        await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y);
        await expect.poll(async () => (await primari()).length, { message: `a ${y}px` }).toBeLessThanOrEqual(1);
      }
    });
  }
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('il menu si apre e si chiude con X, Esc, tocco fuori e scelta di una voce', async ({ page }) => {
    const guai = osserva(page);
    await page.goto('/');
    const voce = voceMenu(page, 'Prezzi');
    await expect(voce).toBeHidden();

    await apri(page).click();
    await expect(voce).toBeVisible();
    await chiudi(page).click();
    await expect(voce).toBeHidden();

    await apri(page).click();
    await expect(voce).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(voce).toBeHidden();
    await expect(apri(page)).toBeFocused();

    await apri(page).click();
    await expect(voce).toBeVisible();
    await page.mouse.click(195, 820);
    await expect(voce).toBeHidden();

    await apri(page).click();
    await voce.click();
    await expect(voce).toBeHidden();
    await expect(page).toHaveURL(/\/prezzi\/$/);
    await expect(page.locator('h1')).toBeInViewport();
    await apri(page).click();
    await expect(voceMenu(page, 'Prezzi')).toHaveAttribute('aria-current', 'page');
    expect(guai).toEqual([]);
  });

  for (const indietro of [false, true]) {
    test(`menu da tastiera, Tab ${indietro ? 'indietro' : 'in avanti'}: il focus non resta mai coperto`, async ({ page, browserName }) => {
      await page.goto('/');
      await page.evaluate(() => scrollTo({ top: 250, behavior: 'instant' }));
      await apri(page).focus();
      await page.keyboard.press('Enter');
      await expect(voceMenu(page, 'Prezzi')).toBeVisible();
      for (let i = 1; i <= 10; i++) {
        await page.keyboard.press(tab(browserName, indietro));
        await expect.poll(() => focusVisibile(page), { message: `dopo ${i} pressioni` }).toBe(true);
      }
    });
  }

  for (const percorso of PAGINE.filter((p) => !['/richiedi-demo/', '/richiesta-ricevuta/'].includes(p))) {
    test(`«Richiedi una demo» è sempre a portata in ${percorso}`, async ({ page }) => {
      await page.goto(percorso);
      // Dove il pulsante della pagina è in vista, quello della barra può aspettare.
      const alto = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < alto; y += 700) {
        await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y);
        await expect
          .poll(
            () =>
              page.getByRole('link', { name: 'Richiedi una demo' }).evaluateAll((l) =>
                l.some((e) => {
                  const r = e.getBoundingClientRect();
                  return e.checkVisibility({ visibilityProperty: true }) && r.bottom > 0 && r.top < innerHeight;
                }),
              ),
            { message: `a ${y}px` },
          )
          .toBe(true);
      }
    });
  }

  test('il menu si chiude se lo schermo diventa largo', async ({ page }) => {
    await page.goto('/');
    await apri(page).click();
    await expect(chiudi(page)).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(chiudi(page)).toBeHidden();
  });

  test('su un telefono in orizzontale si raggiunge anche l’ultima voce', async ({ page }) => {
    await page.setViewportSize({ width: 740, height: 360 });
    await page.goto('/');
    await apri(page).click();
    const ultima = page.getByText('Accedi', { exact: true }).last();
    await ultima.scrollIntoViewIfNeeded();
    await expect(ultima).toBeInViewport({ ratio: 1 });
  });

  test('i bersagli al tocco sono alti almeno 48 px', async ({ page }) => {
    const piccoli: string[] = [];
    for (const percorso of PAGINE) {
      await page.goto(percorso);
      piccoli.push(
        ...(await page.evaluate(() =>
          [...document.querySelectorAll('a[href],button,summary,select,textarea,input:not([type=hidden]):not([type=checkbox])')]
            .filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('[aria-hidden=true]'))
            // I collegamenti dentro una frase sono esclusi, come nelle WCAG.
            .filter((e) => !(e.matches('a') && getComputedStyle(e).display === 'inline'))
            .map((e) => ({ n: (e.textContent?.trim() || e.ariaLabel || e.getAttribute('name') || '').slice(0, 30), h: (e.matches('input[type=radio]') ? (e.closest('label') ?? e) : e).getBoundingClientRect().height }))
            .filter((x) => x.h > 0 && x.h < 47.5)
            .map((x) => `${location.pathname} ${x.n}: ${Math.round(x.h)}px`),
        )),
      );
    }
    expect([...new Set(piccoli)]).toEqual([]);
  });
});
