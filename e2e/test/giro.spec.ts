/**
 * E2E (F-277): percorso guidato. Parte da solo una volta per utente, evidenzia gli elementi veri
 * delle pagine, si fa anche da tastiera, si salta e si rifà dalle impostazioni.
 */
import type { Locator, Page } from '@playwright/test';
import { datiDemo, expect, test, type UtenteE2E } from './fixture.js';

async function accedi(page: Page, utente: Pick<UtenteE2E, 'email' | 'password'>) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(utente.email);
  await page.getByLabel('Password').fill(utente.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
}

const giro = (page: Page) => page.getByTestId('giro-guidato');
const avanti = (g: Locator) => g.getByRole('button', { name: /^(Inizia|Avanti)$/ });

/** Il riquadro chiaro contiene l'elemento e la spiegazione sta tutta nello schermo. */
async function evidenzia(page: Page, g: Locator, elemento: Locator) {
  await expect(async () => {
    const [luce, vero, scheda] = await Promise.all([
      g.getByTestId('giro-evidenza').boundingBox(),
      elemento.boundingBox(),
      g.getByRole('group').boundingBox(),
    ]);
    if (!luce || !vero || !scheda) throw new Error('manca un riquadro');
    expect(luce.x).toBeLessThanOrEqual(vero.x + 1);
    expect(luce.y).toBeLessThanOrEqual(vero.y + 1);
    expect(luce.x + luce.width).toBeGreaterThanOrEqual(vero.x + vero.width - 5);
    expect(luce.y + luce.height).toBeGreaterThanOrEqual(vero.y + vero.height - 5);
    const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
    expect(scheda.x).toBeGreaterThanOrEqual(0);
    expect(scheda.y).toBeGreaterThanOrEqual(0);
    expect(scheda.x + scheda.width).toBeLessThanOrEqual(width);
    expect(scheda.y + scheda.height).toBeLessThanOrEqual(height);
  }).toPass({ timeout: 10_000 });
}

test('Il giro parte al primo ingresso, si fa da tastiera e non torna più', async ({
  page,
  dati,
}) => {
  test.slow();
  const u = await dati.utente('Sara', { giroDaFare: true });
  const tenantId = await dati.azienda([{ utente: u, ruolo: 'admin' }]);
  await accedi(page, u);
  const g = giro(page);
  await expect(g.getByRole('group', { name: 'Ti faccio vedere il programma' })).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(g.getByRole('heading', { name: 'La tua giornata' })).toBeVisible();
  await evidenzia(page, g, page.getByTestId('benvenuto'));
  // La pagina sotto è ferma: il clic sulla parte chiara non apre nulla.
  const prima = page.url();
  const banner = await page.getByTestId('benvenuto').boundingBox();
  if (banner) await page.mouse.click(banner.x + 20, banner.y + banner.height - 12);
  expect(page.url()).toBe(prima);

  for (let i = 0; i < 20; i++) {
    if (await g.getByRole('heading', { name: 'Il tuo profilo e la guida' }).isVisible()) break;
    await page.keyboard.press('ArrowRight');
  }
  await evidenzia(page, g, page.getByTestId('menu-profilo'));
  await page.keyboard.press('ArrowRight');
  await expect(g.getByRole('heading', { name: 'Fatto' })).toBeVisible();
  const salvato = page.waitForResponse((r) => r.url().endsWith('/me/giro-iniziale'));
  await g.getByRole('button', { name: 'Fine' }).click();
  expect((await salvato).status()).toBe(204);
  await expect(g).toBeHidden();
  await expect(page).toHaveURL(`/t/${tenantId}`);

  await page.reload();
  await expect(page.getByTestId('benvenuto')).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(g).toBeHidden();
});

test('Con un’azienda nuova il giro aspetta la fine dell’avvio', async ({ page, dati }, info) => {
  test.skip(info.project.name !== 'mobile', 'Procedura verificata da smartphone');
  const u = await dati.utente('Sara', { giroDaFare: true });
  await accedi(page, u);
  await page.getByLabel('Ragione sociale').fill('Osteria Giro E2E');
  await page.getByRole('button', { name: 'Crea l’azienda' }).click();
  await expect(page.getByText('Passo 1 di 4')).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(giro(page)).toBeHidden();
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByLabel('Nome della sede').fill('Via Verdi 2');
  await page.getByRole('button', { name: 'Aggiungi la sede' }).click();
  await expect(page.getByRole('list', { name: 'Sedi aggiunte' })).toContainText('Via Verdi 2');
  await page.getByRole('button', { name: 'Avanti' }).click();
  await page.getByRole('button', { name: 'Salta per ora' }).click();
  await page.getByRole('button', { name: 'Termina e vai alla pagina iniziale' }).click();
  const g = giro(page);
  await expect(g.getByRole('heading', { name: 'Ti faccio vedere il programma' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(g).toBeHidden();
});

test('Dalle impostazioni si rifanno tutti i giri: ogni passo trova il suo elemento', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await accedi(page, { email: 'marco@esempio.it', password: datiDemo().password });
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${datiDemo().tenantId}/altro`);
  await page.getByRole('button', { name: 'Rifai il giro iniziale' }).click();
  const g = giro(page);
  await expect(g.getByRole('heading', { name: 'Ti faccio vedere il programma' })).toBeVisible();

  const aree = [
    'Oggi',
    'Produzione e lotti',
    'Prodotti ed etichette',
    'Piano e documenti',
    'Verifiche e manutenzioni',
    'Impostazioni',
  ];
  const senzaElemento: string[] = [];
  for (const area of [null, ...aree]) {
    if (area) await g.getByRole('button', { name: area, exact: true }).click();
    for (let i = 0; i < 20 && (await avanti(g).isVisible()); i++) {
      const titolo = (await g.getByRole('heading').textContent()) ?? '';
      if (titolo !== 'Ti faccio vedere il programma') {
        await g
          .getByTestId('giro-evidenza')
          .waitFor({ timeout: 15_000 })
          .catch(() => senzaElemento.push(`${area ?? 'Giro iniziale'}: ${titolo}`));
      }
      await avanti(g).click();
      await expect(g.getByRole('heading')).not.toHaveText(titolo);
    }
  }
  expect(senzaElemento).toEqual([]);
  await g.getByRole('button', { name: 'Fine' }).click();
  // Si torna da dove si era partiti.
  await expect(page).toHaveURL(/\/altro$/);
  await expect(page.getByRole('button', { name: 'Rifai il giro iniziale' })).toBeVisible();
});
