/**
 * /servizi/: presentazione in sei scene che parte al primo scroll e va da sola fino all'invito, in circa 40 secondi.
 * Mentre corre, rotella, dito e tasti di scorrimento non hanno effetto; «Salta» ed Esc portano all'invito.
 * Alla fine, dopo «Salta» e dopo Esc la pagina si scorre a mano: non deve mai restare bloccata.
 */
import type { Page } from '@playwright/test';
import { servizi } from '../../src/content/servizi';
import { expect, focusVisibile, osserva, tab, test } from './aiuti';

const PAGINA = '/servizi/';
/** Durata prevista, dai tempi delle scene. Quella misurata può allungarsi su un computer lento: l'attesa di un fotogramma non si recupera. */
const PREVISTA = { minima: 35_000, massima: 45_000 };
// WebKit di prova disegna senza scheda grafica, a 5-10 fotogrammi al secondo: qui non dice quanto dura su Safari.
const MISURATA = { minima: 32_000, massima: (browser: string) => (browser === 'webkit' ? 90_000 : 60_000) };
/** In un secondo la presentazione avanza di circa 130 px: un gesto che passa ne sposta molti di più. */
const SALTO = 350;

const y = (page: Page) => page.evaluate(() => scrollY);
const salta = (page: Page) => page.locator('main').getByRole('link', { name: servizi.comandi.salta, exact: true });
const demo = (page: Page) => page.locator('main').getByRole('link', { name: 'Richiedi una demo', exact: true }).last();

async function spostamento(page: Page, ms: number) {
  const prima = await y(page);
  await page.waitForTimeout(ms);
  return (await y(page)) - prima;
}

/**
 * Finito lo scorrimento dolce (quello di «Salta» ed Esc dura più di un secondo), la pagina resta ferma.
 * Si contano i fotogrammi, non solo il tempo: WebKit di prova, sotto carico, ne disegna 4 al secondo
 * e tra l'uno e l'altro la pagina sembra ferma anche mentre scorre.
 */
async function resta(page: Page, ms = 4_000) {
  const ferma = await page.evaluate(
    () =>
      new Promise<boolean>((fatto) => {
        const inizio = performance.now();
        let prima = scrollY;
        let da = inizio;
        let fotogrammi = 0;
        const guarda = () => {
          const ora = performance.now();
          if (Math.abs(scrollY - prima) > 1) [prima, da, fotogrammi] = [scrollY, ora, 0];
          else fotogrammi++;
          if (fotogrammi >= 8 && ora - da >= 600) fatto(true);
          else if (ora - inizio > 12_000) fatto(false);
          else requestAnimationFrame(guarda);
        };
        requestAnimationFrame(guarda);
      }),
  );
  expect(ferma, 'la pagina non si ferma').toBe(true);
  expect(Math.abs(await spostamento(page, ms)), 'la pagina si muove da sola').toBeLessThanOrEqual(1);
}

/** Va avanti da sola, al suo passo. */
async function corre(page: Page) {
  await expect.poll(() => spostamento(page, 1_000), { message: 'non va avanti da sola', timeout: 12_000 }).toBeGreaterThan(5);
}

/** Il gesto non sposta la pagina, né avanti né indietro, e la presentazione continua. */
async function senzaEffetto(page: Page, gesto: () => Promise<unknown>) {
  const prima = await y(page);
  await gesto();
  await page.waitForTimeout(1_000);
  const dopo = (await y(page)) - prima;
  expect(dopo, 'è tornata indietro o si è fermata').toBeGreaterThan(0);
  expect(dopo, 'il gesto l’ha spinta avanti').toBeLessThan(SALTO);
  await corre(page);
}

/** La pagina è di chi guarda: si scorre nei due sensi e non riparte da sola. */
async function libera(page: Page) {
  await page.waitForTimeout(500);
  const qui = await y(page);
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, -700);
  await expect.poll(() => y(page), { message: 'verso l’alto è bloccata' }).toBeLessThan(qui - 300);
  await resta(page, 3_000);
  const su = await y(page);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => y(page), { message: 'verso il basso è bloccata' }).toBeGreaterThan(su + 100);
  await resta(page, 3_000);
}

/** Uno scroll solo, poi la pagina va avanti senza altri gesti. */
async function avvia(page: Page) {
  await page.goto(PAGINA);
  await page.waitForLoadState('load');
  expect(await spostamento(page, 1_500), 'si muove prima dello scroll').toBe(0);
  await page.mouse.move(300, 400);
  await page.mouse.wheel(0, 120);
  await corre(page);
}

