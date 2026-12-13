/**
 * E2E (F-246): ricerca globale. Desktop con Ctrl+K, smartphone con il pulsante nell'intestazione;
 * un lotto apre la tracciabilità, un fornitore l'anagrafica; il Dipendente non trova i fornitori.
 */
import type { Page } from '@playwright/test';
import { datiDemo, expect, test } from './fixture.js';

async function accedi(page: Page, email: string) {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  return demo;
}

/** Apre la ricerca: scorciatoia su desktop, pulsante su smartphone. */
async function apriRicerca(page: Page, mobile: boolean) {
  if (mobile) await page.getByRole('button', { name: 'Cerca in tutta l’app' }).click();
  else await page.keyboard.press('Control+k');
  const finestra = page.getByRole('dialog', { name: 'Ricerca globale' });
  await expect(finestra).toBeVisible();
  const campo = finestra.getByRole('combobox');
  await expect(campo).toBeFocused();
  return { finestra, campo };
}

test('Ricerca globale: lotti, fornitori e pagine da ogni schermata', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile';
  const demo = await accedi(page, 'giulia@esempio.it');

  // Lotto ricevuto per codice ⇒ tracciabilità del lotto.
  let { finestra, campo } = await apriRicerca(page, mobile);
  // Codice intero: nei dati demo ci sono più lotti di mozzarella (MZ-0915, MZ-0916).
  await campo.fill('mz-0915');
  const lotto = finestra.getByRole('option', { name: /Mozzarella \(demo\) MZ-0915/ });
  await expect(lotto).toBeVisible();
  await expect(lotto).toContainText('MZ-0915');
  await expect(campo).toHaveAttribute(
    'aria-activedescendant',
    (await lotto.getAttribute('id')) ?? '',
  );
  await campo.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/t/${demo.tenantId}/tracciabilita\\?lotto=`));
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tracciabilità e richiamo' }),
  ).toBeVisible();
  await expect(page.getByText(/MZ-0915/).first()).toBeVisible();

  // Fornitore, scelto col tocco o col clic.
  ({ finestra, campo } = await apriRicerca(page, mobile));
  await campo.fill('ortofr');
  await finestra.getByRole('option', { name: /Ortofrutta Bianchi \(demo\)/ }).click();
  await expect(page).toHaveURL(new RegExp(`/t/${demo.tenantId}/impostazioni/fornitori`));
  await expect(page.getByText('Ortofrutta Bianchi (demo)')).toBeVisible();

  // Pagina, con le frecce; Esc chiude e il focus torna dov'era.
  ({ finestra, campo } = await apriRicerca(page, mobile));
  await campo.fill('piano hacc');
  await expect(finestra.getByRole('option', { name: 'Piano HACCP' })).toBeVisible();
  await campo.press('Escape');
  await expect(finestra).toBeHidden();
  if (mobile)
    await expect(page.getByRole('button', { name: 'Cerca in tutta l’app' })).toBeFocused();
});

test('Ricerca globale: il Dipendente non trova i fornitori', async ({ page }, info) => {
  await accedi(page, 'ahmed@esempio.it');
  const { finestra, campo } = await apriRicerca(page, info.project.name === 'mobile');
  await campo.fill('ortofr');
  await expect(finestra.getByRole('status')).toHaveText('Nessun risultato per «ortofr».');
  await expect(finestra.getByRole('option')).toHaveCount(0);
});
