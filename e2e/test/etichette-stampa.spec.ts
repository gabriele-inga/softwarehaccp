/**
 * E2E (F-307): stampa delle etichette della pizza demo su un foglio A4 da 4 etichette, registro e
 * ristampa. Senza worker negli E2E: si verifica la stampa registrata con il PDF in preparazione.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Etichetta di prodotto: stampa su foglio e ristampa dal registro', async ({ page }) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Etichetta del prodotto' }).click();
  const sezione = page.getByRole('region', { name: 'Stampa su fogli di etichette o rotolo' });
  // Il formato completo (105 × 148 mm) entra solo nel foglio da 4: gli altri formati sono esclusi.
  const formato = sezione.getByLabel('Formato di stampa');
  await expect(formato.locator('option')).toHaveText([
    'Scegli il formato',
    'A4 · 4 etichette 105 × 148,5 mm (demo)',
  ]);
  await expect(sezione.getByText(/posti troppo piccoli per questa etichetta/)).toBeVisible();
  await formato.selectOption({ label: 'A4 · 4 etichette 105 × 148,5 mm (demo)' });
  await page.getByLabel('Lotto', { exact: true }).fill('PZ-7');
  await sezione.getByLabel('Numero di etichette').fill('7');
  await sezione.getByRole('button', { name: 'Registra la stampa e prepara il PDF' }).click();
  await expect(
    sezione.getByRole('status').filter({ hasText: 'PDF in preparazione…' }),
  ).toBeVisible();
  const registro = sezione.getByRole('region', { name: 'Registro delle stampe' });
  await expect(
    registro.getByText(/7 etichette · A4 · 4 etichette .* · lotto PZ-7/).first(),
  ).toBeVisible();

  await registro
    .getByRole('button', { name: /^Ristampa le etichette del/ })
    .first()
    .click();
  await registro.getByLabel('Numero di etichette').fill('3');
  await registro.getByRole('button', { name: 'Registra la ristampa e prepara il PDF' }).click();
  await expect(
    registro.getByText(/3 etichette · .* · lotto PZ-7 .*\(ristampa\)/).first(),
  ).toBeVisible();
});

test('F-336: solo lotto e data sul rotolo, completa su misura rifiutata se non ci sta', async ({
  page,
}) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await page.getByRole('button', { name: 'Modifica Pizza margherita (demo)' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Etichetta del prodotto' }).click();
  const modello = page.getByLabel('Formato').first();
  const anteprima = page.getByRole('region', { name: 'Anteprima' });
  const pdf = page.getByRole('button', { name: 'Scarica l’etichetta in PDF' });
  await modello.selectOption({ label: 'Completo su misura (si adatta al supporto)' });
  await expect(page.getByText(/^Carattere: [\d,]+ pt\./).first()).toBeVisible();
  await expect(pdf).toBeEnabled();
  // In 58 × 29 mm il testo non ci sta con il carattere minimo: si dice che cosa resta fuori.
  await page.getByLabel('Larghezza (mm)').fill('58');
  await page.getByLabel('Altezza (mm)').fill('29');
  await expect(page.getByText(/Non ci sta nemmeno con il carattere minimo/)).toBeVisible();
  await expect(pdf).toBeDisabled();

  await modello.selectOption({ label: 'Solo lotto e data' });
  await page.getByLabel('Lotto', { exact: true }).fill('PZ-8');
  await expect(anteprima.getByText('L PZ-8')).toBeVisible();
  await expect(anteprima.getByText('Pizza margherita')).toHaveCount(0);
  await expect(pdf).toBeEnabled();
  const sezione = page.getByRole('region', { name: 'Stampa su fogli di etichette o rotolo' });
  await sezione.getByLabel('Formato di stampa').selectOption({ label: 'Rotolo 62 × 29 mm (demo)' });
  await sezione.getByLabel('Numero di etichette').fill('4');
  await sezione.getByRole('button', { name: 'Registra la stampa e prepara il PDF' }).click();
  await expect(
    sezione
      .getByRole('region', { name: 'Registro delle stampe' })
      .getByText(/4 etichette · Rotolo .* · solo lotto e data · lotto PZ-8/)
      .first(),
  ).toBeVisible();
});
