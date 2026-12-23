/**
 * E2E (F-174): manuale HACCP della sede demo. Versione in vigore e storico, nuova versione
 * caricata in bozza e approvata con la firma, manuale in evidenza nella modalità ispezione.
 * I due progetti girano in parallelo sugli stessi dati: solo il desktop carica e approva.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Manuale HACCP: nuova versione approvata con firma e in evidenza in ispezione', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('link', { name: 'Documenti', exact: true }).first().click();
  await page.getByRole('link', { name: 'Manuale HACCP', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Manuale HACCP' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Versione in vigore' })).toBeVisible();
  const versioni = page.getByRole('region', { name: 'Tutte le versioni' });
  await expect(
    versioni.getByRole('button', { name: 'Apri Manuale HACCP - Trattoria da Esempio.pdf' }),
  ).toBeVisible();

  // Nuova versione: resta in attesa finché non si approva, poi è l'unica in vigore. I due
  // progetti girano in parallelo sulla stessa sede (una sola bozza alla volta, 409): carica e
  // approva solo il desktop, il mobile controlla la consultazione e l'ispezione.
  if (info.project.name === 'desktop') await caricaEApprova();

  async function caricaEApprova() {
    const nome = `manuale-${info.project.name}.pdf`;
    const caricaNuova = page.getByRole('button', {
      name: 'Carica una nuova versione (PDF o Word)',
    });
    await caricaNuova.click();
    await page.getByLabel('File del manuale').setInputFiles({
      name: nome,
      mimeType: 'application/pdf',
      buffer: Buffer.from(`%PDF-1.4\nmanuale ${info.project.name}`),
    });
    await page.getByLabel('Note (facoltative)').fill('Revisione annuale');
    await page.getByRole('button', { name: 'Carica', exact: true }).click();
    await expect(page.getByText('Versione caricata: è in attesa di approvazione.')).toBeVisible();
    await expect(versioni.getByText('In attesa di approvazione')).toBeVisible();
    await expect(caricaNuova).toHaveCount(0);

    await versioni.getByRole('button', { name: 'Approva' }).click();
    await page.getByLabel(/Confermo di aver verificato/).check();
    await page.getByLabel('La tua password').fill(demo.password);
    await page.getByRole('button', { name: 'Firma', exact: true }).click();
    await expect(versioni.getByText('In attesa di approvazione')).toHaveCount(0);
    await expect(page.getByRole('button', { name: `Apri ${nome}` }).first()).toBeVisible();
    await expect(caricaNuova).toBeVisible();
  }

  // Modalità ispezione: il manuale della sede in evidenza.
  // Su telefono l’ispezione non è nella barra in alto: si passa dal menu (su desktop è uguale).
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Mostra i registri a un ispettore' }).first().click();
  const sezione = page.getByRole('region', { name: 'Manuale HACCP della sede' });
  await expect(sezione).toBeVisible();
  await expect(sezione.getByRole('button', { name: 'Apri Manuale HACCP' })).toBeVisible();
  await expect(sezione.getByText(/in vigore · approvata il/)).toBeVisible();
});
