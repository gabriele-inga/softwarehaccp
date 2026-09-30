/** E2E (F-041): piano pulizie demo; il Dipendente segna più pulizie insieme da "Oggi". */
import { datiDemo, expect, test } from './fixture.js';

test('Pulizie: più voci segnate come eseguite insieme', async ({ page, dati }, info) => {
  const demo = datiDemo();
  // Voci diverse per progetto: i due progetti girano sugli stessi dati demo.
  const voci =
    info.project.name === 'mobile'
      ? ['Pavimento cucina', 'Tavoli sala']
      : ['Piani di lavoro', 'Affettatrice'];
  for (const v of voci) await dati.controlloApertoOra(v, demo.tenantId);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByRole('link', { name: /pulizi[ae] da fare/ }).click();
  const gruppo = page.getByRole('group', { name: 'Scegli le pulizie eseguite' });
  for (const v of voci) await gruppo.getByLabel(v).check();
  await page.getByRole('button', { name: 'Segna 2 pulizie come eseguite' }).click();
  await expect(page.getByText('2 pulizie registrate.')).toBeVisible();

  // Il piano è consultabile dalla Consulente (qui la Responsabile in sola lettura).
  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/piano-pulizie`);
  await expect(page.getByText('Affettatrice · Cucina')).toBeVisible();
});
