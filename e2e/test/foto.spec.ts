/** E2E (F-034): foto dalla galleria sulla registrazione, visibile nel dettaglio. */
import { datiDemo, expect, test } from './fixture.js';

// JPEG 1×1 valido.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);

test('Foto sulla registrazione', async ({ page, dati }, info) => {
  const demo = datiDemo();
  const puntoId = await dati.puntoId('Congelatore 1', demo.tenantId);
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();

  await page.goto(`/t/${demo.tenantId}/compila/${puntoId}`);
  await expect(page.getByText(/non fotografare persone/)).toBeVisible();
  await page.getByLabel('Dalla galleria').setInputFiles({
    name: `congelatore-${info.project.name}.jpg`,
    mimeType: 'image/jpeg',
    buffer: JPEG,
  });
  await expect(page.getByRole('img', { name: 'Foto 1' })).toBeVisible();
  for (const c of ['Cambia segno', '2', '0']) {
    await page.getByRole('button', { name: c, exact: true }).click();
  }
  await page.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByText('Registrazione salvata: nei limiti.')).toBeVisible();

  await page.getByRole('link', { name: 'Vedi la registrazione', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Foto' }).getByRole('img')).toBeVisible();
});
