/**
 * E2E (F-205): spedizioni della "Trattoria da Esempio". Dai dati demo: due clienti delle
 * spedizioni e una spedizione del lotto «RAV-PROVA-1» al Bar Centrale. Su ogni progetto una
 * spedizione nuova di un pezzo dello stesso lotto (i due progetti girano in parallelo sugli stessi
 * dati: le attese non dipendono dal residuo), la spedizione nel dettaglio del lotto (a valle) e i
 * contatti del cliente. Nessuno scorrimento orizzontale su smartphone.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Spedizioni: clienti, nuova spedizione di un lotto e spedizioni a valle', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Clienti delle spedizioni con i contatti per i richiami.
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Clienti delle spedizioni' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Clienti delle spedizioni' }),
  ).toBeVisible();
  const bar = page.getByTestId('cliente-spedizioni').filter({ hasText: 'Bar Centrale (demo)' });
  await expect(bar).toContainText('ordini@bar-centrale.example');
  // Il numero di spedizioni: solo la cifra nella tabella (F-270), con la parola sul telefono.
  if (info.project.name === 'mobile') await expect(bar).toContainText(/\d+ spedizion[ei]/);
  else await expect(bar.getByRole('cell', { name: /^\d+$/ })).toBeVisible();

  // Spedizioni: quella dei dati demo e una nuova.
  // F-270: si passa dalla scheda sopra il contenuto, il collegamento nella pagina non c'è più.
  await page
    .getByTestId('schede-voce')
    .getByRole('link', { name: 'Spedizioni', exact: true })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Spedizioni' })).toBeVisible();
  const elenco = page.getByTestId('spedizione');
  await expect(elenco.filter({ hasText: 'DDT 1/2026 (demo)' })).toContainText('RAV-PROVA-1');

  const documento = `DDT E2E ${info.project.name} ${Date.now()}`;
  await page.getByRole('button', { name: 'Nuova spedizione' }).click();
  const modulo = page.getByRole('form', { name: 'Nuova spedizione' });
  await modulo.getByLabel('Cliente').selectOption({ label: 'Gastronomia Rossi (demo) (Asti)' });
  const lotto = modulo.getByLabel('Lotto 1');
  const valore = await lotto
    .locator('option', { hasText: 'RAV-PROVA-1' })
    .first()
    .getAttribute('value');
  await lotto.selectOption(valore ?? '');
  await modulo.getByLabel(/Quantità spedita/).fill('1');
  await modulo.getByLabel(/Documento di trasporto/).fill(documento);
  await modulo.getByRole('button', { name: 'Registra la spedizione' }).click();
  await expect(page.getByText('Spedizione registrata.')).toBeVisible();
  await expect(modulo).toHaveCount(0);
  const nuova = elenco.filter({ hasText: documento });
  await expect(nuova).toContainText('Gastronomia Rossi (demo)');
  await expect(nuova).toContainText('lotto RAV-PROVA-1 · 1 pz');

  // Ricerca per documento.
  await page.getByLabel('Cerca cliente, documento, lotto o prodotto').fill(documento);
  await expect(elenco).toHaveCount(1);
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  // A valle nel dettaglio del lotto: le spedizioni ai clienti; il lotto spedito non si elimina.
  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Lotti di produzione' }).click();
  const rav = page.getByTestId('lotto-produzione').filter({ hasText: 'RAV-PROVA-1' });
  await rav.getByRole('button', { name: 'Dettagli' }).click();
  // F-270: il dettaglio si apre nel pannello laterale.
  const dettaglio = page.getByRole('dialog', { name: 'Lotto RAV-PROVA-1' });
  await expect(
    dettaglio.getByText(/Gastronomia Rossi \(demo\) \(Asti\) · 1 pezzi/).first(),
  ).toBeVisible();
  await expect(dettaglio.getByText(/Bar Centrale \(demo\) \(Torino\) · 12 pezzi/)).toBeVisible();
  await expect(dettaglio.getByText('Spedito a un cliente: non si può eliminare.')).toBeVisible();
});
