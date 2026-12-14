/**
 * E2E (F-037): senza rete la registrazione resta sul dispositivo (banner con il contatore);
 * tornata la rete si invia da sola e risulta nello storico come registrazione offline.
 * F-095: compilazione con i dati salvati sul dispositivo e coda attribuita all'autore anche
 * se sul dispositivo accede un altro utente.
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

async function compilaRicevimento(page: Page, prodotto: string) {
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
}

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
  await compilaRicevimento(page, prodotto);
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

test('Offline completo: dati sul dispositivo e coda che resta all’autore', async ({
  page,
  dati,
}, info) => {
  const demo = datiDemo();
  const prodotto = `Cambio utente ${info.project.name} ${String(Date.now())}`;
  const conta = (extra = '') =>
    dati.conta(
      `select count(*)::int as n from registrazione where valori->>'prodotto' = '${prodotto}'${extra}`,
    );
  const pacchetto = page.waitForResponse((r) => r.url().endsWith('/compilazioni') && r.ok());
  await accedi(page, 'ahmed@esempio.it', demo.password);
  await pacchetto;

  // Il punto non è mai stato aperto: si compila con i dati salvati sul dispositivo.
  await page.context().setOffline(true);
  await page
    .getByRole('region', { name: /A evento/ })
    .getByRole('link', { name: 'Registra Ricevimento merci' })
    .click();
  await compilaRicevimento(page, prodotto);
  await expect(page.getByText(/la registrazione è salvata su questo dispositivo/)).toBeVisible();

  // La rete torna ma l'invio non riesce: Ahmed esce con la coda non vuota.
  await page.route('**/registrazioni/sync', (r) => r.abort());
  await page.context().setOffline(false);
  await page.goto(`/t/${demo.tenantId}/sincronizzazione`);
  await expect(page.getByText('In attesa di invio', { exact: true })).toBeVisible();
  await page.goto(`/t/${demo.tenantId}/altro`);
  await expect(page.getByText(/Hai 1 registrazione non ancora inviata/)).toBeVisible();
  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('button', { name: 'Esci' }).click();
  await page.unroute('**/registrazioni/sync');

  // Giulia accede sullo stesso dispositivo: la registrazione di Ahmed non parte con lei.
  await accedi(page, 'giulia@esempio.it', demo.password);
  await expect(
    page.getByText('1 di un altro utente: si invierà al suo prossimo accesso'),
  ).toBeVisible();
  expect(await conta()).toBe(0);
  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('button', { name: /Menu del profilo/ }).click();
  await page.getByRole('button', { name: 'Esci' }).click();

  // Ahmed rientra: la coda si invia a suo nome.
  await accedi(page, 'ahmed@esempio.it', demo.password);
  await expect
    .poll(
      () =>
        conta(
          ` and offline and eseguita_da = (select id from utente where email = 'ahmed@esempio.it')`,
        ),
      { timeout: 15_000 },
    )
    .toBe(1);
});
