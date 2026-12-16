/**
 * E2E (F-088): audit di accessibilità e usabilità mobile sulle pagine principali, nel browser
 * vero (stili applicati: il contrasto si misura davvero, a differenza di jsdom).
 * - axe-core (WCAG 2.1 A/AA): nessuna violazione serious/critical;
 * - su mobile, controlli toccabili di almeno 48 px (token `tocco`), tranne i link dentro il testo;
 * - da tastiera: link "Vai al contenuto" per primo, focus visibile, form compilabile senza mouse.
 * F-247: l'audit gira nel tema chiaro e nel tema scuro (preferenza "Come il sistema", con lo
 * schema di colori del browser emulato), così axe misura il contrasto di entrambi.
 */
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');

interface Violazione {
  id: string;
  impact: string | null;
  help: string;
  nodes: { target: string[] }[];
}

async function accedi(page: Page, email: string) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
}

async function pronta(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
}

async function violazioniAxe(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  const v = await page.evaluate(async () => {
    const axe = (
      window as unknown as {
        axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Violazione[] }> };
      }
    ).axe;
    const r = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return r.violations;
  });
  return v
    .filter((x) => x.impact === 'serious' || x.impact === 'critical')
    .map(
      (x) =>
        `${x.id} (${x.help}): ${x.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 5)
          .join(', ')}`,
    );
}

/** Controlli toccabili più bassi o stretti di 48 px (esclusi i link dentro un testo). */
async function bersagliPiccoli(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const MINIMO = 47.5;
    const piccoli: string[] = [];
    const sel =
      'a[href], button, select, textarea, input:not([type=hidden]), [role=button], summary';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const stile = getComputedStyle(el);
      if (stile.visibility === 'hidden') continue;
      // Link nel testo (WCAG 2.5.8, eccezione "inline"): il blocco che lo contiene ha altro testo.
      if (el.tagName === 'A' && stile.display === 'inline') continue;
      // Caselle e radio: conta l'etichetta che le avvolge.
      let bersaglio: Element = el;
      if (el instanceof HTMLInputElement && ['checkbox', 'radio', 'file'].includes(el.type)) {
        bersaglio = el.closest('label') ?? el;
      }
      if (el.classList.contains('sr-only')) continue;
      const b = bersaglio.getBoundingClientRect();
      if (b.height < MINIMO || b.width < MINIMO) {
        const nome = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40);
        piccoli.push(
          `${el.tagName.toLowerCase()} "${nome}" ${String(Math.round(b.width))}×${String(Math.round(b.height))}`,
        );
      }
    }
    return piccoli;
  });
}

const TEMA = { light: 'chiaro', dark: 'scuro' } as const;

