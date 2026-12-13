/**
 * E2E (F-051): il Dipendente apre una non conformità, la Responsabile HACCP la tratta, la manda
 * in verifica e la chiude; lo storico riporta ogni passaggio.
 */
import type { Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

async function accedi(page: Page, email: string, password: string) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('Non conformità: apertura manuale e chiusura', async ({ page }, info) => {
  const demo = datiDemo();
  const titolo = `Porta della cella rotta (${info.project.name})`;

  await accedi(page, 'ahmed@esempio.it', demo.password);
  await page.getByRole('link', { name: 'Non conformità', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Non conformità' })).toBeVisible();
  // Dai dati demo: la NC presa in carico da Giulia.
  await expect(
    page.getByRole('link', { name: /Guarnizione del frigo latticini danneggiata/ }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Nuova non conformità' }).click();
  await page.getByLabel('Titolo').fill(titolo);
  await page.getByLabel('Azione immediata').fill('Merce spostata');
  await page.getByRole('button', { name: 'Apri la non conformità' }).click();
  await expect(page.getByRole('heading', { level: 1, name: /^NC-\d{4}-\d{4}$/ })).toBeVisible();
  await expect(page.getByText('Aperta', { exact: true }).first()).toBeVisible();
  // Il Dipendente non la porta avanti.
  await expect(page.getByRole('button', { name: 'Prendi in trattamento' })).toHaveCount(0);

  await page.context().clearCookies();
  await accedi(page, 'giulia@esempio.it', demo.password);
  await page.getByRole('link', { name: 'Non conformità', exact: true }).first().click();
  await page.getByRole('link', { name: new RegExp(titolo.replace(/[()]/g, '\\$&')) }).click();
  await page.getByRole('button', { name: 'Prendi in trattamento' }).click();
  await page.getByRole('button', { name: 'Assegna a me' }).click();
  await page.getByLabel('Causa').fill('Cerniera rotta');
  await page.getByLabel('Azione correttiva').fill('Cerniera sostituita');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.getByText('Modifiche salvate.')).toBeVisible();
  const commenti = page.getByRole('region', { name: 'Commenti e allegati' });
  await commenti.getByLabel('Commento').fill('Cerniera ordinata');
  await commenti.getByRole('button', { name: 'Aggiungi il commento' }).click();
  await commenti
    .getByText('Allega foto o PDF')
    .locator('input')
    .setInputFiles({
      name: 'verbale.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7\nverbale'),
    });
  const storicoNc = page.getByRole('region', { name: 'Storico' });
  await expect(storicoNc.getByText('Cerniera ordinata')).toBeVisible();
  await expect(storicoNc.getByRole('button', { name: 'verbale.pdf' })).toBeVisible();
  await page.getByRole('button', { name: 'Manda in verifica' }).click();
  const verifica = page.getByRole('region', { name: 'Verifica di efficacia' });
  await verifica.getByLabel('Efficace', { exact: true }).check();
  await verifica.getByRole('button', { name: 'Registra la verifica' }).click();
  await page.getByRole('button', { name: 'Chiudi la non conformità' }).click();
  await page.getByLabel(/Confermo di aver verificato/).check();
  await page.getByLabel('La tua password').fill(demo.password);
  await page.getByRole('button', { name: 'Firma', exact: true }).click();
  await expect(page.getByText(/contenuto invariato dalla firma/)).toBeVisible();
  await expect(page.getByText('Chiusa', { exact: true }).first()).toBeVisible();
  const storico = page.getByRole('region', { name: 'Storico' });
  await expect(storico.getByText('Da “In verifica” a “Chiusa”')).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
