/**
 * E2E (F-228): riesame periodico del piano HACCP della "Trattoria da Esempio". Dal piano si apre
 * il registro: il riesame demo firmato e la scadenza configurata; solo sul desktop (i due
 * progetti girano in parallelo sugli stessi dati) un nuovo riesame con "modifiche necessarie"
 * confermato con la firma, che diventa una proposta di aggiornamento del piano.
 */
import { datiDemo, expect, test } from './fixture.js';

test('Riesame periodico: registro, scadenza, nuovo riesame firmato e proposta', async ({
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
  await page.getByRole('link', { name: 'Piano HACCP', exact: true }).first().click();
  await page
    .getByRole('link', { name: /Piano HACCP – Trattoria da Esempio/ })
    .first()
    .click();
  const riquadro = page.getByRole('region', { name: 'Riesame periodico' });
  // Il riesame demo ("Nessuna modifica necessaria") oppure quello appena firmato dalla parte
  // desktop di questo spec, che gira in parallelo (o in un nuovo tentativo) sugli stessi dati.
  await expect(riquadro).toContainText(
    /Ultimo riesame il .*(Nessuna modifica necessaria|Modifiche necessarie)/,
  );
  await riquadro.getByRole('link', { name: 'Apri il registro dei riesami' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Riesame periodico' })).toBeVisible();
  await expect(page.getByText(/Prossimo riesame entro il/).first()).toBeVisible();
  await expect(page.getByText('Ogni 12 mesi · Avviso 60 giorni prima')).toBeVisible();
  const registro = page.getByRole('region', { name: 'Registro dei riesami' });
  await expect(registro.getByText(/Firmato da Giulia/).first()).toBeVisible();
  await expect(registro.getByText(/Manuale: Manuale HACCP, versione 1/).first()).toBeVisible();
  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);

  if (info.project.name !== 'desktop') return;

  // Dai dati demo il prossimo riesame è nel preavviso; in un nuovo tentativo è già "in programma".
  await expect(page.getByText(/^Riesame (in scadenza|in programma)$/).first()).toBeVisible();
  // Il modulo si apre nel pannello laterale (F-270).
  await page.getByRole('button', { name: 'Registra un riesame' }).click();
  const modulo = page.getByRole('form', { name: 'Registra un riesame' });
  await modulo.getByLabel('Chi ha partecipato').fill('Giulia Verdi (E2E)');
  await modulo.getByLabel('Modifiche necessarie').check();
  await modulo.getByLabel('Modifiche decise').fill('Aggiornare il diagramma di flusso (E2E)');
  // Le proposte aperte restano aperte: si accolgono nella revisione del piano.
  for (const c of await modulo.getByRole('checkbox').all()) await c.uncheck();
  await modulo.getByRole('button', { name: 'Salva in bozza' }).click();

  await expect(registro.getByText('In bozza: da firmare')).toBeVisible();
  await registro.getByRole('button', { name: 'Conferma con la firma' }).click();
  await registro.getByLabel(/Confermo di aver verificato/).check();
  await registro.getByLabel('La tua password').fill(demo.password);
  await registro.getByRole('button', { name: 'Firma', exact: true }).click();
  await expect(registro.getByText('In bozza: da firmare')).toHaveCount(0);
  await expect(page.getByText('Riesame in programma').first()).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Proposte di aggiornamento aperte' }),
  ).toContainText('Aggiornare il diagramma di flusso (E2E)');
});
