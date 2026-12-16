/**
 * E2E (F-231): procedure operative della "Trattoria da Esempio". Catalogo dei 26 modelli di
 * esempio con il filtro per tipologia, procedura demo approvata con le versioni, richiamo nel
 * manuale e nella modalità ispezione. Solo sul desktop (i due progetti girano in parallelo sugli
 * stessi dati) si adotta un modello, si modifica e si approva con la firma: ogni tentativo crea
 * una procedura nuova, quindi un nuovo tentativo non trova dati a metà.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Procedure operative: catalogo, procedura in vigore, manuale e adozione con firma', async ({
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
  await page.getByRole('link', { name: 'Procedure operative', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Procedure operative' })).toBeVisible();

  // Catalogo (F-270, nel pannello): 26 modelli marcati "Esempio"; "Negozio" toglie la cottura.
  const mobile = info.project.name === 'mobile';
  const apriCatalogo = async () => {
    if (mobile) await page.getByRole('button', { name: 'Altre azioni', exact: true }).click();
    await page.getByRole('button', { name: 'Catalogo dei modelli', exact: true }).click();
  };
  await apriCatalogo();
  const pannello = page.getByRole('dialog', { name: 'Catalogo dei modelli' });
  const catalogo = pannello.getByRole('list', { name: 'Catalogo dei modelli' });
  await expect(pannello.getByText('26 modelli')).toBeVisible();
  await expect(catalogo.getByText('Esempio', { exact: true })).toHaveCount(26);
  await pannello.getByLabel('Tipologia di attività').selectOption('negozio');
  await expect(catalogo.getByText('10. Cottura')).toHaveCount(0);
  await expect(catalogo.getByText('1. Igiene personale')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pannello).toHaveCount(0);

  // Procedura demo approvata da Giulia, con la versione in vigore.
  await page
    .getByRole('link', { name: /Gestione dei frigoriferi della cucina/ })
    .first()
    .click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Gestione dei frigoriferi della cucina' }),
  ).toBeVisible();
  await expect(page.getByText(/Versione 1 — approvata da Giulia/)).toBeVisible();
  await expect(
    page.getByText(/Nata dal modello di esempio «Gestione dei frigoriferi»/),
  ).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  // Il manuale HACCP della sede richiama le procedure in vigore.
  await page.goto(`/t/${demo.tenantId}/documenti/manuale`);
  const nelManuale = page.getByRole('region', { name: 'Procedure operative in vigore' });
  await expect(
    nelManuale.getByRole('link', { name: /Gestione dei frigoriferi della cucina/ }),
  ).toBeVisible();

  if (mobile) return;

  // Adozione di un modello, modifica e approvazione con la firma.
  await page.goto(`/t/${demo.tenantId}/procedure`);
  await apriCatalogo();
  await page.getByRole('button', { name: 'Adotta «Igiene personale»' }).click();
  await page.getByRole('button', { name: 'Adotta il modello' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Igiene personale' })).toBeVisible();
  await expect(page.getByText(/Testo di partenza di esempio/)).toBeVisible();
  await expect(page.getByText('Bozza', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Modifica' }).click();
  const modulo = page.getByRole('form', { name: 'Modifica' });
  await modulo.getByLabel('Titolo').fill('Igiene personale (E2E)');
  await modulo
    .getByLabel('Scopo')
    .fill('Regole di igiene per chi lavora in cucina e al banco (E2E).');
  await modulo.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Igiene personale (E2E)' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Approva con firma' }).click();
  await page.getByLabel(/Confermo di aver verificato/).check();
  await page.getByLabel('La tua password').fill(demo.password);
  await page.getByRole('button', { name: 'Firma', exact: true }).click();
  await expect(page.getByText('Approvata', { exact: true })).toBeVisible();
  await expect(page.getByText(/Versione 1 — approvata da Giulia/)).toBeVisible();
});
