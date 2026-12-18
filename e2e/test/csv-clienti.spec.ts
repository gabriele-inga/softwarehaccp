/**
 * E2E (F-279): «Esporta» e «Importa» dei clienti delle spedizioni. Si scarica il CSV dei dati
 * demo, gli si aggiunge un cliente nuovo e lo si ricarica: anteprima riga per riga, conferma,
 * esito, cliente nell'elenco; quelli già presenti si saltano. I due progetti girano in parallelo
 * sugli stessi dati: ognuno aggiunge un cliente con un nome suo.
 */
// Marco è l'amministratore: Giulia (responsabile HACCP) i clienti li legge soltanto.
import { readFile, writeFile } from 'node:fs/promises';
import { datiDemo, expect, test } from './fixture.js';

test('CSV clienti: esporta, aggiungi una riga, importa con anteprima e conferma', async ({
  page,
}, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/spedizioni/clienti`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Clienti delle spedizioni' }),
  ).toBeVisible();
  // I due pulsanti stanno nella barra strumenti; sul telefono nel menu «Altre azioni».
  const barra = page.getByRole('group', { name: 'Strumenti dell’elenco' });
  const azioni = async () => {
    if (info.project.name === 'mobile')
      await barra.getByRole('button', { name: 'Altre azioni' }).click();
  };
  await azioni();
  await expect(page.getByRole('button', { name: 'Importa', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Esporta', exact: true }).click();
  const finestra = page.getByRole('dialog', { name: 'Clienti delle spedizioni (CSV)' });
  const scarico = page.waitForEvent('download');
  await finestra.getByRole('button', { name: 'Scarica' }).click();
  const file = await (await scarico).path();
  const testo = await readFile(file, 'utf8');
  await finestra.getByRole('button', { name: 'Chiudi' }).click();
  expect(testo).toContain('Ragione sociale;Partita IVA / codice fiscale;');
  expect(testo).toContain('Bar Centrale (demo)');

  // Il file scaricato, con una riga in più, si ricarica così com'è.
  const nome = `Cliente importato ${info.project.name} ${String(Date.now())}`;
  const colonne = (testo.split('\r\n')[0] ?? '').split(';').length;
  const riga = [nome, `E2E${String(Date.now())}`, ...Array<string>(colonne - 2).fill('')];
  await writeFile(file, `${testo}${riga.join(';')}\r\n`, 'utf8');

  await azioni();
  await page.getByRole('button', { name: 'Importa', exact: true }).click();
  const pannello = page.getByRole('dialog', { name: 'Importa i clienti' });
  await pannello.getByLabel('File CSV').setInputFiles(file);
  await pannello.getByRole('button', { name: 'Controlla il file' }).click();
  await expect(pannello.getByText(/Nessun errore: 1 nuove, 0 da aggiornare/)).toBeVisible();
  await expect(pannello.getByText(/già presente: sarà saltata/).first()).toBeVisible();
  await expect(pannello.getByText(nome)).toBeVisible();
  await pannello.getByRole('button', { name: 'Importa', exact: true }).click();
  await expect(page.getByText(/Import completato: 1 nuove, 0 aggiornate/)).toBeVisible();
  await expect(pannello).toHaveCount(0);
  await page.getByLabel('Cerca per nome, città o partita IVA').fill(nome);
  await expect(page.getByTestId('cliente-spedizioni')).toHaveCount(1);
  await expect(page.getByTestId('cliente-spedizioni')).toContainText(nome);

  const larghezze = await page.evaluate(() => ({
    documento: document.documentElement.scrollWidth,
    finestra: window.innerWidth,
  }));
  expect(larghezze.documento).toBeLessThanOrEqual(larghezze.finestra);
});
