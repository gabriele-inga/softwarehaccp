/** E2E (F-300): un semilavorato con le quantità, poi un prodotto che lo usa. */
import { datiDemo, expect, test } from './fixture.js';

test('Ricette: semilavorato dentro un prodotto', async ({ page }, info) => {
  const demo = datiDemo();
  const suffisso = info.project.name;
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('giulia@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL(/\/t\//);
  await page.goto(`/t/${demo.tenantId}/impostazioni/ricette`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ricette e prodotti' })).toBeVisible();
  // I dati demo hanno già un prodotto fatto con due semilavorati.
  await expect(page.getByText('Pizza margherita (demo)')).toBeVisible();

  // F-270: «Nuova ricetta» apre il modulo nel pannello; creata, si apre la ricetta.
  const nuova = async (nome: string, tipo: 'Prodotto' | 'Semilavorato') => {
    await page.getByRole('button', { name: 'Nuova ricetta' }).click();
    await page.getByLabel('Nome della ricetta').fill(nome);
    await page.getByRole('dialog').getByLabel('Tipo').selectOption({ label: tipo });
    await page.getByRole('button', { name: 'Aggiungi la ricetta' }).click();
    await expect(page.getByRole('button', { name: 'Aggiungi un ingrediente' })).toBeVisible();
  };
  const ingrediente = async (n: number, scelta: string, quantita: string, unita: string) => {
    await page.getByRole('button', { name: 'Aggiungi un ingrediente' }).click();
    await page.getByLabel(`Ingrediente ${String(n)}`).selectOption({ label: scelta });
    await page.getByLabel(`Quantità ${String(n)}`).fill(quantita);
    await page.getByLabel(`Unità ${String(n)}`).selectOption({ label: unita });
  };

  const crema = `Crema di ricotta ${suffisso}`;
  await nuova(crema, 'Semilavorato');
  await ingrediente(1, 'Ricotta (demo)', '500', 'g');
  await page.getByLabel('Resa dopo la cottura (%)').fill('95');
  await page.getByRole('button', { name: 'Salva la ricetta' }).click();
  // Salvata, il pannello si chiude e la conferma è in pagina.
  await expect(page.getByText('Ricetta salvata.')).toBeVisible();

  await nuova(`Cannolo ${suffisso}`, 'Prodotto');
  await ingrediente(1, crema, '80', 'g');
  await page.getByLabel('Peso di una porzione (g)').fill('120');
  await page.getByRole('button', { name: 'Salva la ricetta' }).click();
  await expect(page.getByText('Ricetta salvata.')).toBeVisible();

  // La crema ora è usata dal cannolo: non si può disattivare.
  await page.getByRole('button', { name: `Altre azioni per ${crema}` }).click();
  await page.getByRole('button', { name: `Disattiva ${crema}` }).click();
  await expect(page.getByText(`È usata come semilavorato in: Cannolo ${suffisso}.`)).toBeVisible();

  // F-302: valori nutrizionali calcolati dalle schede delle materie prime (dati demo).
  await page.getByRole('button', { name: 'Modifica Impasto per pizza (demo)' }).click();
  await page.getByRole('button', { name: 'Nutrizione' }).click();
  const pannello = page.getByRole('region', { name: 'Valori nutrizionali (calcolati)' });
  // 1 kg di farina + 30 ml d'olio a 0,91 g/ml = 1027 g (dati demo di fantasia).
  await expect(pannello.getByText('Peso finale: 1027 g')).toBeVisible();
  await expect(pannello.getByRole('table')).toBeVisible();
});