test.describe('computer', () => {
  // Densità 1: il profilo Safari la raddoppia e, senza scheda grafica, WebKit non sta dietro al movimento.
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

  test('va da sola dal primo scroll all’invito in circa 40 secondi, con «Salta» sempre in vista', async ({ page, browserName }) => {
    test.setTimeout(180_000);
    const guai = osserva(page);
    await page.goto(PAGINA);
    await page.waitForLoadState('load');
    expect(await spostamento(page, 1_500), 'si muove prima dello scroll').toBe(0);
    await page.mouse.move(300, 400);
    const inizio = performance.now();
    await page.mouse.wheel(0, 120);
    const passate: number[] = [];
    const senzaSalta: number[] = [];
    let prima = 0;
    let indietro = 0;
    let ferma = 0;
    while (performance.now() - inizio < 100_000) {
      await page.waitForTimeout(250);
      // Tutto in una lettura sola: cercare gli elementi per nome a ogni giro rallenta WebKit fino a bloccarlo.
      const ora = await page.evaluate((nome) => {
        const s = [...document.querySelectorAll<HTMLAnchorElement>('main a')].find((a) => a.textContent?.trim() === nome);
        const r = s?.getBoundingClientRect();
        const sopra = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return {
          y: scrollY,
          scena: [...document.querySelectorAll('[data-scena]')].findIndex((e) => e.hasAttribute('data-attiva')),
          salta: !!s && !!sopra && s.contains(sopra) && r!.bottom <= innerHeight,
          // «Salta» può sparire quando l'invito sta entrando dal basso.
          invito: document.querySelector(s!.hash)!.closest('section')!.getBoundingClientRect().top < innerHeight * 1.1,
          arrivata: [...document.querySelectorAll('main a[href="/richiedi-demo/"]')].at(-1)!.getBoundingClientRect().bottom <= innerHeight,
        };
      }, servizi.comandi.salta);
      if (ora.y < prima - 2) indietro++;
      ferma = ora.arrivata && Math.abs(ora.y - prima) <= 1 ? ferma + 1 : 0;
      prima = ora.y;
      if (ora.scena >= 0 && ora.scena !== passate.at(-1)) passate.push(ora.scena);
      if (!ora.salta && !ora.invito) senzaSalta.push(ora.y);
      if (ferma >= 3) break;
    }
    const durata = performance.now() - inizio - 750;
    test.info().annotations.push({ type: 'da guardare', description: `/servizi/ dura ${(durata / 1000).toFixed(1)} s (${browserName})` });
    await expect(demo(page)).toBeInViewport({ ratio: 1 });
    expect(passate, 'scene passate, in ordine').toEqual([0, 1, 2, 3, 4, 5]);
    expect(indietro, 'salti all’indietro').toBe(0);
    expect(senzaSalta, '«Salta» non si vede a queste altezze').toEqual([]);
    expect(durata).toBeGreaterThan(MISURATA.minima);
    expect(durata).toBeLessThan(MISURATA.massima(browserName));
    await resta(page);
    await libera(page);
    expect(guai).toEqual([]);
  });

  test('i tempi delle scene fanno circa 40 secondi, su computer e su telefono', async ({ page }) => {
    await page.goto(PAGINA);
    for (const tipo of ['computer', 'telefono']) {
      const scene = await page.evaluate(
        (t) =>
          [...document.querySelectorAll('[data-scena]')].map((s) => {
            const q = s.querySelector<HTMLElement>(`[data-tipo=${t}]`) ?? s.querySelector<HTMLElement>('[data-tipo=telefono]')!;
            return (JSON.parse(q.dataset.tempi!) as { durata: number }[]).reduce((a, x) => a + x.durata, 0);
          }),
        tipo,
      );
      expect(scene).toHaveLength(6);
      const totale = scene.reduce((a, b) => a + b, 0);
      expect(totale, tipo).toBeGreaterThan(PREVISTA.minima);
      expect(totale, tipo).toBeLessThan(PREVISTA.massima);
    }
  });

  test('se lo script non arriva, le sei scene si leggono lo stesso', async ({ page }) => {
    await page.route(/\/_astro\/.*\.js$/, (r) => r.abort());
    await page.goto(PAGINA);
    await leggibili(page);
  });

  test('con il testo al 200% ogni scena si legge per intero', async ({ page }) => {
    await page.goto(PAGINA);
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(500);
    const viste = new Set<number>();
    const alto = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let v = 0; v < alto; v += 300) {
      await page.evaluate((a) => scrollTo({ top: a, behavior: 'instant' }), v);
      await page.waitForTimeout(1_300); // il cambio di scena dura poco più di un secondo
      const r = await page.evaluate(() => {
        const i = [...document.querySelectorAll('[data-scena]')].findIndex((e) => e.hasAttribute('data-attiva'));
        const scena = document.querySelector('[data-scena][data-attiva]');
        // L'ultima scena sale insieme alla pagina quando arriva l'invito: lì non conta.
        const sezione = scena?.closest('section')?.getBoundingClientRect();
        if (!scena || !sezione || sezione.bottom < innerHeight - 1) return { i: -1, tagliato: false };
        const righe = [...scena.querySelectorAll('h2, p')].map((e) => e.getBoundingClientRect());
        const barra = document.querySelector('header nav')!.getBoundingClientRect();
        return { i, tagliato: Math.min(...righe.map((r) => r.top)) < barra.bottom || Math.max(...righe.map((r) => r.bottom)) > innerHeight };
      });
      if (r.i >= 0) viste.add(r.i);
      expect(r.tagliato, `scena ${r.i + 1}: testo coperto`).toBe(false);
    }
    // Nessuna scena attiva: stanno una sotto l'altra, e si controllano così.
    if (!viste.size) return leggibili(page);
    expect(viste.size).toBe(6);
  });

  test('un solo comando, «Salta»: niente barre di avanzamento, Avvia, Pausa o Riprendi', async ({ page }) => {
    await page.goto(PAGINA);
    const sezione = page.locator('main section').filter({ has: page.locator('[data-scena]') });
    await expect(sezione.locator('a, button, input, [role=button]')).toHaveCount(1);
    await expect(salta(page)).toBeInViewport({ ratio: 1 });
    await expect(sezione.locator('progress, [role=progressbar]')).toHaveCount(0);
    expect((await salta(page).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  });

  test('mentre corre la rotella non ha effetto, in nessuna direzione', async ({ page }) => {
    await avvia(page);
    await senzaEffetto(page, () => page.mouse.wheel(0, -600));
    await senzaEffetto(page, () => page.mouse.wheel(0, 900));
  });

  test('mentre corre i tasti di scorrimento non hanno effetto', async ({ page }) => {
    test.setTimeout(90_000);
    await avvia(page);
    for (const tasto of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Space', 'Shift+Space', 'Home', 'End']) {
      await test.step(tasto, () => senzaEffetto(page, () => page.keyboard.press(tasto)));
    }
  });

  for (const tasto of ['ArrowDown', 'PageDown', 'Space']) {
    test(`parte anche dalla tastiera con ${tasto}`, async ({ page }) => {
      await page.goto(PAGINA);
      await page.waitForLoadState('load');
      await page.keyboard.press(tasto);
      await corre(page);
    });
  }

  for (const modo of ['mouse', 'tastiera', 'Esc'] as const) {
    test(`con ${modo} si salta all’invito e la pagina torna libera`, async ({ page }) => {
      await avvia(page);
      if (modo === 'mouse') await salta(page).click();
      else if (modo === 'Esc') await page.keyboard.press('Escape');
      else {
        await salta(page).focus();
        expect(await focusVisibile(page)).toBe(true);
        await page.keyboard.press('Enter');
        // Chi usa la tastiera riparte da lì, non dall'inizio della pagina.
        await expect(demo(page)).toBeFocused();
      }
      await expect(demo(page)).toBeInViewport({ ratio: 1 });
      await resta(page);
      await libera(page);
    });
  }

  test('«Salta» funziona anche prima che parta', async ({ page }) => {
    await page.goto(PAGINA);
    await salta(page).click();
    await expect(demo(page)).toBeInViewport({ ratio: 1 });
    await libera(page);
  });

  test('tornati in cima, un nuovo scroll in giù la fa ripartire', async ({ page }) => {
    await avvia(page);
    await page.keyboard.press('Escape');
    await resta(page, 1_000);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await resta(page, 2_000);
    await page.mouse.wheel(0, 120);
    await corre(page);
  });

  test('Tab non resta mai bloccato: si arriva all’invito e la pagina torna libera', async ({ page, browserName }) => {
    await avvia(page);
    for (let i = 0; i < 25 && !(await demo(page).evaluate((e) => e === document.activeElement)); i++) {
      await page.keyboard.press(tab(browserName));
      await expect.poll(() => focusVisibile(page), { message: `focus coperto dopo ${i + 1} Tab` }).toBe(true);
    }
    await expect(demo(page)).toBeFocused();
    await expect(demo(page)).toBeInViewport({ ratio: 1 });
    await resta(page);
    await libera(page);
  });

  test('mentre corre la barra del sito funziona e Ctrl + rotella resta al browser', async ({ page }) => {
    await avvia(page);
    const trattenuto = page.evaluate(
      () => new Promise((r) => addEventListener('wheel', (e) => setTimeout(() => r(e.defaultPrevented)), { once: true, passive: true })),
    );
    await page.evaluate(() => dispatchEvent(new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, cancelable: true, bubbles: true })));
    expect(await trattenuto, 'lo zoom con la rotella è bloccato').toBe(false);
    await corre(page);
    await page.locator('header').getByRole('link', { name: 'Prezzi', exact: true }).click();
    await expect(page).toHaveURL(/\/prezzi\/$/);
  });

  test('chi arriva già a metà pagina la trova libera', async ({ page }) => {
    await page.goto(PAGINA);
    const ancora = await salta(page).getAttribute('href');
    await page.goto('/prezzi/');
    await page.goto(`${PAGINA}${ancora}`);
    // Lo scorrimento dolce del browser deve finire.
    await expect.poll(() => spostamento(page, 1_000), { timeout: 12_000 }).toBe(0);
    expect(await y(page)).toBeGreaterThan(1_000);
    await resta(page);
    await libera(page);
  });

  // Nel browser di prova una scheda non va mai davvero in secondo piano: si simula il segnale che la pagina riceve.
  test('scheda nascosta: si sospende, poi riprende da sola e senza salti', async ({ page }) => {
    await avvia(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await resta(page);
    const prima = await y(page);
    await page.evaluate(() => {
      delete (document as { hidden?: boolean }).hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(500);
    expect((await y(page)) - prima, 'ha contato il tempo da nascosta').toBeLessThan(SALTO);
    await corre(page);
  });

  test('i testi entrano dal basso, escono verso l’alto e non si sovrappongono mai', async ({ page }) => {
    test.setTimeout(90_000);
    await avvia(page);
    const r = await page.evaluate(async () => {
      const testi = [...document.querySelectorAll<HTMLElement>('[data-scena]')];
      const storia = testi.map(() => [] as { o: number; top: number }[]);
      const sovrapposti: string[] = [];
      const fine = performance.now() + 22_000;
      while (performance.now() < fine) {
        await new Promise((f) => requestAnimationFrame(f));
        // Le righe di testo, non i riquadri: titolo e paragrafo possono muoversi ciascuno per conto suo.
        const righe: { scena: number; q: DOMRect }[] = [];
        testi.forEach((t, i) => {
          for (const e of t.querySelectorAll<HTMLElement>('h2, p')) {
            let o = 1;
            for (let p: Element | null = e; p; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity);
            const q = e.getBoundingClientRect();
            if (e.matches('h2') && o > 0.02 && o < 1.01) storia[i]!.push({ o, top: q.top });
            if (o > 0.25) righe.push({ scena: i, q });
          }
        });
        for (const a of righe) for (const b of righe) {
          if (a.scena < b.scena && a.q.top < b.q.bottom - 2 && b.q.top < a.q.bottom - 2) sovrapposti.push(`scene ${a.scena + 1} e ${b.scena + 1}`);
        }
      }
      return { sovrapposti: [...new Set(sovrapposti)], storia: storia.map((s) => ({ n: s.length, prima: s[0], piena: s.find((x) => x.o > 0.98), ultima: s.at(-1) })) };
    });
    expect(r.sovrapposti).toEqual([]);
    const [, seconda, terza] = r.storia;
    for (const s of [seconda!, terza!]) {
      expect(s.piena, 'il testo non diventa mai pieno').toBeTruthy();
      expect(s.prima!.top, 'non entra dal basso').toBeGreaterThan(s.piena!.top + 2);
    }
    expect(seconda!.ultima!.top, 'non esce verso l’alto').toBeLessThan(seconda!.piena!.top - 2);
  });
});

test.describe('telefono', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 });

  test('il dito la fa partire e, mentre corre, non la sposta', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'solo in Chromium si può trascinare davvero un dito');
    await page.goto(PAGINA);
    await page.waitForLoadState('load');
    const cdp = await page.context().newCDPSession(page);
    const trascina = async (da: number, a: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: da }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: da + ((a - da) * i) / 8 }] });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await trascina(600, 450);
    await corre(page);
    await senzaEffetto(page, () => trascina(300, 650));
    await senzaEffetto(page, () => trascina(650, 250));
    await salta(page).tap();
    await expect(demo(page)).toBeInViewport({ ratio: 1 });
    await resta(page);
    const qui = await y(page);
    await trascina(300, 700);
    await expect.poll(() => y(page), { message: 'dopo «Salta» il dito è bloccato' }).toBeLessThan(qui - 100);
  });

  test('mentre corre il menu si apre, Esc chiude solo lui e una voce cambia pagina', async ({ page }) => {
    await avvia(page);
    await page.getByRole('button', { name: /^apri.*menu/i }).click();
    const voce = page.locator('[popover]').getByRole('link', { name: 'Prezzi', exact: true });
    await expect(voce).toBeVisible();
    const prima = await y(page);
    await page.keyboard.press('Escape');
    await expect(voce).toBeHidden();
    expect((await y(page)) - prima, 'Esc sul menu ha anche saltato la presentazione').toBeLessThan(SALTO);
    await page.getByRole('button', { name: /^apri.*menu/i }).click();
    await voce.click();
    await expect(page).toHaveURL(/\/prezzi\/$/);
  });

  test('«Salta» si vede ed è alto almeno 48 px', async ({ page }) => {
    await avvia(page);
    await expect(salta(page)).toBeInViewport({ ratio: 1 });
    expect((await salta(page).boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
  });
});

