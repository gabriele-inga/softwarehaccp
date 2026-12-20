import type { Page } from '@playwright/test';
import { expect, osserva, scorri, test } from './aiuti';
import { LARGHEZZE, PAGINA_ASSENTE, PAGINE, SITO } from './indirizzi';

const TUTTE = [...PAGINE, PAGINA_ASSENTE];

for (const percorso of TUTTE) {
  test.describe(percorso, () => {
    test('si apre, console pulita, niente da altri siti, nessun cookie', async ({ page, context }) => {
      const guai = osserva(page);
      const risposta = await page.goto(percorso);
      expect(risposta?.status()).toBe(percorso === PAGINA_ASSENTE ? 404 : 200);
      await scorri(page);
      await page.waitForLoadState('networkidle');
      expect(guai).toEqual([]);
      expect(await context.cookies()).toEqual([]);
      const rotte = await page.evaluate(() =>
        [...document.images].filter((i) => i.checkVisibility() && i.complete && !i.naturalWidth).map((i) => i.currentSrc),
      );
      expect(rotte, 'immagini rotte').toEqual([]);
    });

    test('ha lingua, titolo, descrizione, un solo H1, testi alternativi ed etichette', async ({ page }) => {
      await page.goto(percorso);
      await expect(page.locator('html')).toHaveAttribute('lang', 'it');
      await expect(page).toHaveTitle(/veloCCP/);
      await expect(page.locator('h1')).toHaveCount(1);
      if (percorso !== PAGINA_ASSENTE && percorso !== '/richiesta-ricevuta/') {
        expect((await page.locator('meta[name=description]').getAttribute('content'))?.length).toBeGreaterThan(40);
      }
      const difetti = await page.evaluate(() => {
        const r: string[] = [];
        for (const i of document.images) if (!i.hasAttribute('alt')) r.push(`immagine senza alt: ${i.currentSrc}`);
        for (const c of document.querySelectorAll<HTMLInputElement>('input:not([type=hidden]),select,textarea')) {
          if (!c.labels?.length && !c.ariaLabel && !c.getAttribute('aria-labelledby')) r.push(`campo senza etichetta: ${c.name}`);
        }
        const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
        for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) r.push(`id ripetuto: ${id}`);
        return r;
      });
      expect(difetti).toEqual([]);
    });

    for (const testo of [100, 200]) {
      test(`nessuno sbordo alle sette larghezze, testo al ${testo}%`, async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 800 });
        await page.goto(percorso);
        await page.evaluate((t) => (document.documentElement.style.fontSize = `${t}%`), testo);
        await page.evaluate(() => document.fonts.ready);
        const difetti: string[] = [];
        for (const width of LARGHEZZE) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          for (const d of await sbordi(page)) difetti.push(`${width}px: ${d}`);
        }
        expect(difetti).toEqual([]);
      });
    }
  });
}

for (const percorso of PAGINE) {
  for (const width of [390, 1440]) {
    test(`${percorso} a ${width} px: le immagini hanno già il loro spazio, la pagina non si allunga quando arrivano`, async ({ page }) => {
      let arrivano = () => {};
      const attesa = new Promise<void>((r) => (arrivano = r));
      await page.route(/\.(avif|webp|png|jpe?g)(\?|$)/, async (r) => {
        await attesa;
        await r.continue().catch(() => {});
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 800 });
      await page.goto(percorso, { waitUntil: 'domcontentloaded' });
      const alta = () => page.evaluate(() => document.documentElement.scrollHeight);
      // Non `fonts.ready`: in WebKit aspetta anche le immagini trattenute.
      await page.waitForTimeout(800);
      const prima = await alta();
      arrivano();
      await scorri(page);
      await page.waitForLoadState('networkidle');
      expect(Math.abs((await alta()) - prima), 'la pagina cambia altezza').toBeLessThanOrEqual(4);
    });
  }
}

