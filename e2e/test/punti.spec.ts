/** E2E (F-137): il consulente/Amministratore crea e configura un punto di controllo da smartphone. */
import { datiDemo, expect, test } from './fixture.js';

test('crea un punto con la procedura guidata e lo configura', async ({ page }, info) => {
  const demo = datiDemo();
  const marco = demo.utenti.find((u) => u.email === 'marco@esempio.it');
  // Codici di backup 2 e 3 (0 e 1 li usano i test di accesso demo): ognuno vale una volta.
  const codice = marco?.dueFattori?.codiciBackup[info.project.name === 'mobile' ? 3 : 2] ?? '';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Codice').fill(codice);
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  const nome = `Frigo bibite ${info.project.name}`;
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Punti di controllo' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Punti di controllo' })).toBeVisible();
  await expect(page.getByText(/definiti dal consulente HACCP/).first()).toBeVisible();
  await page.getByLabel(/Un punto per riga/).fill(nome);
  await page.getByRole('button', { name: 'Crea i punti' }).click();

  const voce = page.getByRole('link', { name: new RegExp(nome) });
  await expect(voce).toContainText('Configurazione incompleta');
  await voce.click();
  // ESEMPIO – da definire dal consulente HACCP: valori usati solo dal test.
  await page.getByLabel('Temperatura: massimo (°C)').fill('4');
  await page.getByLabel('Quando si esegue').selectOption('a_evento');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByText('Punto di controllo salvato.')).toBeVisible();
  await expect(page.getByText('Configurato', { exact: true })).toBeVisible();
});
