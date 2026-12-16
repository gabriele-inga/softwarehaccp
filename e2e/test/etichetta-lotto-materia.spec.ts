/**
 * E2E (F-242): etichetta del lotto di materia prima con QR. Dall'elenco dei lotti si registra e
 * si stampa l'etichetta nel formato scelto; il link del QR apre la scheda del lotto solo dopo
 * l'accesso (senza sessione si passa dalla pagina di accesso e si torna alla scheda).
 */
import { datiDemo, expect, test } from './fixture.js';

test('Lotto di materia prima: etichetta con QR, stampa registrata e scheda dal link', async ({
  page,
  browser,
}, info) => {
  const demo = datiDemo();
  // La finestra di stampa del browser non si apre nei test: si conta la chiamata.
  await page.addInitScript(() => {
    const w = window as unknown as { stampe: number; print: () => void };
    w.stampe = 0;
    w.print = () => {
      w.stampe += 1;
    };
  });
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  // Un lotto diverso per progetto: desktop e mobile condividono il database.
  const [codice, materia] =
    info.project.name === 'mobile'
      ? ['MZ-0915', 'Mozzarella (demo)']
      : ['RC-0912', 'Ricotta (demo)'];
  await page.goto(`/t/${demo.tenantId}/lotti`);
  // F-270: sul telefono il filtro sta nel pannellino «Filtri» della barra.
  const mobile = info.project.name === 'mobile';
  if (mobile) await page.getByRole('button', { name: 'Filtri' }).click();
  await page.getByLabel('Mostra anche gli esauriti').check();
  if (mobile) await page.keyboard.press('Escape');
  await page
    .getByRole('button', { name: `Stampa l’etichetta del lotto ${codice} di ${materia}` })
    .click();
  const anteprima = page.getByRole('region', { name: 'Anteprima dell’etichetta' });
  // Lotti ricevuti prima del codice interno (F-240): «Lotto» con il codice del fornitore.
  await expect(anteprima.getByText(`Lotto: ${codice}`)).toBeVisible();
  await expect(anteprima.getByText('Fornitore: Latteria Val di Sole (demo)')).toBeVisible();
  await expect(anteprima.getByText(/^Scadenza: \d{2}\/\d{2}\/\d{4}$/)).toBeVisible();
  await expect(anteprima.getByRole('img', { name: `QR del lotto ${codice}` })).toBeVisible();
  await page.getByLabel('Numero di etichette').fill('2');
  await page.getByRole('button', { name: 'Registra e stampa' }).click();
  await expect(page.getByText(/(Stampa|Ristampa) registrata \(2 etichette\)\./)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { stampe: number }).stampe)).toBe(1);
  const foglio = page.locator('[data-foglio-etichette]');
  await expect(foglio.locator(':scope > div')).toHaveCount(2);
  await expect(foglio).toContainText(`Lotto: ${codice}`);
  // F-270: sulla carta c'è solo il foglio delle etichette, senza pagine bianche dopo.
  const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g)).toHaveLength(1);

  // Scheda del lotto: dati, QR e stampe registrate.
  await page.getByRole('link', { name: `Scheda del lotto ${codice} di ${materia}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: `Lotto ${codice}` })).toBeVisible();
  await expect(
    page.getByRole('img', { name: 'QR del lotto: inquadralo per aprire questa scheda' }),
  ).toBeVisible();
  await expect(page.getByText(/Etichetta stampata \d+ volt[ae]/)).toBeVisible();
  const percorso = new URL(page.url()).pathname;
  expect(percorso).toMatch(new RegExp(`^/t/${demo.tenantId}/lotti/[0-9a-f-]{36}/[0-9a-f-]{36}$`));

  // Il link del QR aperto senza sessione: prima l'accesso, poi la scheda.
  const origine = new URL(page.url()).origin;
  const altro = await browser.newContext();
  const telefono = await altro.newPage();
  await telefono.goto(`${origine}${percorso}`);
  await expect(telefono).toHaveURL(/\/accedi\?ritorno=/);
  await telefono.getByLabel('Email').fill('marco@esempio.it');
  await telefono.getByLabel('Password').fill(demo.password);
  await telefono.getByRole('button', { name: 'Accedi' }).click();
  await expect(telefono.getByRole('heading', { level: 1, name: `Lotto ${codice}` })).toBeVisible();
  await altro.close();

  // Lotto con codice interno (F-240, issue #186): «Lotto interno» è il codice interno e il lotto
  // del fornitore resta a parte, nell'etichetta e nella scheda. Solo anteprima, senza stampa.
  await page.goto(`/t/${demo.tenantId}/lotti`);
  await page
    .getByRole('button', { name: 'Stampa l’etichetta del lotto MZ-0916 di Mozzarella (demo)' })
    .click();
  const conInterno = page.getByRole('region', { name: 'Anteprima dell’etichetta' });
  await expect(conInterno.getByText(/^Lotto interno: MP\d{6}-MOZ-\d{2}$/)).toBeVisible();
  await expect(conInterno.getByText('Lotto del fornitore: MZ-0916')).toBeVisible();
  await page.getByRole('button', { name: 'Annulla' }).click();
  await page.getByRole('link', { name: 'Scheda del lotto MZ-0916 di Mozzarella (demo)' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: /^Lotto MP\d{6}-MOZ-\d{2}$/ }),
  ).toBeVisible();
});
