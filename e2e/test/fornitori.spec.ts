/** E2E (F-038, F-040): fornitori demo e ricevimento merci a evento dalla schermata "Oggi". */
import { datiDemo, expect, test } from './fixture.js';

test('Fornitori: anagrafica e ricevimento merci', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Fornitori' }).click();
  await expect(page.getByText('Latteria Val di Sole (demo)')).toBeVisible();
  await page.getByLabel('Cerca per nome').fill('orto');
  await expect(page.getByText('Ortofrutta Bianchi (demo)')).toBeVisible();
  await expect(page.getByText('Latteria Val di Sole (demo)')).toBeHidden();

  // Il Dipendente registra un ricevimento scegliendo il fornitore.
  await page.context().clearCookies();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page
    .getByRole('region', { name: /A evento/ })
    .getByRole('link', { name: 'Registra Ricevimento merci' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Ricevimento merci' })).toBeVisible();
  await page.getByLabel('Fornitore').selectOption({ label: 'Carni Rossi (demo)' });
  await page.getByLabel('Prodotto', { exact: true }).fill('Petto di pollo');
  await page.getByLabel('Lotto (facoltativo)').fill('L-2026-001');
  await expect(page.getByText('Foto del DDT (facoltativo)')).toBeVisible();
  // Desktop: tutto regolare; mobile: imballo danneggiato ⇒ merce respinta.
  const respinta = info.project.name === 'mobile';
  for (const domanda of [
    'Imballo integro',
    'Etichetta presente e leggibile',
    'Documento di trasporto presente',
  ]) {
    await page
      .getByRole('group', { name: domanda })
      .getByRole('button', { name: respinta && domanda === 'Imballo integro' ? 'No' : 'Sì' })
      .click();
  }
  if (respinta) {
    await page
      .getByRole('group', { name: 'Che cosa hai fatto per sistemare? (obbligatorio)' })
      .getByLabel('Merce respinta')
      .check();
  }
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(
    page.getByText(
      respinta
        ? 'Registrazione salvata: fuori limite, azione correttiva registrata.'
        : 'Fatto! Valori nei limiti.',
    ),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Vedi la registrazione' }).click();
  await expect(page.getByText('Carni Rossi (demo)').first()).toBeVisible();
});
