/**
 * E2E (F-227): la Responsabile apre l'organigramma dalla pagina «Altro» e vede il Responsabile
 * HACCP aziendale e gli addetti demo raggruppati per mansione, con il ruolo nell'app.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Organigramma generato dagli addetti demo', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Organigramma e responsabilità' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Organigramma e responsabilità' }),
  ).toBeVisible();
  const azienda = page.getByRole('region', { name: 'Responsabile HACCP aziendale' });
  await expect(azienda.getByText('Giulia Verdi')).toBeVisible();
  await expect(azienda.getByText(/in carica dal 01\/01\/2026/)).toBeVisible();
  const cuochi = page.getByRole('definition').filter({ hasText: 'Ahmed Karim' });
  await expect(cuochi.first()).toContainText('Dipendente');
  await expect(page.getByRole('definition').filter({ hasText: 'Sara Neri' }).first()).toContainText(
    'Senza accesso all’app',
  );
  // F-270: sul telefono le azioni dell'intestazione stanno nel menu «⋯».
  if (info.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Altre azioni', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: /Scarica il PDF/ })).toBeVisible();
});
