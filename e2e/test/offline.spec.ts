/**
 * E2E (F-037): senza rete la registrazione resta sul dispositivo (banner con il contatore);
 * tornata la rete si invia da sola e risulta nello storico come registrazione offline.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Offline: registrazione in coda e invio alla riconnessione', async ({ page, dati }, info) => {
  const demo = datiDemo();
  const prodotto = `Offline ${info.project.name} ${String(Date.now())}`;
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page
    .getByRole('region', { name: /A evento/ })
    .getByRole('link', { name: 'Registra Ricevimento merci' })
    .click();
  await expect(page.getByLabel('Fornitore')).toBeVisible();

  await page.context().setOffline(true);
  await page.getByLabel('Fornitore').selectOption({ label: 'Ortofrutta Bianchi (demo)' });
  await page.getByLabel('Prodotto', { exact: true }).fill(prodotto);
  for (const domanda of [
    'Imballo integro',
    'Etichetta presente e leggibile',
    'Documento di trasporto presente',
  ]) {
    await page.getByRole('group', { name: domanda }).getByRole('button', { name: 'Sì' }).click();
  }
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText(/la registrazione è salvata su questo dispositivo/)).toBeVisible();
  await expect(page.getByText('1 registrazione in attesa di invio')).toBeVisible();
  expect(
    await dati.conta(
      `select count(*)::int as n from registrazione where valori->>'prodotto' = '${prodotto}'`,
    ),
  ).toBe(0);

  await page.context().setOffline(false);
  await expect(page.getByText('1 registrazione in attesa di invio')).toBeHidden({
    timeout: 15_000,
  });
  expect(
    await dati.conta(
      `select count(*)::int as n from registrazione where valori->>'prodotto' = '${prodotto}' and offline`,
    ),
  ).toBe(1);
});
