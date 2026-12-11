/**
 * E2E (F-229): la Responsabile apre dal cruscotto la preparazione al controllo della sede demo:
 * voci della checklist con stati neutri e motivo, link alla pagina su cui agire, nessuna
 * dicitura di conformità; la stessa pagina si raggiunge dalla modalità ispezione.
 */
import { datiDemo, expect, test } from './fixture.js';

const STATI = ['Dati presenti', 'Da guardare', 'Da verificare a mano', 'Non visibile'];

test('Preparazione al controllo: voci dai dati, link e stati neutri', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cruscotto' })).toBeVisible();

  await page.getByRole('link', { name: /Preparazione al controllo/ }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();
  await expect(page.getByText(/Non è una valutazione di conformità/)).toBeVisible();

  // Le voci della checklist, nell'ordine, ognuna con uno stato neutro.
  const voci = page.locator('li[data-voce]');
  await expect(voci).toHaveCount(26);
  await expect(voci.first().getByRole('heading')).toHaveText('Piano HACCP aggiornato');
  for (const titolo of [
    'Registro temperature aggiornato, se previsto',
    'Piano pulizia aggiornato',
    'Personale formato',
    'Non conformità registrate',
    'Documentazione aggiornata',
  ])
    await expect(page.getByRole('heading', { name: titolo })).toBeVisible();
  for (const v of await voci.all()) {
    const stato = (await v.locator('[data-tono]').first().innerText()).trim();
    expect(STATI).toContain(stato);
  }
  // Dai dati demo: almeno una NC aperta ⇒ "Da guardare" con il motivo.
  const nc = page.locator('li[data-voce="nc_registrate"]');
  await expect(nc).toHaveAttribute('data-stato', 'da_guardare');
  await expect(nc.getByText(/non conformità ancora apert/)).toBeVisible();
  // Gli strumenti di misura (F-221) si verificano ancora a mano.
  await expect(page.locator('li[data-voce="strumenti_misura"]')).toHaveAttribute(
    'data-stato',
    'a_mano',
  );
  // Mai diciture di conformità come stato.
  const testo = await page.locator('main').innerText();
  expect(testo).not.toMatch(/\bconforme\b|\ba norma\b|superat|certificat|garantit/i);

  // Il link della voce porta alla pagina su cui agire.
  await nc.getByRole('link', { name: 'Apri: Non conformità registrate' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Non conformità' })).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();

  // Dalla modalità ispezione.
  await page.getByRole('link', { name: 'Apri la modalità ispezione' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ispezione in corso' })).toBeVisible();
  await page.getByRole('link', { name: 'Preparazione al controllo', exact: true }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
  ).toBeVisible();

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