/** Scorrimento di lato, e testi o comandi che finiscono fuori anche quando la pagina li taglia. */
const sbordi = (page: Page) =>
  page.evaluate(() => {
    const largo = document.documentElement.clientWidth;
    const r: string[] = [];
    const eccesso = document.documentElement.scrollWidth - largo;
    if (eccesso > 0) r.push(`la pagina scorre di lato di ${eccesso}px`);
    const escluso = (e: Element) => {
      if (e.closest('[aria-hidden=true],[role=img],script,style')) return true;
      for (let p: Element | null = e; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true;
      }
      return false;
    };
    for (const e of document.querySelectorAll('body *')) {
      const conTesto = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!conTesto && !e.matches('a,button,input,select,textarea,img')) continue;
      if (!e.checkVisibility({ visibilityProperty: true }) || escluso(e)) continue;
      const misura = document.createRange();
      misura.selectNodeContents(e);
      const a = e.getBoundingClientRect();
      const b = misura.getBoundingClientRect();
      if (!a.width || !a.height) continue;
      const destra = Math.max(a.right, b.right);
      const sinistra = Math.min(a.left, b.width ? b.left : a.left);
      if (destra > largo + 1 || sinistra < -1) {
        r.push(`fuori dallo schermo: ${e.tagName.toLowerCase()} «${(e.textContent ?? '').trim().slice(0, 40)}»`);
      }
    }
    return r;
  });

test('ogni collegamento interno porta a una pagina e a un punto che esistono', async ({ page, request }) => {
  test.setTimeout(90_000);
  const daVedere = [...TUTTE];
  const viste = new Set<string>();
  const ids = new Map<string, Set<string>>();
  const ancore: { da: string; a: string; id: string }[] = [];
  const guai: string[] = [];
  while (daVedere.length) {
    const percorso = daVedere.shift()!;
    if (viste.has(percorso)) continue;
    viste.add(percorso);
    await page.goto(percorso);
    const d = await page.evaluate(() => ({
      ids: [...document.querySelectorAll('[id]')].map((e) => e.id),
      link: [...document.querySelectorAll('a')].map((a) => ({
        testo: (a.textContent?.trim() || a.ariaLabel || '').slice(0, 40),
        grezzo: a.getAttribute('href'),
        href: a.href,
        azione: a.getAttribute('target'),
        rel: a.rel,
      })),
    }));
    ids.set(percorso, new Set(d.ids));
    for (const l of d.link) {
      if (!l.grezzo || l.grezzo.includes('DA DEFINIRE') || decodeURI(l.href).includes('DA DEFINIRE')) {
        test.info().annotations.push({ type: 'da completare', description: `«${l.testo}» non ha ancora un indirizzo` });
        continue;
      }
      if (l.grezzo === '#') guai.push(`${percorso}: «${l.testo}» porta a «#»`);
      if (/^(mailto|tel):/.test(l.href)) continue;
      const u = new URL(l.href);
      if (u.origin !== SITO) {
        test.info().annotations.push({ type: 'da guardare', description: `collegamento esterno: ${l.href}` });
        continue;
      }
      if (u.hash) ancore.push({ da: percorso, a: u.pathname, id: decodeURIComponent(u.hash.slice(1)) });
      if (viste.has(u.pathname) || daVedere.includes(u.pathname)) continue;
      const risposta = await request.get(u.pathname);
      if (risposta.status() >= 400) guai.push(`${percorso}: «${l.testo}» → ${u.pathname} risponde ${risposta.status()}`);
      else if (/html/.test(risposta.headers()['content-type'] ?? '')) {
        guai.push(`${u.pathname} non è tra le pagine provate: aggiungila in tests/sito/indirizzi.ts`);
        daVedere.push(u.pathname);
      }
    }
  }
  for (const a of ancore) if (!ids.get(a.a)?.has(a.id)) guai.push(`${a.da}: manca il punto ${a.a}#${a.id}`);
  expect([...new Set(guai)]).toEqual([]);
});

test('la pagina di conferma non va nei motori di ricerca', async ({ page }) => {
  await page.goto('/richiesta-ricevuta/');
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
});
