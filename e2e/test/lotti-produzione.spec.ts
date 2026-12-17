/**
 * E2E (F-204): lotti di produzione della "Trattoria da Esempio". Dai dati demo: formato dei
 * codici lotto, un lotto generato dal formato (con i lotti ricevuti consumati) e uno rilasciato.
 * Poi, su ogni progetto, un lotto nuovo con codice generato e un consumo, il dettaglio a monte e il
 * blocco del lotto (con l'approvazione di Marco). Nessuno scorrimento orizzontale su smartphone.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Lotti di produzione: formato, nuovo lotto con consumo, dettaglio e blocco', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Formato dei codici lotto dai dati demo, con l'anteprima.
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Formato dei codici lotto' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Formato dei codici lotto' }),
  ).toBeVisible();
  const produzione = page.getByRole('form', { name: 'Lotti di produzione' });
  await expect(produzione.getByLabel('Formato', { exact: true })).toHaveValue(
    '{PROD}{AA}{GGG}-{NN}',
  );
  await expect(produzione.getByText(/^Anteprima: PROD\d{5}-01$/)).toBeVisible();
  // F-240: formato del codice interno dei lotti ricevuti e codice della mozzarella.
  await expect(
    page
      .getByRole('form', { name: 'Lotti ricevuti (codice interno)' })
      .getByLabel('Formato', { exact: true }),
  ).toHaveValue('MP{AA}{MM}{GG}-{PROD}-{NN}');
  await expect(page.getByLabel('Codice di Mozzarella (demo)')).toHaveValue('MOZ');
  await expect(page.getByLabel('Codice di Ravioli ricotta e mozzarella (demo)')).toHaveValue('RAV');

  // Elenco dei lotti di produzione.
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Lotti di produzione' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lotti di produzione' })).toBeVisible();
  const elenco = page.getByTestId('lotto-produzione');
  await expect(elenco.filter({ hasText: 'RAV-PROVA-1' })).toContainText('Rilasciato');
  await expect(elenco.filter({ hasText: /RAV\d{5}-01/ }).first()).toContainText('Aperto');

  // Nuovo lotto con codice generato dal formato e un consumo di mozzarella (F-270: il modulo si
  // apre nel pannello laterale e si chiude dopo il salvataggio).
  const nuovoLotto = page.getByRole('button', { name: 'Nuovo lotto', exact: true });
  await nuovoLotto.click();
  const modulo = page.getByRole('form', { name: 'Nuovo lotto di produzione' });
  await modulo
    .getByLabel('Prodotto', { exact: true })
    .selectOption({ label: 'Ravioli ricotta e mozzarella (demo) (RAV)' });
  await modulo.getByLabel('Quantità prodotta').fill('1,5');
  await modulo.getByLabel('Linea / reparto').fill(`E2E ${info.project.name}`);
  // Con la composizione della ricetta c'è una riga per ingrediente: quella della mozzarella.
  const riga = modulo
    .getByTestId('riga-consumo')
    .filter({ has: page.locator('option', { hasText: 'MZ-0915' }) })
    .first();
  const scelta = riga.getByRole('combobox');
  const opzione = await scelta
    .locator('option', { hasText: 'MZ-0915' })
    .first()
    .getAttribute('value');
  await scelta.selectOption(opzione ?? '');
  await riga.getByLabel('Quantità prelevata').fill('0,1');
  await modulo.getByRole('button', { name: 'Registra il lotto' }).click();
  const salvato = page.getByText(/^Lotto registrato: RAV\d{5}-\d{2}\.$/);
  await expect(salvato).toBeVisible();
  const codice = ((await salvato.textContent()) ?? '')
    .replace('Lotto registrato: ', '')
    .slice(0, -1);

  const nuovo = elenco.filter({ hasText: codice });
  await expect(nuovo).toContainText('Aperto');
  await expect(nuovo).toContainText(`Linea E2E ${info.project.name}`);

  // F-243: fabbisogno di una dose della ricetta e lotti proposti (senza registrare).
  await nuovoLotto.click();
  await modulo
    .getByLabel('Prodotto', { exact: true })
    .selectOption({ label: 'Ravioli ricotta e mozzarella (demo) (RAV)' });
  await modulo.getByLabel('Dosi della ricetta').fill('1');
  await modulo.getByRole('button', { name: 'Calcola e proponi i lotti' }).click();
  await expect(modulo.getByTestId('fabbisogno')).toContainText('Mozzarella (demo)');
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
  // F-270: con dati non salvati la chiusura chiede conferma dentro il pannello.
  await modulo.getByRole('button', { name: 'Annulla' }).click();
  await page.getByRole('button', { name: 'Chiudi senza salvare' }).click();
  await expect(modulo).toHaveCount(0);

  // Dettaglio: il lotto di mozzarella consumato (a monte); poi il blocco.
  await nuovo.getByRole('button', { name: 'Dettagli' }).click();
  const dettaglio = page.getByRole('dialog', { name: `Lotto ${codice}` });
  await expect(dettaglio.getByText(/Mozzarella \(demo\) · MZ-0915 · 0,1 kg/)).toBeVisible();
  await dettaglio.getByLabel('Cambia stato').selectOption('bloccato');
  await dettaglio.getByRole('button', { name: 'Applica' }).click();
  await expect(elenco.filter({ hasText: codice })).toContainText('Bloccato');
});

test('F-273: un lotto registrato senza lotti consumati si completa dopo', async ({
  page,
}, info) => {
  const demo = datiDemo();
  const codice = `DOPO-${info.project.name}-${String(info.retry)}`;
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('ahmed@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Controlli di oggi' })).toBeVisible();
  await page.goto(`/t/${demo.tenantId}/lotti-produzione`);

  await page.getByRole('button', { name: 'Nuovo lotto', exact: true }).click();
  const modulo = page.getByRole('form', { name: 'Nuovo lotto di produzione' });
  await modulo
    .getByLabel('Prodotto', { exact: true })
    .selectOption({ label: 'Ravioli ricotta e mozzarella (demo) (RAV)' });
  await modulo.getByLabel('Codice lotto').fill(codice);
  await modulo.getByLabel('Quantità prodotta').fill('1');
  const registra = modulo.getByRole('button', { name: 'Registra il lotto' });
  await registra.click();
  await modulo.getByLabel('Registra adesso e completa dopo').check();
  await registra.click();
  await expect(
    page.getByText(new RegExp(`^Lotto registrato: ${codice}\\. Resta da completare`)),
  ).toBeVisible();

  // Solo i lotti da completare; poi il lotto di mozzarella usato, dal dettaglio.
  await page.goto(`/t/${demo.tenantId}/lotti-produzione?stato=da_completare`);
  const riga = page.getByTestId('lotto-produzione').filter({ hasText: codice });
  await expect(riga).toContainText('Da completare');
  await riga.getByRole('button', { name: 'Dettagli' }).click();
  await page.getByRole('button', { name: 'Aggiungi i lotti consumati' }).click();
  const pannello = page.getByRole('form', { name: `Lotti consumati per ${codice}` });
  const consumo = pannello
    .getByTestId('riga-consumo')
    .filter({ has: page.locator('option', { hasText: 'MZ-0915' }) })
    .first();
  const scelta = consumo.getByRole('combobox');
  const opzione = await scelta
    .locator('option', { hasText: 'MZ-0915' })
    .first()
    .getAttribute('value');
  await scelta.selectOption(opzione ?? '');
  await consumo.getByLabel('Quantità prelevata').fill('0,1');
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
  await pannello.getByRole('button', { name: 'Salva i lotti consumati' }).click();
  await expect(page.getByText(`Lotti consumati aggiunti a ${codice}.`)).toBeVisible();

  await page.goto(`/t/${demo.tenantId}/lotti-produzione?cerca=${codice}`);
  await expect(riga).toBeVisible();
  await expect(riga).not.toContainText('Da completare');
  await riga.getByRole('button', { name: 'Dettagli' }).click();
  await expect(
    page
      .getByRole('dialog', { name: `Lotto ${codice}` })
      .getByText(/Mozzarella \(demo\) · MZ-0915 · 0,1 kg/),
  ).toBeVisible();
});
