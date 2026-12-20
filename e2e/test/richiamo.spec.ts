/**
 * E2E (F-206): tracciabilità fino ai clienti nella "Trattoria da Esempio". Dai dati demo la
 * mozzarella MZ-0915 è consumata dal lotto di ravioli di oggi, spedito alla Gastronomia Rossi.
 * Ricerca per lotto del fornitore, albero a valle con il cliente e i suoi recapiti, simulazione
 * di richiamo marcata come tale e aperta nel registro (F-244, senza blocchi). Il blocco non si prova qui (i due progetti girano in parallelo
 * sugli stessi dati e il lotto serve ad altre spec): è coperto dai test api e web.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Tracciabilità fino ai clienti: ricerca, albero, simulazione di richiamo', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page
    .getByRole('link', { name: /^(Menu|Impostazioni)$/ })
    .first()
    .click();
  await page.getByRole('link', { name: 'Tracciabilità fino ai clienti' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Tracciabilità fino ai clienti' }),
  ).toBeVisible();
  await page.getByLabel(/Lotto, materia prima/).fill('MZ-0915');
  await page.getByRole('button', { name: 'Cerca', exact: true }).click();

  // F-286: un solo lotto trovato si apre subito, con la scheda e i numeri di riepilogo.
  const testata = page.getByTestId('testata-lotto');
  await expect(testata.getByRole('heading', { name: /lotto MZ-0915/ })).toBeVisible();
  await expect(testata.getByText(/client[ei] raggiunt[oi]/)).toBeVisible();
  // A valle un albero: sotto il lotto prodotto, il cliente che l'ha ricevuto con il documento.
  const valle = page.getByRole('region', { name: 'A valle: dove è finito' });
  await expect(
    valle.getByRole('link', { name: /Gastronomia Rossi \(demo\)/ }).first(),
  ).toContainText('DDT 2/2026 (demo)');
  const clienti = page.getByRole('region', { name: 'Clienti raggiunti' });
  await expect(clienti.getByText(/Gastronomia Rossi \(demo\) · \d+ spedizion/)).toBeVisible();
  await expect(clienti.getByRole('link', { name: 'info@gastronomia-rossi.example' })).toBeVisible();
  // Una colonna sola: «a monte» nasconde la colonna a valle.
  await page.getByRole('button', { name: 'A monte', exact: true }).click();
  await expect(valle).toBeHidden();
  await page.getByRole('button', { name: 'Tutto', exact: true }).click();

  // Per ruolo: anche il pulsante «?» accanto porta quel nome (F-270).
  const simulazione = page.getByRole('checkbox', { name: 'Simulazione di richiamo' });
  await simulazione.check();
  await expect(page.getByRole('note')).toContainText('SIMULAZIONE DI RICHIAMO');
  // F-270: azioni come icone nella barra strumenti, nel menu «⋯» sul telefono.
  const telefono = info.project.name === 'mobile';
  if (telefono) await page.getByRole('button', { name: 'Altre azioni' }).click();
  await expect(page.getByRole('button', { name: 'Scarica CSV' })).toBeVisible();
  if (telefono) await page.keyboard.press('Escape');
  await simulazione.uncheck();

  // F-244: simulazione aperta nel registro (nessun blocco), cronometro e chiusura con l'esito.
  await page.getByRole('button', { name: 'Apri nel registro' }).click();
  const apri = page.getByRole('form', { name: 'Apri nel registro' });
  await apri.getByLabel(/^Motivo/).fill(`Prova E2E ${info.project.name}`);
  await apri.getByRole('button', { name: 'Apri', exact: true }).click();
  await expect(page.getByRole('timer')).toContainText('Tempo trascorso');
  await expect(page.getByText(`Motivo: Prova E2E ${info.project.name}`)).toBeVisible();
  await page.getByLabel(/^Esito/).fill('Cliente individuato');
  await page.getByRole('button', { name: 'Chiudi con questo esito' }).click();
  await expect(page.getByText(/^Durata \d+:\d\d:\d\d$/)).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Registro dei richiami' }).click();
  // Dai dati demo: una simulazione già chiusa sulla mozzarella.
  await expect(page.getByTestId('voce-richiamo').first()).toContainText('lotto MZ-0915');

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