/** Sei scene con titolo e testo che si leggono, senza bisogno di muovere niente. */
async function leggibili(page: Page) {
  const scene = page.locator('[data-scena]');
  await expect(scene).toHaveCount(6);
  for (let i = 0; i < 6; i++) {
    const s = scene.nth(i);
    await s.scrollIntoViewIfNeeded();
    await expect(s.getByRole('heading').first()).toBeVisible();
    const guasti = await s.evaluate((e) => {
      const r: string[] = [];
      for (const t of e.querySelectorAll('h2,h3,p,li,[role=img]')) {
        if (t.closest('[aria-hidden=true]')) continue;
        let o = 1;
        for (let p: Element | null = t; p; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity);
        if (!t.checkVisibility({ visibilityProperty: true }) || o < 0.99) r.push(`${t.tagName} «${(t.textContent || t.ariaLabel || '').trim().slice(0, 40)}» opacità ${o}`);
      }
      // La schermata: almeno un'immagine caricata e visibile.
      const vede = [...e.querySelectorAll('img')].some((m) => {
        let o = 1;
        for (let p: Element | null = m; p; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity);
        return m.checkVisibility({ visibilityProperty: true }) && o > 0.99 && m.getBoundingClientRect().width > 100;
      });
      if (!vede) r.push('nessuna schermata visibile');
      return r;
    });
    expect(guasti, `scena ${i + 1}`).toEqual([]);
    expect((await s.innerText()).trim().length, `testo della scena ${i + 1}`).toBeGreaterThan(40);
  }
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width} px`, () => {
    test('con meno movimento: sei scene leggibili, niente scorrimento automatico, pagina libera', async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(PAGINA);
      await page.mouse.move(195, 400);
      await page.mouse.wheel(0, 900);
      await resta(page, 5_000);
      await libera(page);
      await leggibili(page);
    });

    test.describe('senza JavaScript', () => {
      test.use({ javaScriptEnabled: false, viewport });

      test('sei scene leggibili, e «Salta» porta all’invito', async ({ page }) => {
        await page.goto(PAGINA);
        await leggibili(page);
        await salta(page).click();
        await expect(demo(page)).toBeInViewport();
      });
    });
  });
}

test.describe('quando lo spazio non basta: scene una sotto l’altra, ferme e leggibili', () => {
  for (const [nome, viewport, testo] of [
    ['telefono in orizzontale', { width: 844, height: 390 }, 100],
    ['testo al 200% su telefono', { width: 390, height: 844 }, 200],
  ] as const) {
    test(nome, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(PAGINA);
      await page.evaluate((t) => (document.documentElement.style.fontSize = `${t}%`), testo);
      await page.waitForTimeout(500);
      await page.mouse.move(195, 200);
      await page.mouse.wheel(0, 900);
      await resta(page);
      await libera(page);
      await leggibili(page);
    });
  }
});
