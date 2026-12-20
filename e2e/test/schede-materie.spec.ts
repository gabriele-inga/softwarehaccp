/** E2E (F-301, F-313): allergeni, tracce e valori nutrizionali di una materia prima, anche da «Cerca ingrediente» (banche dati USAV e Ciqual). */
import { datiDemo, expect, test } from './fixture.js';

test('Materie prime: allergeni e nutrienti, dati mancanti segnalati', async ({ page }, info) => {
  const demo = datiDemo();
  await page.goto('/accedi');
  await page.getByLabel('Email').fill('marco@esempio.it');
  await page.getByLabel('Password').fill(demo.password);
  // F-235: gli utenti demo entrano con la sola password.
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).toHaveURL(`/t/${demo.tenantId}`);

  await page.goto(`/t/${demo.tenantId}/altro`);
  await page.getByRole('link', { name: 'Allergeni, nutrienti e costi' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Allergeni, nutrienti e costi' }),
  ).toBeVisible();
  // Dati demo: la farina ha glutine e tracce di soia; il basilico non ha la scheda.
  // F-270: una riga della tabella o dell'elenco; sul telefono il filtro sta in «Filtri».
  const riga = (nome: string) => page.getByTestId('scheda-materia').filter({ hasText: nome });
  const soloMancanti = async (attivo: boolean) => {
    const mobile = info.project.name === 'mobile';
    if (mobile) await page.getByRole('button', { name: /^Filtri/ }).click();
    await page.getByLabel('Solo quelle con dati mancanti').setChecked(attivo);
    if (mobile) await page.keyboard.press('Escape');
  };
  await expect(
    riga('Farina 00 (demo)').getByText(/^(Allergeni: )?Cereali contenenti glutine$/),
  ).toBeVisible();
  await soloMancanti(true);
  await expect(page.getByText('Farina 00 (demo)')).toHaveCount(0);

  // Materie fuori dalla pizza demo: la sua etichetta e il menu degli allergeni (F-304, F-320)
  // non devono cambiare per gli altri test che condividono il database.
  const materia = info.project.name === 'mobile' ? 'Ricotta (demo)' : 'Zucchine (demo)';
  await page.getByRole('button', { name: `Modifica la scheda di ${materia}` }).click();
  await page
    .getByLabel('Ho indicato gli allergeni di questa materia prima (anche se nessuno)')
    .check();
  await page.getByRole('dialog').getByLabel('Latte').selectOption({ label: 'Contiene' });
  await page.getByLabel('Sedano').selectOption({ label: 'Può contenere tracce' });
  await page.getByLabel('Sale (g)').fill('0,1');
  await page.getByRole('button', { name: 'Salva la scheda' }).click();
  // Salvata, il pannello si chiude e la conferma è in pagina.
  await expect(page.getByText(/Scheda salvata\./)).toBeVisible();
  await soloMancanti(false);
  await expect(riga(materia).getByText(/^(Allergeni: )?Latte$/)).toBeVisible();
  await expect(riga(materia).getByText(/[Tt]racce(?: di)?: Sedano$/)).toBeVisible();
  await expect(riga(materia).getByText(/Mancano: valori nutrizionali obbligatori/)).toBeVisible();

  // F-313, F-293: i valori nutrizionali ripresi dalla banca dati riempiono i campi, da controllare
  // e salvare. In italiano con un errore di battitura si trova l'alimento della banca dati svizzera.
  await page.getByRole('button', { name: `Modifica la scheda di ${materia}` }).click();
  const cerca = page.getByLabel('Cerca ingrediente');
  await cerca.fill('mozarella');
  await cerca.press('Enter');
  await page.getByRole('button', { name: /^Mozzarella\s*Banca dati svizzera/ }).click();
  await expect(page.getByText(/Banca dati svizzera, codice 82/)).toBeVisible();
  await expect(page.getByLabel('Proteine (g)')).toHaveValue('19,5');
  await expect(page.getByLabel('Fonte dei valori (es. scheda tecnica, banca dati)')).toHaveValue(
    /Banca dati svizzera dei valori nutritivi V 7\.1/,
  );
  await cerca.fill('farine T65');
  await cerca.press('Enter');
  await page.getByRole('button', { name: /Wheat flour, type 65/ }).click();
  await expect(page.getByText(/Ciqual, codice 9435/)).toBeVisible();
  await expect(page.getByLabel('Proteine (g)')).toHaveValue('11');
  await expect(page.getByLabel('Fonte dei valori (es. scheda tecnica, banca dati)')).toHaveValue(
    /Ciqual/,
  );
  // Ciqual non pubblica i grassi saturi di questa farina: il dato resta mancante, non inventato.
  await expect(page.getByLabel('Acidi grassi saturi (g)')).toHaveValue('');
  await page.getByRole('button', { name: 'Salva la scheda' }).click();
  await expect(page.getByText(/Scheda salvata\./)).toBeVisible();
});