for (const schema of ['light', 'dark'] as const) {
  test.describe(`tema ${TEMA[schema]}`, () => {
    test.use({ colorScheme: schema });

    test('Accessibilità: axe e bersagli toccabili sulle pagine principali', async ({
      page,
    }, info) => {
      // F-247: il tema scelto dallo script iniziale corrisponde allo schema emulato.
      await page.goto('/accedi');
      await expect(page.locator('html')).toHaveAttribute('data-tema', TEMA[schema]);

      test.setTimeout(180_000);
      const demo = datiDemo();
      const t = `/t/${demo.tenantId}`;
      const problemi: Record<string, string[]> = {};
      const controlla = async (nome: string) => {
        const axe = await violazioniAxe(page);
        const piccoli = info.project.name === 'mobile' ? await bersagliPiccoli(page) : [];
        if (axe.length + piccoli.length > 0) problemi[nome] = [...axe, ...piccoli];
      };

      for (const url of ['/accedi', '/registrati', '/privacy']) {
        await pronta(page, url);
        await controlla(url);
      }
      await accedi(page, 'giulia@esempio.it');
      for (const p of [
        '',
        '/registri',
        '/nc',
        '/documenti',
        '/pulizie',
        '/altro',
        '/calendario',
        '/report',
        '/lotti',
        '/preparazioni', // F-270
        '/lotti-produzione', // F-270
        '/tracciabilita',
        '/sincronizzazione',
        '/impostazioni/punti-controllo',
        '/preparazione-controllo', // F-229
        '/procedure', // F-231
        '/documenti/manuale/autocontrollo', // F-210
        '/cultura', // F-233
      ]) {
        await pronta(page, `${t}${p}`);
        await controlla(p || '/oggi');
      }
      // F-270: le finestre sopra la pagina; il profilo ha anche la scelta del tema (F-247).
      for (const finestra of ['profilo', 'crea-azienda', 'termini']) {
        await page.goto(`${t}/altro?finestra=${finestra}`);
        const dialogo = page.getByTestId('finestra');
        await expect(dialogo.getByRole('heading', { level: 1 })).toBeVisible();
        await page.waitForLoadState('networkidle');
        await controlla(`finestra ${finestra}`);
        const indice = dialogo.getByRole('navigation', { name: 'Sezioni del profilo' });
        for (const voce of await indice.getByRole('button').all()) {
          await voce.click();
          await controlla(`finestra ${finestra}, ${(await voce.textContent()) ?? ''}`);
        }
      }
      await pronta(page, `${t}/nc`);
      await page.getByRole('link', { name: /Guarnizione del frigo latticini/ }).click();
      await expect(page.getByRole('heading', { level: 1, name: /^NC-/ })).toBeVisible();
      await page.waitForLoadState('networkidle');
      await controlla('/nc/:id');

      await page.context().clearCookies();
      await accedi(page, 'ahmed@esempio.it');
      await page
        .getByRole('region', { name: /A evento/ })
        .getByRole('link', { name: 'Registra Ricevimento merci' })
        .click();
      await expect(
        page.getByRole('heading', { level: 1, name: 'Ricevimento merci' }),
      ).toBeVisible();
      await controlla('/compila (ricevimento)');

      expect(problemi).toEqual({});
    });

    // F-270: un test a parte, così ogni area aggiunge le sue pagine senza allungare quello sopra.
    test('Accessibilità: axe e bersagli toccabili sulle pagine a elenco', async ({
      page,
    }, info) => {
      test.setTimeout(240_000);
      const t = `/t/${datiDemo().tenantId}`;
      const problemi: Record<string, string[]> = {};
      await accedi(page, 'marco@esempio.it');
      for (const p of [
        // Piano e documenti
        '/piano',
        '/riferimenti',
        '/documenti/manuale',
        '/documenti/modelli',
        '/formazione',
        // Verifiche e manutenzioni
        '/verifiche',
        '/analisi',
        '/impostazioni/attrezzature',
        '/impostazioni/strumenti',
        '/esportazioni',
        '/audit',
        // Oggi
        '/emergenze',
        '/pulizie/storico',
        // Produzione e lotti
        '/spedizioni',
        '/spedizioni/clienti',
        '/ddt',
        '/impostazioni/materie-prime',
        '/food-cost',
        '/tracciabilita/clienti',
        '/richiami',
        '/cruscotto-produzione',
        '/statistiche',
        '/codici-lotto',
        // Prodotti ed etichette
        '/impostazioni/ricette',
        '/impostazioni/schede-materie',
        '/allergeni',
        '/allergeni?vista=menu',
        '/contaminazione',
        '/etichette-interne',
        '/giacenze',
      ]) {
        await pronta(page, `${t}${p}`);
        const axe = await violazioniAxe(page);
        const piccoli = info.project.name === 'mobile' ? await bersagliPiccoli(page) : [];
        if (axe.length + piccoli.length > 0) problemi[p] = [...axe, ...piccoli];
      }
      expect(problemi).toEqual({});
    });

    test('Accessibilità: axe e bersagli toccabili sulle pagine di dettaglio', async ({
      page,
    }, info) => {
      test.setTimeout(240_000);
      const t = `/t/${datiDemo().tenantId}`;
      const problemi: Record<string, string[]> = {};
      await accedi(page, 'marco@esempio.it');
      for (const [elenco, voce] of [
        ['/impostazioni/attrezzature', 'Frigo carni'],
        ['/impostazioni/strumenti', 'Termometro frigo latticini'],
        ['/analisi', 'Carne macinata'],
        ['/piano', 'Piano HACCP – Trattoria da Esempio'],
        ['/procedure', 'Gestione dei frigoriferi della cucina'],
        ['/verifiche', 'Igiene dei locali'],
      ] as const) {
        await pronta(page, `${t}${elenco}`);
        await page
          .getByRole('main')
          .getByRole('link', { name: new RegExp(voce) })
          .first()
          .click();
        await expect(page.getByRole('heading', { level: 1, name: new RegExp(voce) })).toBeVisible();
        await page.waitForLoadState('networkidle');
        const axe = await violazioniAxe(page);
        const piccoli = info.project.name === 'mobile' ? await bersagliPiccoli(page) : [];
        if (axe.length + piccoli.length > 0) problemi[voce] = [...axe, ...piccoli];
      }
      expect(problemi).toEqual({});
    });

    test('Accessibilità: axe e bersagli toccabili sulle impostazioni', async ({ page }, info) => {
      test.setTimeout(240_000);
      const t = `/t/${datiDemo().tenantId}`;
      const problemi: Record<string, string[]> = {};
      await accedi(page, 'marco@esempio.it');
      for (const p of [
        '/impostazioni/persone',
        '/impostazioni/sedi',
        '/impostazioni/dispositivi',
        '/impostazioni/piano-pulizie',
        '/impostazioni/fornitori',
        '/impostazioni/addetti',
        '/impostazioni/modelli',
        '/impostazioni/notifiche',
        '/impostazioni/dati-legali',
        '/impostazioni/conservazione',
        '/impostazioni/planimetrie',
        '/organigramma',
        '/personale/disponibilita',
      ]) {
        await pronta(page, `${t}${p}`);
        const axe = await violazioniAxe(page);
        const piccoli = info.project.name === 'mobile' ? await bersagliPiccoli(page) : [];
        if (axe.length + piccoli.length > 0) problemi[p] = [...axe, ...piccoli];
      }
      expect(problemi).toEqual({});
    });
  });
}

