/**
 * E2E (F-233): cultura della sicurezza alimentare della "Trattoria da Esempio". Da "Altro" si
 * apre la pagina della sede: riepilogo per punto (solo conteggi), comunicazioni demo con la presa
 * visione di Ahmed, la segnalazione diventata NC, la riunione registrata, questionario spento.
 * Solo sul desktop (i progetti girano in parallelo sugli stessi dati) si pubblica una nuova
 * comunicazione e si registra un'evidenza.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Cultura della sicurezza alimentare: riepilogo, comunicazioni, segnalazioni, evidenze', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Cultura della sicurezza alimentare' }).first().click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Cultura della sicurezza alimentare' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Evidenze per punto' })).toBeVisible();
  await expect(page.getByText(/Segnalazioni diventate non conformità: [1-9]/)).toBeVisible();
  await expect(page.getByText('Nuovo dispenser per il lavaggio delle mani')).toBeVisible();
  await expect(page.getByText(/presa visione: .*Ahmed/).first()).toBeVisible();
  await expect(page.getByText('Diventata non conformità').first()).toBeVisible();
  await expect(
    page.getByText('Riunione o briefing sulla sicurezza alimentare').first(),
  ).toBeVisible();
  await expect(page.getByText('Spento', { exact: true })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/conforme|certificat|a norma/i);
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  if (info.project.name !== 'desktop') return;

  const titolo = `Comunicazione E2E ${String(Date.now())}`;
  await page.getByRole('button', { name: 'Nuova comunicazione' }).click();
  const comunicazione = page.getByRole('dialog', { name: 'Nuova comunicazione' });
  await comunicazione.getByLabel('Titolo').fill(titolo);
  await comunicazione.getByLabel('Testo').fill('Ricordate di indossare la cuffia.');
  await comunicazione.getByLabel('Chiedi la presa visione (facoltativa)').check();
  await comunicazione.getByRole('button', { name: 'Pubblica' }).click();
  await expect(page.getByText(titolo)).toBeVisible();

  await page.getByRole('button', { name: 'Nuova evidenza' }).click();
  const evidenza = page.getByRole('dialog', { name: 'Nuova evidenza' });
  await evidenza.getByLabel('Tipo').fill('Affiancamento o supervisione sul posto');
  await evidenza.getByLabel('Descrizione').fill(`Affiancamento E2E ${titolo}`);
  await evidenza.getByRole('button', { name: 'Registra l’evidenza' }).click();
  await expect(page.getByText(`Affiancamento E2E ${titolo}`)).toBeVisible();
});
