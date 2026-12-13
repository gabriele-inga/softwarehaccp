/**
 * E2E (F-210): manuale di autocontrollo della "Trattoria da Esempio". Dalla pagina del manuale
 * HACCP si apre la composizione: tipologia di partenza, capitoli composti con i dati demo, voci
 * «da completare» e testo scritto dalla consulente; l'anteprima del PDF si apre in un dialogo con
 * la pagina in un iframe senza permessi. Solo sul desktop (i due progetti girano in
 * parallelo sugli stessi dati) si modifica un capitolo con un testo nuovo a ogni tentativo e si
 * chiede il PDF (senza worker resta in preparazione: nessuna versione nuova del manuale).
 */
import { randomUUID } from 'node:crypto';
import { datiDemo, expect, test } from './fixture.js';

test('Manuale di autocontrollo: capitoli composti, testo modificato e richiesta del PDF', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).not.toHaveURL(/\/accedi/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.goto(`/t/${demo.tenantId}/documenti/manuale`);
  await page.getByRole('link', { name: 'Componi il manuale di autocontrollo' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Manuale di autocontrollo' }),
  ).toBeVisible();
  await expect(page.getByLabel('Tipologia di attività')).toHaveValue('ristorante');
  await expect(page.getByText(/Non è un elenco di obblighi/)).toBeVisible();
  await expect(page.getByText(/Voci da completare: \d+ in \d+ capitoli\./)).toBeVisible();

  // Capitoli composti con i dati demo e il testo della consulente.
  const capitoli = page.getByRole('region', { name: 'Capitoli' });
  await capitoli.getByText('1. Dati dell’impresa').click();
  await expect(capitoli.getByText(/^Ragione sociale: /)).toBeVisible();
  await capitoli.getByText('2. Descrizione dell’attività').click();
  await expect(capitoli.getByLabel('Testo del capitolo').nth(1)).toHaveValue(
    /Trattoria con cucina e sala/,
  );
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  // Anteprima prima di generare: dialogo a tutto schermo, pagina del PDF in un iframe sandbox.
  await page.getByRole('button', { name: 'Anteprima', exact: true }).click();
  const dialogo = page.getByRole('dialog', { name: 'Anteprima del manuale di autocontrollo' });
  await expect(dialogo).toBeVisible();
  const iframe = dialogo.locator('iframe[title="Contenuto del manuale di autocontrollo"]');
  await expect(iframe).toHaveAttribute('sandbox', '');
  const foglio = iframe.contentFrame();
  await expect(
    foglio.getByRole('heading', { level: 1, name: 'Manuale di autocontrollo' }),
  ).toBeVisible();
  await expect(foglio.getByRole('heading', { name: '1. Dati dell’impresa' })).toBeVisible();
  await expect(foglio.getByText(/Anteprima del/)).toBeAttached();
  await expect(dialogo.getByRole('button', { name: 'Chiudi' })).toBeFocused();
  const box = await dialogo.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();

  if (info.project.name !== 'desktop') return;

  // Testo nuovo a ogni tentativo: salvataggio del capitolo.
  const prodotti = capitoli.locator('details', { hasText: '5. Descrizione dei prodotti' });
  await prodotti.getByText('5. Descrizione dei prodotti').click();
  // F-322 → F-210: le schede dei prodotti finiti dei dati demo.
  await expect(prodotti.getByText(/^Prodotti finiti attivi: [1-9]/)).toBeVisible();
  const testo = `Primi, secondi e dolci della casa (E2E ${randomUUID().slice(0, 8)}).`;
  await prodotti.getByLabel('Testo del capitolo').fill(testo);
  await prodotti.getByRole('button', { name: 'Salva il capitolo' }).click();
  await expect(prodotti.getByText('Capitolo salvato.')).toBeVisible();
  await page.reload();
  const dopo = page
    .getByRole('region', { name: 'Capitoli' })
    .locator('details', { hasText: '5. Descrizione dei prodotti' });
  await dopo.getByText('5. Descrizione dei prodotti').click();
  await expect(dopo.getByLabel('Testo del capitolo')).toHaveValue(testo);

  // Richiesta del PDF: diventa una versione del manuale quando il worker lo stampa. Se intanto
  // manuale.spec ha una versione caricata in attesa di firma, la pagina blocca la generazione.
  const genera = page.getByRole('button', { name: 'Genera il PDF' });
  const inAttesa = page.getByText(/del manuale HACCP è in attesa di approvazione/);
  await expect(genera.or(inAttesa).first()).toBeVisible();
  if (await genera.isVisible()) {
    await genera.click();
    await expect(
      page.getByText('PDF in preparazione…').or(inAttesa).or(page.getByRole('alert')).first(),
    ).toBeVisible();
  }
});