test('Tastiera: salto al contenuto, focus visibile e compilazione senza mouse', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'mobile', 'navigazione da tastiera: progetto desktop');
  await accedi(page, 'ahmed@esempio.it');
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  // Dopo un cambio di pagina nell'app il focus riparte dal contenuto della nuova pagina.
  await expect(page.locator('main')).toBeFocused();

  // A pagina appena caricata il primo Tab porta a "Vai al contenuto", visibile col focus.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  await page.keyboard.press('Tab');
  const salto = page.getByRole('link', { name: 'Vai al contenuto' });
  await expect(salto).toBeFocused();
  expect((await salto.boundingBox())?.width ?? 0).toBeGreaterThan(20);
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();

  // Lo stato non è mai solo un colore: ogni indicatore ha simbolo e testo.
  for (const indicatore of await page.locator('[data-stato]').all()) {
    expect((await indicatore.innerText()).trim().length).toBeGreaterThan(1);
  }

  // Un controllo si compila solo con la tastiera.
  const punto = page.getByRole('link', { name: 'Registra Ricevimento merci' });
  await punto.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Ricevimento merci' })).toBeVisible();
  const fornitore = page.getByLabel('Fornitore');
  await fornitore.focus();
  await fornitore.selectOption({ label: 'Ortofrutta Bianchi (demo)' });
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Prodotto', { exact: true })).toBeFocused();
  await page.keyboard.type('Tastiera');
  for (const domanda of [
    'Imballo integro',
    'Etichetta presente e leggibile',
    'Documento di trasporto presente',
  ]) {
    const si = page.getByRole('group', { name: domanda }).getByRole('button', { name: 'Sì' });
    await si.focus();
    // Il focus si vede (anello o contorno), non solo il cambio di colore.
    const anello = await si.evaluate((el) => {
      const s = getComputedStyle(el);
      return s.outlineStyle !== 'none' || s.boxShadow !== 'none';
    });
    expect(anello, domanda).toBe(true);
    await page.keyboard.press('Enter');
  }
  const conferma = page.getByRole('button', { name: 'Conferma' });
  await conferma.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Registrazione salvata: nei limiti.')).toBeVisible();
});
