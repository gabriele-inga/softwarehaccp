/**
 * E2E (F-105): catalogo di partenza dei riferimenti normativi.
 * - i riferimenti della demo (importati dal catalogo) mostrano data di verifica e provenienza;
 * - dal catalogo si importa una voce nuova, che compare nel catalogo dell'azienda;
 * - la voce già importata non si può scegliere di nuovo.
 * Desktop e mobile girano sullo stesso DB: ognuno importa una voce diversa.
 */
import type { Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

async function accedi(page: Page, email: string) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(datiDemo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
}

const VOCE = {
  desktop: 'Norme specifiche in materia di igiene per gli alimenti di origine animale',
  mobile: 'Materiali e oggetti destinati a venire a contatto con i prodotti alimentari',
} as const;

test('Catalogo di partenza: data di verifica e importazione di una voce', async ({
  page,
}, info) => {
  const voce = VOCE[info.project.name === 'mobile' ? 'mobile' : 'desktop'];
  await accedi(page, 'giulia@esempio.it');
  await page.goto(`/t/${datiDemo().tenantId}/riferimenti`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Riferimenti normativi' }),
  ).toBeVisible();

  // Riferimenti importati nella demo: data di verifica e provenienza visibili. Da 1280 px
  // l'elenco è una tabella, sul telefono righe.
  const mobile = info.project.name === 'mobile';
  const righe = page.getByRole('main').getByRole(mobile ? 'listitem' : 'row');
  const igiene = righe.filter({ hasText: 'Igiene dei prodotti alimentari' });
  await expect(igiene.getByText(/^Verificato il \d{2}\/\d{2}\/\d{4}$/)).toBeVisible();
  await expect(igiene.getByText('Dal catalogo di partenza')).toBeVisible();

  if (mobile) await page.getByRole('button', { name: 'Altre azioni', exact: true }).click();
  // Esatto: sul telefono anche le righe dell'elenco sono pulsanti e citano il catalogo.
  await page.getByRole('button', { name: 'Catalogo di partenza', exact: true }).click();
  const catalogo = page.getByRole('form', { name: 'Catalogo di partenza' });
  await expect(
    catalogo.getByRole('checkbox', { name: /Igiene dei prodotti alimentari/ }),
  ).toBeDisabled();
  const scelta = catalogo.getByRole('checkbox', { name: new RegExp(voce) });
  // Con una ripetizione del test la voce può essere già importata.
  if (await scelta.isEnabled()) {
    await scelta.check();
    await catalogo.getByRole('button', { name: 'Importa le voci scelte' }).click();
    await expect(catalogo.getByText('Voci importate: 1. Già presenti: 0.')).toBeVisible();
  }
  await expect(scelta).toBeDisabled();
  await page
    .getByRole('dialog', { name: 'Catalogo di partenza' })
    .getByRole('button', { name: 'Chiudi' })
    .first()
    .click();
  await expect(righe.filter({ hasText: voce }).getByText('Dal catalogo di partenza')).toBeVisible();
});
