/**
 * E2E (F-247): tema scuro. Con il sistema scuro l'app è scura da subito (anche prima di React);
 * la scelta nel profilo vince sul sistema e resta dopo il ricaricamento. Il contrasto si misura
 * con axe nel browser vero (stili applicati) sulle pagine principali, in tema scuro (solo le
 * regole sui colori: le altre sono di accessibilita.spec.ts, nel tema chiaro).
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
      // Le regole sui colori (il resto dell'accessibilità è in accessibilita.spec.ts).
      runOnly: { type: 'rule', values: ['color-contrast', 'link-in-text-block'] },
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

const temaRadice = (page: Page) => page.locator('html').getAttribute('data-tema');
const sfondo = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.describe('sistema scuro', () => {
  test.use({ colorScheme: 'dark' });

  test('Tema scuro: contrasto AA (axe) sulle pagine principali', async ({ page }) => {
    test.setTimeout(180_000);
    const t = `/t/${datiDemo().tenantId}`;
    const problemi: Record<string, string[]> = {};
    const controlla = async (nome: string) => {
      expect(await temaRadice(page), nome).toBe('scuro');
      const axe = await violazioniAxe(page);
      if (axe.length > 0) problemi[nome] = axe;
    };

    await pronta(page, '/accedi');
    expect(await sfondo(page)).toBe('rgb(20, 20, 20)');
    await controlla('/accedi');
    await accedi(page, 'giulia@esempio.it');
    for (const p of [
      '',
      '/registri',
      '/nc',
      '/documenti',
      '/pulizie',
      '/altro',
      '/lotti',
      '/tracciabilita',
      '/piano',
      '/procedure',
      '/impostazioni/fornitori',
      '/impostazioni/punti-controllo',
      '/giacenze',
      '/allergeni',
    ]) {
      await pronta(page, `${t}${p}`);
      await controlla(p || '/oggi');
    }
    await pronta(page, `${t}/nc`);
    await page.getByRole('link', { name: /Guarnizione del frigo latticini/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^NC-/ })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await controlla('/nc/:id');
    await pronta(page, t);
    // F-246: anche la ricerca globale aperta.
    await page.getByRole('button', { name: 'Cerca in tutta l’app' }).click();
    await page.getByRole('combobox').fill('mozz');
    await expect(page.getByRole('option', { name: /Mozzarella/ }).first()).toBeVisible();
    await controlla('ricerca globale');
    await pronta(page, '/profilo');
    await controlla('/profilo');

    expect(problemi).toEqual({});
  });

  test('Tema: la scelta nel profilo vince sul sistema e resta', async ({ page }) => {
    await pronta(page, '/accedi');
    expect(await temaRadice(page)).toBe('scuro');
    await accedi(page, 'ahmed@esempio.it');
    await pronta(page, '/profilo');
    const aspetto = page.getByRole('group', { name: 'Tema' });
    await expect(aspetto.getByRole('radio', { name: /Automatico/ })).toBeChecked();
    await aspetto.getByRole('radio', { name: 'Chiaro' }).check();
    expect(await temaRadice(page)).toBe('chiaro');
    expect(await sfondo(page)).toBe('rgb(241, 241, 241)');

    // Dopo il ricaricamento il tema è già giusto prima che parta l'app (nessun lampo).
    await page.reload({ waitUntil: 'commit' });
    await page.waitForSelector('html[data-tema]', { state: 'attached' });
    expect(await temaRadice(page)).toBe('chiaro');
    await expect(
      page.getByRole('group', { name: 'Tema' }).getByRole('radio', { name: 'Chiaro' }),
    ).toBeChecked();

    await page
      .getByRole('group', { name: 'Tema' })
      .getByRole('radio', { name: /Automatico/ })
      .check();
    expect(await temaRadice(page)).toBe('scuro');
  });
});

test('Tema: con il sistema chiaro si può scegliere lo scuro', async ({ page }) => {
  await accedi(page, 'ahmed@esempio.it');
  expect(await temaRadice(page)).toBe('chiaro');
  await pronta(page, '/profilo');
  await page.getByRole('group', { name: 'Tema' }).getByRole('radio', { name: 'Scuro' }).check();
  expect(await temaRadice(page)).toBe('scuro');
  await page.goto(`/t/${datiDemo().tenantId}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await temaRadice(page)).toBe('scuro');
  expect(await sfondo(page)).toBe('rgb(20, 20, 20)');
  // In stampa si torna ai colori chiari.
  await page.emulateMedia({ media: 'print' });
  expect(await sfondo(page)).toBe('rgb(241, 241, 241)');
});
