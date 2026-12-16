/**
 * E2E (F-225): il piano pulizie demo mostra prodotto, dosaggio e verifica; la Consulente apre
 * l'elenco dei prodotti e ne aggiunge uno. Desktop e mobile condividono il database: ognuno
 * aggiunge un prodotto con il proprio nome.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Prodotti di pulizia: dosaggi nel piano e nuovo prodotto', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('rossi@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);

  await page.goto(`/t/${demo.tenantId}/impostazioni/piano-pulizie`);
  await expect(page.getByText('Sgrassatore (demo)').first()).toBeVisible();
  await expect(
    page.getByText(
      'Dosaggio: 20 ml per litro d’acqua (esempio) · Contatto: 5 minuti · Risciacquo previsto',
    ),
  ).toBeVisible();
  await expect(page.getByText('Verifica: Controllo visivo (esempio)').first()).toBeVisible();

  // F-270: sul telefono le azioni della barra stanno nel menu «⋯».
  if (info.project.name === 'mobile') {
    await page.getByRole('button', { name: 'Altre azioni', exact: true }).click();
  }
  await page.getByRole('link', { name: 'Prodotti di pulizia' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Prodotti di pulizia' })).toBeVisible();
  await expect(page.getByText('Detergente pavimenti (demo)')).toBeVisible();
  const nome = `Sanificante cloro (${info.project.name})`;
  await page.getByRole('button', { name: 'Nuovo prodotto' }).click();
  const nuovo = page.getByRole('form', { name: 'Nuovo prodotto' });
  await nuovo.getByLabel('Nome commerciale').fill(nome);
  await nuovo.getByLabel('Tipo').selectOption('sanificante');
  await nuovo.getByLabel('Tempo di contatto in minuti').fill('10');
  await nuovo.getByRole('button', { name: 'Aggiungi il prodotto' }).click();
  await expect(page.getByText('Prodotto salvato.')).toBeVisible();
  await expect(page.getByText(nome)).toBeVisible();
  await expect(page.getByText('Contatto: 10 minuti').first()).toBeVisible();
});
