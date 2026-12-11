/** E2E (F-301, F-313): allergeni, tracce e valori nutrizionali di una materia prima, anche dalla banca dati Ciqual. */
import { datiDemo, expect, test } from './fixture.js';

test('Materie prime: allergeni e nutrienti, dati mancanti segnalati', async ({ page }, info) => {
  const demo = datiDemo();
  const marco = demo.utenti.find((u) => u.email === 'marco@esempio.it');
  // Codici di backup 6 e 7 (0–5 li usano gli altri test).
  const codice = marco?.dueFattori?.codiciBackup[info.project.name === 'mobile' ? 7 : 6] ?? '';
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.getByLabel('Codice').fill(codice);
  await page.getByRole('button', { name: 'Verifica' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Allergeni, nutrienti e costi' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Allergeni, nutrienti e costi' }),
  ).toBeVisible();
  // Dati demo: la farina ha glutine e tracce di soia; il basilico non ha la scheda.
  await expect(page.getByText('Allergeni: Cereali contenenti glutine')).toBeVisible();
  await page.getByLabel('Solo quelle con dati mancanti').check();
  await expect(page.getByText('Farina 00 (demo)')).toHaveCount(0);

  // Materie fuori dalla pizza demo: la sua etichetta e il menu degli allergeni (F-304, F-320)
  // non devono cambiare per gli altri test che condividono il database.
  const materia = info.project.name === 'mobile' ? 'Ricotta (demo)' : 'Zucchine (demo)';
  await page.getByRole('button', { name: `Modifica la scheda di ${materia}` }).click();
  await page
    .getByLabel('Ho indicato gli allergeni di questa materia prima (anche se nessuno)')
    .check();
  await page.getByLabel('Latte').selectOption({ label: 'Contiene' });
  await page.getByLabel('Sedano').selectOption({ label: 'Può contenere tracce' });
  await page.getByLabel('Sale (g)').fill('0,1');
  await page.getByRole('button', { name: 'Salva la scheda' }).click();
  await expect(page.getByText(/Scheda salvata\./)).toBeVisible();
  await page.getByRole('button', { name: 'Chiudi' }).click();
  await page.getByLabel('Solo quelle con dati mancanti').uncheck();
  const riga = page.getByRole('listitem').filter({ hasText: materia });
  await expect(riga.getByText('Allergeni: Latte')).toBeVisible();
  await expect(riga.getByText('Può contenere tracce di: Sedano')).toBeVisible();
  await expect(riga.getByText(/Mancano: valori nutrizionali obbligatori/)).toBeVisible();

  // F-313: i valori nutrizionali ripresi da Ciqual 2025 riempiono i campi, da controllare e salvare.
  await page.getByRole('button', { name: `Modifica la scheda di ${materia}` }).click();
  const cerca = page.getByLabel(/Cerca i valori nella banca dati Ciqual/);
  await cerca.fill('farine T65');
  await cerca.press('Enter');
  await page.getByRole('button', { name: /Wheat flour, type 65/ }).click();
  await expect(page.getByText(/codice Ciqual 9435/)).toBeVisible();
  await expect(page.getByLabel('Proteine (g)')).toHaveValue('11');
  await expect(page.getByLabel('Fonte dei valori (es. scheda tecnica, banca dati)')).toHaveValue(
    /Ciqual/,
  );
  await page.getByRole('button', { name: 'Salva la scheda' }).click();
  await expect(page.getByText(/Scheda salvata\./)).toBeVisible();
  // Ciqual non pubblica i grassi saturi di questa farina: il dato resta mancante, non inventato.
  await expect(page.getByLabel('Acidi grassi saturi (g)')).toHaveValue('');
});
