/**
 * E2E (F-106): conservazione dei dati. L'Amministratore apre la pagina da Altro, vede la durata
 * demo della tracciabilità e le altre senza limite; sul desktop salva una durata (i due progetti
 * girano in parallelo sugli stessi dati). Nessun dato viene cancellato.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Conservazione dei dati: durate, report e salvataggio', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Conservazione dei dati' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Conservazione dei dati' }),
  ).toBeVisible();
  await expect(page.getByText(/non cancella nulla da solo/)).toBeVisible();
  await expect(page.getByLabel('Durata in mesi: Tracciabilità')).toHaveValue('60');
  await expect(page.getByLabel('Durata in mesi: Registro delle attività')).toHaveValue('');

  if (info.project.name === 'desktop') {
    await page.getByLabel('Durata in mesi: Registro delle attività').fill('12');
    await page.getByRole('button', { name: 'Salva le durate' }).click();
    await expect(page.getByText(/non può avere una durata più corta/)).toBeVisible();
    await page.getByLabel('Durata in mesi: Registro delle attività').fill('');
    await page.getByLabel('Durata in mesi: Attestati di formazione scaduti').fill('120');
    await page.getByRole('button', { name: 'Salva le durate' }).click();
    await expect(page.getByText('Durate salvate.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Durata in mesi: Attestati di formazione scaduti')).toHaveValue(
      '120',
    );
  }
});
